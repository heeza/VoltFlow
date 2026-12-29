import 'dart:async';
import 'dart:io';
import 'dart:math' as math;

import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import 'diary.dart';
import 'outing.dart';
import 'phone_photos.dart';
import 'road.dart';

const _light = Color(0xFFF1F6F4), _dark = Color(0xFF10231C);
/// Place names in Latin letters, such as 'Daegwallyeong-myeon', would break in the middle.
bool _long(String name) => name.split(' ').any((word) => word.length > 13);

Color inkOf(Sky sky) => sky.dark ? _light : _dark;

String diaryMessage(Object error) => switch (error) {
      NotADiary() => tr.diaryBadFile,
      PlatformException() || MissingPluginException() || FileSystemException() => tr.diaryFailed,
      _ => messageFor(error),
    };

/// One outing as one road: every place the car stood is a painted bay that holds the photos taken there.
class OutingScreen extends ConsumerStatefulWidget {
  const OutingScreen(this.id, {super.key});

  /// Of the first drive.
  final String id;

  @override
  ConsumerState<OutingScreen> createState() => _OutingScreenState();
}

class _OutingScreenState extends ConsumerState<OutingScreen> with SingleTickerProviderStateMixin {
  final _scroll = ScrollController(), _page = GlobalKey();
  late final Ticker _ticker = createTicker(_drive);
  RoadMap? _map;
  Outing? _outing;

  /// Photos that are about to drive into their bays.
  Set<String> _waiting = const {};
  List<({double begin, double end, double from, double to})> _legs = const [];
  String? _busy, _said;
  Timer? _hush;
  bool _named = false;

  @override
  void dispose() {
    _ticker.dispose();
    _hush?.cancel();
    _scroll.dispose();
    super.dispose();
  }

  DiaryBook get _book => ref.read(diaryProvider.notifier);

