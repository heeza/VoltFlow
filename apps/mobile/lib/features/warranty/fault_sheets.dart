import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';

/// More than this many days in repair within the period is enough by itself.
const _repairDaysLimit = 30;

/// What to do next about a fault.
String stepTitle(Fault fault) => switch (fault.step) {
      FaultStep.needRepair => tr.stepNeedRepair,
      FaultStep.inRepair => tr.stepInRepair,
      FaultStep.watch => tr.stepWatch,
      FaultStep.repairAgain => tr.stepRepairAgain,
      FaultStep.notify => tr.stepNotify,
      FaultStep.canApply => tr.stepCanApply,
      FaultStep.warrantyOnly => tr.stepWarrantyOnly,
      FaultStep.closed => tr.stepClosed,
    };

String? _stepBody(Fault fault) => switch (fault.step) {
      FaultStep.needRepair => tr.stepNeedRepairWhy,
      FaultStep.inRepair => tr.stepInRepairWhy(n: _repairDaysLimit),
      FaultStep.watch => tr.stepWatchWhy,
      FaultStep.repairAgain => tr.stepRepairAgainWhy,
      FaultStep.notify => tr.stepNotifyWhy,
      FaultStep.canApply => fault.applyBy == null ? null : tr.stepCanApplyWhy(date: fullDate(fault.applyBy!)),
      FaultStep.warrantyOnly => tr.stepWarrantyOnlyWhy,
      FaultStep.closed => null,
    };

/// A day in Korea between [first] and [last], or null when the owner changed their mind.
Future<DateTime?> pickDay(BuildContext context, {required DateTime first, required DateTime last, required String help, DateTime? initial}) async {
  // The picker works with plain dates of the phone.
  DateTime plain(DateTime day) => DateUtils.dateOnly(DateTime.parse(dayParam(day)));
  final from = plain(first), to = plain(last), start = plain(initial ?? last);
  final picked = await showDatePicker(
    context: context,
    firstDate: from,
    lastDate: to.isBefore(from) ? from : to,
    initialDate: start.isBefore(from) ? from : start.isAfter(to) ? to : start,
    helpText: help,
  );
  return picked == null ? null : calendarDay('${picked.year}-${'${picked.month}'.padLeft(2, '0')}-${'${picked.day}'.padLeft(2, '0')}');
}

/// One dated entry in the story of a fault. [save] puts another day in its place.
typedef _Event = ({String title, DateTime day, DateTime first, DateTime last, Json Function(DateTime day) save});

/// The story of one fault, what it is good for, and the text to send.
class FaultSheet extends ConsumerStatefulWidget {
  const FaultSheet(this.id, {super.key});
  final String id;
  @override
  ConsumerState<FaultSheet> createState() => _FaultSheetState();
}

class _FaultSheetState extends ConsumerState<FaultSheet> with SheetWork {
  String get _path => '/vehicles/${ref.read(vehicleProvider)!.id}/warranty/faults/${widget.id}';

  /// The sheet stays busy until the new state is there, so that no second tap works on the old one.
  Future<void> _save(Json fault) => work(() async {
        await ref.read(apiProvider).put(_path, fault);
        ref.invalidate(warrantyProvider);
        await ref.read(warrantyProvider.future);
      });

  Future<void> _delete() async {
    if (!await confirm(context, title: tr.faultDelete, body: tr.faultDeleteWhy, action: tr.delete)) return;
    await work(() async {
      await ref.read(apiProvider).delete(_path);
      ref.invalidate(warrantyProvider);
      if (mounted) Navigator.pop(context);
    });
  }

  Future<void> _document(String kind) => work(() async {
        final text = (await ref.read(apiProvider).get('$_path/document', query: {'kind': kind}) as Json)['text'] as String;
        // Not awaited: the buttons below it must not stay busy while it is read.
        if (mounted) unawaited(showGarageSheet<void>(context, (_) => DocumentSheet(text, notice: kind == 'notice')));
      });

