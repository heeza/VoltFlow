import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import 'diary.dart';
import 'outing.dart';
import 'outing_screen.dart';
import 'phone_photos.dart';

void openOuting(BuildContext context, Outing outing) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => OutingScreen(outing.id)));

/// The way in from the drives tab: the last time the car went somewhere else than home and work.
class DiaryDoor extends ConsumerWidget {
  const DiaryDoor({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // A browser has nowhere to keep it.
    if (ref.watch(diaryRootProvider).value == null) return const SizedBox();
    // Without the saved places every commute would look like a day out.
    final places = ref.watch(placesProvider);
    if (places.isLoading && places.value == null) return const SizedBox();
    final diary = ref.watch(diaryProvider).value ?? const Diary(), now = ref.watch(clockProvider)();
    final last = ref.watch(outingsProvider).where((o) => !o.routine || diary.placed(o, now).isNotEmpty).firstOrNull;
    if (last == null) return const SizedBox();
    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 8, 24, 28),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: Text(tr.diary, style: Type.section)),
          TextButton(
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const DiaryScreen())),
            style: TextButton.styleFrom(foregroundColor: context.garage.ink, minimumSize: const Size(48, 44), textStyle: Type.body.copyWith(fontFamily: 'Wanted Sans')),
            child: Text(tr.diaryAll),
          ),
        ]),
        Prose(tr.diaryHow, style: Type.small.copyWith(color: context.garage.sub)),
        const SizedBox(height: 12),
        OutingCard(last, diary),
      ]),
    );
  }
}

/// A bay with the outing's best photo, or empty and waiting for one.
class OutingCard extends ConsumerWidget {
  const OutingCard(this.outing, this.diary, {super.key});
  final Outing outing;
  final Diary diary;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final placed = diary.placed(outing, ref.watch(clockProvider)());
    // The place with the most photos is what the day was about.
    final cover = placed.values.fold<List<DiaryPhoto>>(const [], (most, l) => l.length > most.length ? l : most).firstOrNull;
    const paint = BorderSide(color: Color(0xFFFFFFFF), width: 4);
    return Semantics(
      button: true,
      child: InkWell(
        onTap: () => openOuting(context, outing),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Container(
            height: cover == null ? 92 : outing.trip ? 216 : 150,
            decoration: const BoxDecoration(color: Garage.green, border: Border(top: paint, left: paint, right: paint)),
            child: cover != null
                ? Image.file(File(ref.read(diaryProvider.notifier).pathOf(cover)), fit: BoxFit.cover, cacheWidth: 1100, errorBuilder: (_, _, _) => const SizedBox())
                : Center(child: Text(tr.diaryAdd, style: Type.strong.copyWith(color: const Color(0xFFFFFFFF)))),
          ),
          const SizedBox(height: 10),
          Text(keepWords(outingTitle(outing, diary)), style: Type.title.copyWith(fontSize: 21)),
          const SizedBox(height: 2),
          Text(
            [monthDay(outing.start), distance(outing.km), tr.diaryStopCount(n: outing.visits.length)].join(', '),
            style: Type.small.copyWith(color: context.garage.sub),
          ),
        ]),
      ),
    );
  }
}

enum _Kind { all, trips, days }

class DiaryScreen extends ConsumerStatefulWidget {
  const DiaryScreen({super.key});
  @override
  ConsumerState<DiaryScreen> createState() => _DiaryScreenState();
}