  Future<void> _add([Stop? stop]) async {
    if (_busy != null) return;
    final outing = _outing!;
    _end();
    setState(() => _busy = tr.loading);
    try {
      final picked = await ref.read(phonePhotosProvider).pick();
      if (picked.isEmpty || !mounted) return;
      final (:added, :left) = await _book.add(outing, picked, stop: stop?.id, onProgress: (done) {
        if (mounted) setState(() => _busy = tr.diaryReading(done: done + 1, all: picked.length));
      });
      if (!mounted) return;
      final text = [
        if (added.isNotEmpty) tr.diaryPlaced(n: added.length),
        if (left > 0) tr.diaryLeft(n: left),
      ].join(' ');
      if (stop == null && added.isNotEmpty && !MediaQuery.disableAnimationsOf(context)) {
        setState(() => _waiting = added);
        WidgetsBinding.instance.addPostFrameCallback((_) => _start(text));
      } else {
        _say(text);
      }
    } on Exception catch (error) {
      if (mounted) _say(diaryMessage(error));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  void _say(String text) {
    _hush?.cancel();
    setState(() => _said = text);
    _hush = Timer(const Duration(seconds: 6), () {
      if (mounted) setState(() => _said = null);
    });
  }

  String _after = '';

  /// The car drives the outing once more, and the new photos go into their bays as it comes by.
  void _start(String after) {
    if (!mounted || !_scroll.hasClients) return;
    _after = after;
    final page = _page.currentContext!.findRenderObject()!, limit = _scroll.position.maxScrollExtent, top = MediaQuery.paddingOf(context).top;
    final legs = <({double begin, double end, double from, double to})>[];
    var at = 0.0, from = 0.0;
    for (final band in _map!.bands.where((b) => b.stop)) {
      final box = band.key.currentContext!.findRenderObject()! as RenderBox;
      final to = (box.localToGlobal(Offset.zero, ancestor: page).dy - 90 - top).clamp(0.0, limit), run = .7 + math.min(.7, (to - from) * .0007);
      legs.add((begin: at, end: at + run, from: from, to: to));
      at += run + .62;
      from = to;
    }
    _scroll.jumpTo(0);
    _legs = legs;
    _ticker.start();
  }

  void _drive(Duration elapsed) {
    final t = elapsed.inMicroseconds / 1e6, leg = _legs.lastWhere((l) => t >= l.begin), k = ((t - leg.begin) / (leg.end - leg.begin)).clamp(0.0, 1.0);
    _scroll.jumpTo(leg.from + (leg.to - leg.from) * Curves.easeInOut.transform(k));
    if (t > _legs.last.end + .4) _end(finished: true);
  }

  /// A touch ends the drive; the photos are in their places either way.
  void _end({bool finished = false}) {
    if (!_ticker.isActive) return;
    _ticker.stop();
    setState(() => _waiting = const {});
    _say(_after);
  }

  @override
  Widget build(BuildContext context) {
    final diary = ref.watch(diaryProvider).value ?? const Diary();
    final outings = ref.watch(outingsProvider);
    // Loading more drives can put an earlier one in front of this outing.
    final outing = outings.where((o) => o.drives.any((d) => d.id == widget.id)).firstOrNull ?? _outing;
    if (outing == null) return const Scaffold(body: SizedBox());
    if (!_named) {
      _named = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? unawaited(_book.findNames(outing)) : null);
    }
    final now = ref.watch(clockProvider)();
    if (_map == null || !_sameStops(_outing!, outing)) _map = RoadMap(_bands(outing));
    _outing = outing;
    final top = MediaQuery.paddingOf(context).top, bottom = MediaQuery.paddingOf(context).bottom;
    final photos = diary.placed(outing, now), sky = _map!.bands.first.sky;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: sky.dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: Color(_map!.bands.last.sky.color),
        body: Stack(children: [
          Listener(
            onPointerDown: (_) => _end(),
            child: SingleChildScrollView(
              controller: _scroll,
              // Overscroll would show the end's colour above the beginning.
              physics: const ClampingScrollPhysics(),
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              child: Stack(key: _page, children: [
                Positioned.fill(child: RepaintBoundary(child: CustomPaint(painter: GroundPainter(_map!, _page)))),
                Positioned.fill(child: RoadCar(_map!, _scroll)),
                Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: _content(outing, diary, photos, now, top, bottom)),
              ]),
            ),
          ),
          Positioned(top: top + 8, left: 10, child: _Round(VfIcon.back, tr.back, () => Navigator.of(context).pop())),
          Positioned(
            left: 18, right: 18, bottom: bottom + 18,
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 200),
              child: _ticker.isActive
                  ? const SizedBox()
                  : _busy != null || _said == null && photos.isEmpty && outing.visits.isNotEmpty && MediaQuery.viewInsetsOf(context).bottom == 0
                      ? BigButton(key: const ValueKey('add'), _busy ?? tr.diaryAdd, onPressed: _busy == null ? _add : null)
                      : _said != null
                          ? _Said(_said!)
                          : const SizedBox(),
            ),
          ),
        ]),
      ),
    );
  }

  static bool _sameStops(Outing a, Outing b) =>
      a.stops.length == b.stops.length && a.cameHome == b.cameHome && a.start == b.start && [for (final (i, s) in a.stops.indexed) s.id == b.stops[i].id].every((same) => same);

  static List<Band> _bands(Outing outing) {
    final bands = <Band>[Band(Sky.at(outing.start, outing.drives.first.start), first: true)];
    for (final (i, s) in outing.stops.indexed) {
      // The light of the visit, not of the minute of parking; a long stay is remembered by its beginning.
      final stay = s.until?.difference(s.from) ?? Duration.zero, into = stay ~/ 2 < const Duration(minutes: 40) ? stay ~/ 2 : const Duration(minutes: 40);
      bands
        ..add(Band(Sky.at(s.leg.start, s.leg.drives.first.start)))
        ..add(Band(Sky.at(s.from.add(into), s.point), stop: true, right: i.isEven, last: i == outing.stops.length - 1));
    }
    return bands;
  }

  List<Widget> _content(Outing outing, Diary diary, Map<String, List<DiaryPhoto>> photos, DateTime now, double top, double bottom) {
    final bands = _map!.bands, first = bands.first, ink = inkOf(first.sky);
    final startPlace = outing.base?.name;
    return [
      SizedBox(
        key: first.key,
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: 560 + top),
          child: IntrinsicHeight(
            child: DefaultTextStyle.merge(
              style: TextStyle(color: ink),
              child: Padding(
                padding: EdgeInsets.fromLTRB(24, top + 76, 24, 166),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  _Tap(
                    label: tr.diaryRename,
                    onTap: () => _rename(outingTitle(outing, diary), (text) => _book.retitle(outing, text)),
                    child: Text(keepWords(outingTitle(outing, diary)), style: Type.headline.copyWith(fontSize: 40, height: 1.14)),
                  ),
                  const SizedBox(height: 8),
                  Text(_dates(outing), style: Type.body.copyWith(fontSize: 16)),
                  const SizedBox(height: 60),
                  const Spacer(),
                  Padding(
                    padding: const EdgeInsets.only(left: 60),
                    child: Text.rich(TextSpan(children: [
                      if (startPlace != null) TextSpan(text: '$startPlace\n', style: Type.section),
                      TextSpan(text: tr.driveStarted(time: clock(outing.start)), style: Type.body),
                    ])),
                  ),
                ]),
              ),
            ),
          ),
        ),
      ),
      for (final (i, s) in outing.stops.indexed) ...[
        _Sign(key: bands[i * 2 + 1].key, leg: s.leg, right: i.isEven, ink: inkOf(bands[i * 2 + 1].sky), newDay: _newDay(outing, i)),
        if (outing.cameHome && i == outing.stops.length - 1)
          _End(key: bands[i * 2 + 2].key, outing: outing, photos: photos.values.fold(0, (n, l) => n + l.length), right: i.isEven, ink: inkOf(bands[i * 2 + 2].sky), bottom: bottom, onAdd: photos.isEmpty ? null : _add)
        else
          _StopBand(
            key: bands[i * 2 + 2].key,
            stop: s, name: stopName(s, diary), line: diary.lines[s.id] ?? '', right: i.isEven, ink: inkOf(bands[i * 2 + 2].sky), now: now,
            photos: photos[s.id] ?? const [], waiting: _waiting, scroll: _scroll, pathOf: _book.pathOf,
            bottom: i == outing.stops.length - 1 ? bottom + 110 : 6,
            onWrite: (text) => unawaited(_book.write(outing, s.id, text)),
            onRename: () => _rename(stopName(s, diary), (text) => _book.rename(outing, s.id, text)),
            onAdd: () => _add(s),
            // Still out: there is no arrival yet that could hold the button.
            onMore: i == outing.stops.length - 1 && photos.isNotEmpty ? _add : null,
            onOpen: (photo) => Navigator.of(context).push(PageRouteBuilder<void>(
              opaque: false,
              pageBuilder: (_, _, _) => PhotoScreen(stopName(s, diary), photos[s.id]!, photo),
              transitionsBuilder: (_, a, _, child) => FadeTransition(opacity: a, child: child),
            )),
          ),
      ],
    ];
  }

  static String _dates(Outing o) => o.days == 1 ? fullDate(o.start) : '${fullDate(o.start)} – ${monthDay(o.end)}';

  static String? _newDay(Outing outing, int i) {
    if (i == 0) return null;
    final day = koreanDay(outing.stops[i].leg.start) - koreanDay(outing.start);
    return day == koreanDay(outing.stops[i - 1].leg.start) - koreanDay(outing.start) ? null : tr.diaryDayOf(n: day + 1, date: monthDay(outing.stops[i].leg.start));
  }

  Future<void> _rename(String now, Future<void> Function(String) keep) async {
    final text = await showGarageSheet<String>(context, (_) => _NameSheet(now));
    if (text != null && text != now) await keep(text);
  }
}