  static Json _with(Fault fault, List<Repair> repairs) => {...fault.toJson(), 'repairs': [for (final r in repairs) r.toJson()]};

  /// Every date can move only as far as its neighbours, because one follows from the other.
  static List<_Event> _events(Fault fault, DateTime today) {
    final repairs = fault.repairs;
    final days = [fault.startedOn, for (final r in repairs) ...[r.requestedOn, ?r.finishedOn, ?r.recurredOn]];
    var at = 0;
    _Event event(String title, Json Function(DateTime) save) {
      final i = at++;
      return (title: title, day: days[i], first: i == 0 ? DateTime.utc(2017) : days[i - 1], last: i + 1 < days.length ? days[i + 1] : today, save: save);
    }

    Json changed(int i, Repair repair) => _with(fault, [...repairs]..[i] = repair);
    final told = fault.notifiedOn;
    return [
      event(tr.eventStarted, (day) => {...fault.toJson(), 'startedOn': dayParam(day)}),
      for (final (i, r) in repairs.indexed) ...[
        event(tr.eventRequested(n: i + 1), (day) => changed(i, Repair(day, r.finishedOn, r.recurredOn))),
        if (r.finishedOn != null) event(tr.eventFinished(n: i + 1), (day) => changed(i, Repair(r.requestedOn, day, r.recurredOn))),
        if (r.recurredOn != null) event(tr.eventRecurred, (day) => changed(i, Repair(r.requestedOn, r.finishedOn, day))),
      ],
      if (told != null)
        (title: tr.eventNotified, day: told, first: fault.startedOn, last: today, save: (day) => {...fault.toJson(), 'notifiedOn': dayParam(day)}),
    ];
  }

  /// The one thing that can happen next: into repair, out of repair, or back again.
  static ({String action, DateTime first, Json Function(DateTime) save}) _next(Fault fault) {
    final repairs = fault.repairs, last = repairs.lastOrNull;
    if (last != null && last.finishedOn == null) {
      return (action: tr.addFinished, first: last.requestedOn, save: (day) => _with(fault, [...repairs]..last = Repair(last.requestedOn, day)));
    }
    if (last != null && last.recurredOn == null) {
      return (action: tr.addRecurred, first: last.finishedOn!, save: (day) => _with(fault, [...repairs]..last = Repair(last.requestedOn, last.finishedOn, day)));
    }
    return (action: tr.addRequested, first: last?.recurredOn ?? fault.startedOn, save: (day) => _with(fault, [...repairs, Repair(day)]));
  }

  static List<Repair> _withoutLast(Fault fault) {
    final repairs = [...fault.repairs], last = repairs.removeLast();
    return [
      ...repairs,
      if (last.recurredOn != null) Repair(last.requestedOn, last.finishedOn) else if (last.finishedOn != null) Repair(last.requestedOn),
    ];
  }

  Future<void> _dated(String help, DateTime first, DateTime last, Json Function(DateTime) save, [DateTime? initial]) async {
    final day = await pickDay(context, first: first, last: last, initial: initial, help: help);
    if (day != null) await _save(save(day));
  }