class _DiaryScreenState extends ConsumerState<DiaryScreen> with SheetWork {
  final _scroll = ScrollController();
  _Kind _kind = _Kind.all;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_more);
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _more() async {
    if (_scroll.position.extentAfter > 500) return;
    try {
      await ref.read(drivesProvider.notifier).loadMore();
    } on ApiError catch (error) {
      if (mounted) showMessage(context, messageFor(error));
    }
  }

  Future<void> _pack() => work(() async {
        final file = await ref.read(diaryProvider.notifier).pack();
        await SharePlus.instance.share(ShareParams(files: [XFile(file.path, mimeType: 'application/zip')]));
      });

  Future<void> _unpack() => work(() async {
        final path = await ref.read(phonePhotosProvider).open();
        if (path == null) return;
        try {
          final photos = await ref.read(diaryProvider.notifier).unpack(path);
          if (mounted) showMessage(context, tr.diaryRestored(n: photos));
        } finally {
          await File(path).delete();
        }
      });

  @override
  Widget build(BuildContext context) {
    final diary = ref.watch(diaryProvider).value ?? const Diary(), now = ref.watch(clockProvider)(), g = context.garage;
    final page = ref.watch(drivesProvider), sub = Type.small.copyWith(color: g.sub);
    final rows = <Widget>[];
    // Days of nothing but commuting stand together in one line.
    var commutes = <Outing>[];
    void fold() {
      if (commutes.isEmpty) return;
      final km = commutes.fold<double>(0, (sum, o) => sum + o.km), from = monthDay(commutes.last.start), to = monthDay(commutes.first.start);
      rows.add(Padding(
        padding: const EdgeInsets.only(bottom: 26),
        child: InfoRow(title: tr.diaryCommute, detail: [from == to ? from : '$from – $to', tr.days(n: commutes.length)].join(', '), value: distance(km)),
      ));
      commutes = [];
    }

    for (final o in ref.watch(outingsProvider)) {
      if (o.routine && diary.placed(o, now).isEmpty && !diary.titles.containsKey(o.id)) {
        if (_kind != _Kind.trips) commutes.add(o);
        continue;
      }
      if (_kind == _Kind.trips && !o.trip || _kind == _Kind.days && o.trip) continue;
      fold();
      rows.add(Padding(padding: const EdgeInsets.only(bottom: 28), child: OutingCard(o, diary)));
    }
    fold();
    final empty = rows.isEmpty;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: tr.back, icon: const VfIconView(VfIcon.back), onPressed: () => Navigator.pop(context)),
        title: Text(tr.diary),
      ),
      body: SafeArea(
        child: ListView(controller: _scroll, padding: const EdgeInsets.fromLTRB(24, 8, 24, 32), children: [
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final (kind, name) in [(_Kind.all, tr.diaryKindAll), (_Kind.trips, tr.diaryKindTrips), (_Kind.days, tr.diaryKindDays)])
              Choice(name, selected: _kind == kind, onTap: () => setState(() => _kind = kind)),
          ]),
          const SizedBox(height: 22),
          ...rows,
          if (page.value == null) Loaded(page, onRetry: () => ref.invalidate(drivesProvider), builder: (_) => const SizedBox()),
          if (empty && page.value != null) ...[
            Text(tr.diaryEmpty, style: Type.section),
            const SizedBox(height: 6),
            Prose(tr.diaryEmptyBody, style: Type.body.copyWith(color: g.sub)),
            const SizedBox(height: 28),
          ],
          if (page.value?.nextCursor != null) ...[
            BigButton.quiet(context, tr.diaryEarlier, onPressed: () async {
              try {
                await ref.read(drivesProvider.notifier).loadMore();
              } on ApiError catch (error) {
                if (context.mounted) showMessage(context, messageFor(error));
              }
            }),
            const SizedBox(height: 32),
          ],
          Text(tr.diaryBackup, style: Type.section),
          const SizedBox(height: 6),
          Prose('${tr.diaryOnlyHere} ${tr.diaryBackupWhy}', style: sub),
          const SizedBox(height: 14),
          SheetProblem(problem == null ? null : diaryMessage(problem!)),
          BigButton.quiet(context, tr.diaryPack, busy: busy, onPressed: diary.drives.isEmpty ? null : _pack),
          const SizedBox(height: 10),
          BigButton.quiet(context, tr.diaryUnpack, busy: busy, onPressed: _unpack),
        ]),
      ),
    );
  }
}