class _NameSheet extends StatefulWidget {
  const _NameSheet(this.name);
  final String name;
  @override
  State<_NameSheet> createState() => _NameSheetState();
}

class _NameSheetState extends State<_NameSheet> {
  late final _text = TextEditingController(text: widget.name)..selection = TextSelection(baseOffset: 0, extentOffset: widget.name.length);

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SheetBody(title: tr.diaryRename, children: [
        TextField(controller: _text, autofocus: true, maxLength: 40, textInputAction: TextInputAction.done, onSubmitted: (t) => Navigator.pop(context, t)),
        const SizedBox(height: 12),
        BigButton(tr.diaryKeep, onPressed: () => Navigator.pop(context, _text.text)),
      ]);
}

/// A round button that reads on every sky.
class _Round extends StatelessWidget {
  const _Round(this.icon, this.label, this.onTap);
  final VfIcon icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: label,
        child: Material(
          color: const Color(0xA6101916),
          shape: const CircleBorder(),
          clipBehavior: Clip.antiAlias,
          child: InkWell(onTap: onTap, child: SizedBox.square(dimension: 46, child: Center(child: VfIconView(icon, size: 22, color: const Color(0xFFFFFFFF))))),
        ),
      );
}

class _Said extends StatelessWidget {
  const _Said(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 15),
          decoration: BoxDecoration(color: Garage.asphalt, borderRadius: BorderRadius.circular(14), boxShadow: const [BoxShadow(color: Color(0x55000000), blurRadius: 20, offset: Offset(0, 8))]),
          child: Prose(text, style: Type.body.copyWith(color: const Color(0xFFFFFFFF))),
        ),
      );
}