  @override
  Widget build(BuildContext context) {
    final w = ref.watch(warrantyProvider).value;
    final fault = w?.faults.where((f) => f.id == widget.id).firstOrNull;
    if (w == null || fault == null) return const SizedBox(height: 120);
    final sub = Type.body.copyWith(color: context.garage.sub);
    final body = _stepBody(fault), events = _events(fault, w.today), next = _next(fault);
    final counts = !fault.closed && fault.step != FaultStep.warrantyOnly;
    final telling = fault.step == FaultStep.notify || fault.step == FaultStep.canApply;
    Widget gap(Widget child) => Padding(padding: const EdgeInsets.only(top: 10), child: child);
    void addNext() => _dated(next.action, next.first, w.today, next.save);

    return SheetBody(title: keepWords(stepTitle(fault)), children: [
      Text(fault.title, style: Type.strong),
      if (body != null) Padding(padding: const EdgeInsets.only(top: 6), child: Prose(body, style: sub)),
      const SizedBox(height: 14),
      if (counts) ...[
        InfoRow(title: tr.repairCount, value: tr.countOf(n: fault.repairCount, of: fault.repairsNeeded)),
        InfoRow(title: tr.repairDays, value: tr.days(n: fault.repairDays), valueDetail: tr.repairDaysRule(n: _repairDaysLimit)),
      ],
      const SizedBox(height: 14),
      SheetProblem(problem),
      if (!fault.closed) ...[
        if (telling) ...[
          BigButton(tr.documentNotice, busy: busy, onPressed: () => _document('notice')),
          if (fault.notifiedOn == null)
            gap(BigButton.quiet(context, tr.addNotified, busy: busy,
                onPressed: () => _dated(tr.addNotified, fault.startedOn, w.today, (day) => {...fault.toJson(), 'notifiedOn': dayParam(day)}))),
          gap(BigButton.quiet(context, next.action, busy: busy, onPressed: addNext)),
        ] else if (fault.step == FaultStep.inRepair || fault.step == FaultStep.watch) ...[
          BigButton(next.action, busy: busy, onPressed: addNext),
          gap(BigButton.quiet(context, tr.documentService, busy: busy, onPressed: () => _document('service'))),
        ] else ...[
          BigButton(tr.documentService, busy: busy, onPressed: () => _document('service')),
          gap(BigButton.quiet(context, next.action, busy: busy, onPressed: addNext)),
        ],
        const SizedBox(height: 22),
      ],
      Text(tr.faultStory, style: Type.section),
      const SizedBox(height: 4),
      for (final (i, event) in events.indexed)
        InfoRow(
          divider: i > 0,
          title: event.title,
          value: fullDate(event.day),
          onTap: busy || fault.closed ? null : () => _dated(event.title, event.first, event.last, event.save, event.day),
        ),
      if (!fault.closed) ...[
        if (fault.notifiedOn != null)
          InfoRow(title: tr.undoNotified, onTap: busy ? null : () => _save({...fault.toJson(), 'notifiedOn': null})),
        if (fault.repairs.isNotEmpty) InfoRow(title: tr.undoRepair, onTap: busy ? null : () => _save(_with(fault, _withoutLast(fault)))),
        InfoRow(
          title: tr.faultEdit,
          trailing: const VfIconView(VfIcon.next, size: 20),
          onTap: busy ? null : () => showGarageSheet<void>(context, (_) => FaultFormSheet(today: w.today, fault: fault)),
        ),
      ],
      InfoRow(
        title: fault.closed ? tr.faultReopen : tr.faultClose,
        onTap: busy ? null : () => _save({...fault.toJson(), 'closed': !fault.closed}),
      ),
      InfoRow(title: tr.faultDeleteRow, onTap: busy ? null : _delete),
    ]);
  }
}

/// A new fault, from a code the car sent or in the owner's own words, or a change to an old one.
class FaultFormSheet extends ConsumerStatefulWidget {
  const FaultFormSheet({super.key, required this.today, this.sign, this.fault});
  final DateTime today;
  final CarSign? sign;
  final Fault? fault;
  @override
  ConsumerState<FaultFormSheet> createState() => _FaultFormSheetState();
}

class _FaultFormSheetState extends ConsumerState<FaultFormSheet> with SheetWork {
  static const _maxTitle = 80;

  // Korean for the document, whatever the app speaks.
  late final _title = TextEditingController(text: widget.fault?.title ?? _short(widget.sign?.titleKo ?? ''));
  late bool _serious = widget.fault?.serious ?? false;
  late DateTime _started = widget.fault?.startedOn ?? (widget.sign == null ? widget.today : calendarDay(dayParam(widget.sign!.firstAt)));