class _Tap extends StatelessWidget {
  const _Tap({required this.label, required this.onTap, required this.child});
  final String label;
  final VoidCallback onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) => Semantics(button: true, hint: label, child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: onTap, child: child));
}

/// The drive between two stops, written next to the bend of the road.
class _Sign extends StatelessWidget {
  const _Sign({super.key, required this.leg, required this.right, required this.ink, this.newDay});
  final Leg leg;
  final bool right;
  final Color ink;
  final String? newDay;

  @override
  Widget build(BuildContext context) {
    final used = leg.percent;
    return ConstrainedBox(
      constraints: BoxConstraints(minHeight: newDay == null ? 330 : 380),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(24, 48, 24, 170),
        child: Align(
          alignment: right ? Alignment.topRight : Alignment.topLeft,
          child: FractionallySizedBox(
            // The road leaves from the other side and crosses below.
            widthFactor: .5,
            child: Column(crossAxisAlignment: right ? CrossAxisAlignment.end : CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              if (newDay != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(keepWords(newDay!), textAlign: right ? TextAlign.end : null, style: Type.section.copyWith(color: ink))),
              if (leg.km case final km?)
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text.rich(TextSpan(children: [
                    for (final part in amountParts(distance(km))) TextSpan(text: part.text, style: part.number ? Type.figure.copyWith(fontSize: 34, height: 1.1) : Type.strong),
                  ]), style: TextStyle(color: ink)),
                ),
              const SizedBox(height: 2),
              Text(
                [duration(leg.minutes), if (used != null && used > 0) tr.batteryPercent(n: used)].join('\n'),
                textAlign: right ? TextAlign.end : null, style: Type.body.copyWith(color: ink, height: 1.35),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Room for the road on one side.
class _Beside extends StatelessWidget {
  const _Beside({required this.right, required this.ink, required this.bottom, required this.children});
  final bool right;
  final Color ink;
  final double bottom;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(right ? 24 : 90, 6, right ? 90 : 24, bottom),
        child: DefaultTextStyle.merge(style: TextStyle(color: ink), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)),
      );
}

class _StopBand extends StatefulWidget {
  const _StopBand({
    super.key, required this.stop, required this.name, required this.line, required this.right, required this.ink, required this.now, required this.photos,
    required this.waiting, required this.scroll, required this.pathOf, required this.bottom, required this.onWrite, required this.onRename, required this.onAdd, required this.onOpen, this.onMore,
  });
  final Stop stop;
  final String name, line;
  final bool right;
  final Color ink;
  final DateTime now;
  final List<DiaryPhoto> photos;
  final Set<String> waiting;
  final ScrollController scroll;
  final String Function(DiaryPhoto) pathOf;
  final double bottom;
  final void Function(String) onWrite;
  final VoidCallback onRename, onAdd;
  final VoidCallback? onMore;
  final void Function(DiaryPhoto) onOpen;

  @override
  State<_StopBand> createState() => _StopBandState();
}

class _StopBandState extends State<_StopBand> {
  late final _line = TextEditingController(text: widget.line);
  Timer? _save;

  @override
  void didUpdateWidget(_StopBand old) {
    super.didUpdateWidget(old);
    // A restored backup may bring other words; never replace what is being typed.
    if (widget.line != old.line && _save == null && widget.line != _line.text) _line.text = widget.line;
  }

  @override
  void dispose() {
    if (_save != null) _keep();
    _line.dispose();
    super.dispose();
  }

  void _keep() {
    _save?.cancel();
    _save = null;
    widget.onWrite(_line.text);
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.stop, until = s.until;
    final since = clock(s.from);
    return _Beside(right: widget.right, ink: widget.ink, bottom: widget.bottom, children: [
      _Tap(label: tr.diaryRename, onTap: widget.onRename, child: Text(keepWords(widget.name), style: Type.title.copyWith(fontSize: _long(widget.name) ? 20 : 26, fontWeight: FontWeight.w900, height: 1.2))),
      const SizedBox(height: 3),
      Text(until == null ? tr.since(from: since) : tr.fromFor(from: since, span: remaining(until, s.from)), style: Type.body),
      const SizedBox(height: 14),
      _Bays(widget),
      const SizedBox(height: 6),
      TextField(
        controller: _line,
        minLines: 1, maxLines: 8, maxLength: 300,
        style: Type.body.copyWith(fontSize: 17, height: 1.5, color: widget.ink),
        cursorColor: widget.ink,
        // The keyboard has a key for the next line; what is typed is kept without a button.
        onChanged: (_) {
          _save?.cancel();
          _save = Timer(const Duration(milliseconds: 700), _keep);
        },
        onTapOutside: (_) => FocusScope.of(context).unfocus(),
        decoration: InputDecoration(
          hintText: tr.diaryLine, counterText: '', filled: false, isDense: true,
          hintStyle: Type.body.copyWith(fontSize: 17, color: widget.ink.withValues(alpha: .74)),
          contentPadding: const EdgeInsets.symmetric(vertical: 10),
          border: InputBorder.none, enabledBorder: InputBorder.none,
          focusedBorder: UnderlineInputBorder(borderSide: BorderSide(color: widget.ink, width: 2)),
        ),
      ),
      if (widget.onMore case final more?) Padding(padding: const EdgeInsets.only(top: 18), child: BigButton(tr.diaryAddMore, onPressed: more)),
    ]);
  }
}

/// Bays painted on three sides, open to the road. Every photo stands in one.
class _Bays extends StatelessWidget {
  const _Bays(this.of);
  final _StopBand of;
  static const _paint = BorderSide(color: Color(0xFFFFFFFF), width: 4);
  static const _most = 7;

  @override
  Widget build(BuildContext context) {
    final photos = of.photos;
    if (photos.isEmpty) {
      return Semantics(
        button: true,
        label: tr.diaryAddHere,
        child: GestureDetector(
          onTap: of.onAdd,
          child: Container(
            height: 128,
            decoration: BoxDecoration(color: Garage.green, border: Border(top: _paint, bottom: _paint, left: of.right ? _paint : BorderSide.none, right: of.right ? BorderSide.none : _paint)),
            alignment: Alignment.center,
            child: ExcludeSemantics(child: Text(tr.diaryAddHere, textAlign: TextAlign.center, style: Type.strong.copyWith(color: const Color(0xFFFFFFFF)))),
          ),
        ),
      );
    }
    final shown = photos.take(_most).toList(), more = photos.length - shown.length;
    final rows = <List<DiaryPhoto>>[];
    var i = 0;
    if (shown.length.isOdd) rows.add([shown[i++]]);
    for (; i < shown.length; i += 2) {
      rows.add([shown[i], shown[i + 1]]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Container(height: 4, color: _paint.color),
      for (final row in rows)
        Container(
          height: row.length == 1 ? 208 : 138,
          decoration: BoxDecoration(color: Garage.green, border: Border(bottom: _paint, left: of.right ? _paint : BorderSide.none, right: of.right ? BorderSide.none : _paint)),
          child: Row(children: [
            for (final (n, p) in row.indexed)
              Expanded(
                child: Container(
                  decoration: n > 0 ? const BoxDecoration(border: Border(left: _paint)) : null,
                  child: _Bay(of, p, more: more > 0 && p == shown.last ? more : 0),
                ),
              ),
          ]),
        ),
      Align(
        alignment: AlignmentDirectional.centerStart,
        child: TextButton(
          onPressed: of.onAdd,
          style: TextButton.styleFrom(foregroundColor: of.ink, padding: EdgeInsets.zero, minimumSize: const Size(48, 48), textStyle: Type.body.copyWith(fontFamily: 'Wanted Sans')),
          child: Text(tr.diaryAddHere),
        ),
      ),
    ]);
  }
}

/// A photo drives in from the road once it is on the screen.
class _Bay extends StatefulWidget {
  const _Bay(this.of, this.photo, {this.more = 0});
  final _StopBand of;
  final DiaryPhoto photo;
  final int more;
  @override
  State<_Bay> createState() => _BayState();
}

class _BayState extends State<_Bay> {
  bool _in = false;

  bool get _waits => widget.of.waiting.contains(widget.photo.file);

  @override
  void initState() {
    super.initState();
    _in = !_waits;
    widget.of.scroll.addListener(_look);
  }

  @override
  void didUpdateWidget(_Bay old) {
    super.didUpdateWidget(old);
    if (!_waits) {
      _in = true;
    } else if (!old.of.waiting.contains(widget.photo.file) || old.photo.file != widget.photo.file) {
      _in = false;
    }
  }

  @override
  void dispose() {
    widget.of.scroll.removeListener(_look);
    super.dispose();
  }

  void _look() {
    if (_in || !mounted) return;
    final box = context.findRenderObject();
    if (box is RenderBox && box.attached && box.localToGlobal(Offset.zero).dy < MediaQuery.sizeOf(context).height * .72) setState(() => _in = true);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.photo, at = p.taken == null ? null : clock(p.taken!);
    return Semantics(
      button: true,
      image: true,
      label: [widget.of.name, ?at].join(', '),
      child: GestureDetector(
        // A picture whose file is gone can still be opened and taken out.
        behavior: HitTestBehavior.opaque,
        onTap: () => widget.of.onOpen(p),
        child: ExcludeSemantics(
          child: ClipRect(
            child: AnimatedSlide(
              offset: _in ? Offset.zero : Offset(widget.of.right ? 1.1 : -1.1, 0),
              duration: const Duration(milliseconds: 750),
              curve: Curves.easeOutQuart,
              child: Stack(fit: StackFit.expand, children: [
                Image.file(File(widget.of.pathOf(p)), fit: BoxFit.cover, cacheWidth: 900, gaplessPlayback: true, errorBuilder: (_, _, _) => const SizedBox()),
                if (widget.more > 0)
                  ColoredBox(color: const Color(0x99101916), child: Center(child: Text('+${widget.more}', style: Type.figure.copyWith(color: const Color(0xFFFFFFFF)))))
                else if (at != null)
                  Positioned(
                    left: 9, right: 6, bottom: 6,
                    child: Text(at, style: Type.strong.copyWith(fontSize: 14, color: const Color(0xFFFFFFFF), shadows: const [Shadow(color: Color(0xCC000000), blurRadius: 6), Shadow(color: Color(0x99000000), blurRadius: 2)])),
                  ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

class _End extends StatelessWidget {
  const _End({super.key, required this.outing, required this.photos, required this.right, required this.ink, required this.bottom, this.onAdd});
  final Outing outing;
  final int photos;
  final bool right;
  final Color ink;
  final double bottom;
  final VoidCallback? onAdd;

  @override
  Widget build(BuildContext context) {
    Widget sum(String name, String value) => Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Text(name, style: Type.small),
          Text.rich(TextSpan(children: [
            for (final part in amountParts(value)) TextSpan(text: part.text, style: part.number ? Type.figure : Type.strong),
          ])),
        ]);
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 520),
      child: _Beside(right: right, ink: ink, bottom: bottom + 110, children: [
        const SizedBox(height: 60),
        Text(keepWords(switch (outing.stops.last.place) { final home? => tr.driveTo(place: home.name), null => tr.driveReturned }), style: Type.title.copyWith(fontSize: 26, fontWeight: FontWeight.w900)),
        Text(clock(outing.end), style: Type.body),
        const SizedBox(height: 18),
        Wrap(spacing: 24, runSpacing: 12, children: [
          sum(tr.driveDistance, distance(outing.km)),
          sum(tr.diaryStops, tr.diaryStopCount(n: outing.visits.length)),
          if (photos > 0) sum(tr.diaryPhotos, tr.diaryPhotoCount(n: photos)),
        ]),
        const SizedBox(height: 20),
        Prose(tr.diaryOnlyHere, style: Type.body),
        if (onAdd != null) ...[
          const SizedBox(height: 18),
          BigButton(tr.diaryAddMore, onPressed: onAdd),
        ],
      ]),
    );
  }
}

/// The photos of one stop, one at a time.
class PhotoScreen extends ConsumerStatefulWidget {
  const PhotoScreen(this.name, this.photos, this.first, {super.key});
  final String name;
  final List<DiaryPhoto> photos;
  final DiaryPhoto first;
  @override
  ConsumerState<PhotoScreen> createState() => _PhotoScreenState();
}

class _PhotoScreenState extends ConsumerState<PhotoScreen> {
  late int _at = widget.photos.indexOf(widget.first);
  late final _pages = PageController(initialPage: _at);

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  Future<void> _remove() async {
    final photo = widget.photos[_at];
    if (!await confirm(context, title: tr.diaryRemoveAsk, body: tr.diaryRemoveBody, action: tr.diaryRemove) || !mounted) return;
    final book = ref.read(diaryProvider.notifier);
    Navigator.of(context).pop();
    await book.remove(photo);
  }

  @override
  Widget build(BuildContext context) {
    final book = ref.read(diaryProvider.notifier), photo = widget.photos[_at], pad = MediaQuery.paddingOf(context);
    const white = Color(0xFFFFFFFF);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: const Color(0xFF000000),
        body: Stack(children: [
          PageView.builder(
            controller: _pages,
            itemCount: widget.photos.length,
            onPageChanged: (i) => setState(() => _at = i),
            itemBuilder: (_, i) => Image.file(File(book.pathOf(widget.photos[i])), fit: BoxFit.contain, errorBuilder: (_, _, _) => const SizedBox()),
          ),
          Positioned(top: pad.top + 8, left: 10, child: _Round(VfIcon.back, tr.back, () => Navigator.of(context).pop())),
          Positioned(
            left: 24, right: 16, bottom: pad.bottom + 16,
            child: Row(children: [
              Expanded(
                child: Text(
                  keepWords([widget.name, if (photo.taken != null) clock(photo.taken!)].join('\n')),
                  style: Type.strong.copyWith(color: white, shadows: const [Shadow(color: Color(0xFF000000), blurRadius: 8)]),
                ),
              ),
              const SizedBox(width: 12),
              TextButton(
                onPressed: _remove,
                style: TextButton.styleFrom(foregroundColor: white, minimumSize: const Size(48, 48), textStyle: Type.body.copyWith(fontFamily: 'Wanted Sans')),
                child: Text(tr.diaryRemove),
              ),
            ]),
          ),
        ]),
      ),
    );
  }
}