  static String _short(String text) => text.length > _maxTitle ? text.substring(0, _maxTitle) : text;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final title = _title.text.trim(), fault = widget.fault;
    if (title.isEmpty) return setState(() => problem = tr.faultNeedsTitle);
    await work(() async {
      final api = ref.read(apiProvider), path = '/vehicles/${ref.read(vehicleProvider)!.id}/warranty/faults';
      final body = {
        'alertCode': widget.sign?.code, 'notifiedOn': null, 'closed': false, 'repairs': <Json>[], ...?fault?.toJson(),
        'title': title, 'serious': _serious, 'startedOn': dayParam(_started),
      };
      final made = fault == null ? (await api.post(path, body: body) as Json)['id'] as String : null;
      if (fault != null) await api.put('$path/${fault.id}', body);
      ref.invalidate(warrantyProvider);
      if (!mounted) return;
      final navigator = Navigator.of(context);
      if (made != null) await ref.read(warrantyProvider.future);
      navigator.pop();
      // What to do about it is the next question.
      if (made != null && navigator.mounted) await showGarageSheet<void>(navigator.context, (_) => FaultSheet(made));
    });
  }

  @override
  Widget build(BuildContext context) {
    final fault = widget.fault, sub = Type.small.copyWith(color: context.garage.sub);
    final firstRepair = fault?.repairs.firstOrNull?.requestedOn ?? fault?.notifiedOn ?? widget.today;
    return SheetBody(title: fault == null ? tr.faultAdd : tr.faultEdit, children: [
      TextField(
        controller: _title,
        maxLength: _maxTitle,
        style: Type.body,
        decoration: InputDecoration(labelText: tr.faultTitle, hintText: tr.faultTitleHint, counterText: ''),
      ),
      const SizedBox(height: 18),
      Text(tr.faultWhere, style: Type.strong),
      const SizedBox(height: 8),
      SegmentedButton<bool>(
        segments: [
          ButtonSegment(value: true, label: FittedBox(fit: BoxFit.scaleDown, child: Text(tr.faultSerious))),
          ButtonSegment(value: false, label: FittedBox(fit: BoxFit.scaleDown, child: Text(tr.faultOther))),
        ],
        selected: {_serious},
        showSelectedIcon: false,
        onSelectionChanged: (s) => setState(() => _serious = s.first),
      ),
      const SizedBox(height: 8),
      Prose(tr.faultWhereWhy, style: sub),
      const SizedBox(height: 14),
      InfoRow(
        title: tr.eventStarted,
        value: fullDate(_started),
        trailing: const VfIconView(VfIcon.next, size: 20),
        onTap: () async {
          final day = await pickDay(context, first: DateTime.utc(2017), last: firstRepair, initial: _started, help: tr.eventStarted);
          if (day != null && mounted) setState(() => _started = day);
        },
      ),
      const SizedBox(height: 14),
      SheetProblem(problem),
      BigButton(tr.faultSave, busy: busy, onPressed: _save),
    ]);
  }
}

/// The text for Tesla Korea, to send or paste. It is Korean in every language of the app.
class DocumentSheet extends StatefulWidget {
  const DocumentSheet(this.text, {super.key, required this.notice});
  final String text;
  final bool notice;
  @override
  State<DocumentSheet> createState() => _DocumentSheetState();
}

class _DocumentSheetState extends State<DocumentSheet> {
  bool _copied = false;

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    return SheetBody(title: widget.notice ? tr.documentNotice : tr.documentService, children: [
      Prose(widget.notice ? tr.documentNoticeWhat : tr.documentServiceWhat, style: Type.body.copyWith(color: g.sub)),
      const SizedBox(height: 14),
      Container(
        padding: const EdgeInsets.all(16),
        color: g.panel,
        child: SelectableText(widget.text, style: Type.small),
      ),
      const SizedBox(height: 16),
      BigButton(_copied ? tr.documentCopied : tr.documentCopy, onPressed: () async {
        await Clipboard.setData(ClipboardData(text: widget.text));
        if (mounted) setState(() => _copied = true);
      }),
      const SizedBox(height: 10),
      BigButton.quiet(context, tr.documentShare, onPressed: () => SharePlus.instance.share(ShareParams(text: widget.text))),
    ]);
  }
}
