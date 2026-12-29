import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../diary/diary.dart';
import '../drives/drives_screen.dart' show RoadPainter;

/// Agree to, pause or withdraw the use of the car's location, and read how it was used.
class LocationScreen extends ConsumerStatefulWidget {
  const LocationScreen({super.key, this.beforeConnecting = false});

  /// Asked once before the first car is connected. Pops true when answered, so that connecting goes on either way.
  final bool beforeConnecting;

  @override
  ConsumerState<LocationScreen> createState() => _LocationScreenState();
}

Future<void> openLocation(BuildContext context) =>
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const LocationScreen()));

class _LocationScreenState extends ConsumerState<LocationScreen> with SheetWork {
  Future<void> _set(String? status) => work(() async {
        final api = ref.read(apiProvider);
        final json = status == null ? await api.delete('/me/location-consent') : await api.put('/me/location-consent', {'status': status});
        ref.read(locationConsentProvider.notifier).show(LocationConsent.fromJson(json as Json));
        ref.invalidate(locationUsesProvider);
        ref.invalidate(vehicleStateProvider);
        if (status == null) {
          await forgetDiaryPlaces(ref);
          ref.invalidate(drivesProvider);
          ref.invalidate(driveTrackProvider);
          ref.invalidate(chargesProvider);
        }
        if (mounted && widget.beforeConnecting) Navigator.pop(context, true);
      });

  Future<void> _withdraw() async {
    final sure = await confirm(context,
        title: tr.withdrawAsk,
        body: tr.withdrawBody,
        action: tr.withdraw);
    if (sure) await _set(null);
  }

  @override
  Widget build(BuildContext context) {
    final consent = ref.watch(locationConsentProvider);
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: tr.back, icon: const VfIconView(VfIcon.back), onPressed: () => Navigator.pop(context)),
        title: Text(tr.carLocation),
      ),
      body: SafeArea(
        child: Loaded(consent, onRetry: () => ref.invalidate(locationConsentProvider), builder: (c) => c.off ? _ask(context) : _manage(context, c)),
      ),
    );
  }

  Widget _ask(BuildContext context) {
    final g = context.garage;
    final sub = Type.body.copyWith(color: g.sub);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Expanded(
        child: ListView(padding: const EdgeInsets.only(bottom: 16), children: [
          Container(
            color: g.floor,
            height: (MediaQuery.sizeOf(context).height * .14).clamp(124, 150),
            child: ExcludeSemantics(child: CustomPaint(size: Size.infinite, painter: RoadPainter(_sample, tr.home, tr.work, g, margin: const EdgeInsets.fromLTRB(56, 44, 56, 40)))),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 22, 24, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Prose(tr.consentAsk, style: Type.title),
              const SizedBox(height: 10),
              Prose(tr.consentWhat, style: sub),
              const SizedBox(height: 10),
              Prose(tr.consentDrivers, style: Type.body.copyWith(color: g.ink)),
              const SizedBox(height: 14),
              InfoRow(divider: false, title: tr.useCost, detail: tr.consentCost),
              InfoRow(title: tr.driveList, detail: tr.consentDrives),
              InfoRow(title: tr.consentAutomation, detail: tr.consentAutomationDetail),
              const SizedBox(height: 14),
              Prose(tr.consentWithout, style: sub),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  style: TextButton.styleFrom(padding: EdgeInsets.zero),
                  onPressed: () => launchUrl(Uri.parse('${AppConfig.termsUrl}#location')),
                  child: Text(tr.consentTerms, style: Type.body.copyWith(color: g.ink, decoration: TextDecoration.underline)),
                ),
              ),
            ]),
          ),
        ]),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(24, 12, 24, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SheetProblem(problem),
          BigButton(tr.consentAgree, busy: busy, onPressed: () => _set('AGREED')),
          if (widget.beforeConnecting) ...[
            const SizedBox(height: 10),
            BigButton.quiet(context, tr.consentSkip, onPressed: busy ? null : () => Navigator.pop(context, true)),
          ],
        ]),
      ),
    ]);
  }

  Widget _manage(BuildContext context, LocationConsent consent) {
    final g = context.garage;
    final now = ref.watch(clockProvider)();
    final since = consent.changedAt == null ? null : tr.consentSince(time: dayAndClock(consent.changedAt!, now));
    return ListView(padding: const EdgeInsets.fromLTRB(24, 16, 24, 32), children: [
      Prose(consent.agreed ? tr.consentOn : tr.consentPaused, style: Type.title),
      const SizedBox(height: 10),
      Prose(
          [?since, consent.agreed ? tr.consentOnBody : tr.consentPausedBody].join(' '),
          style: Type.body.copyWith(color: g.sub)),
      const SizedBox(height: 20),
      SheetProblem(problem),
      if (consent.agreed)
        BigButton.quiet(context, tr.pause, busy: busy, onPressed: () => _set('PAUSED'))
      else
        BigButton(tr.resume, busy: busy, onPressed: () => _set('AGREED')),
      TextButton(
        onPressed: busy ? null : _withdraw,
        child: Text(tr.withdraw, style: Type.body.copyWith(color: g.danger)),
      ),
      const SizedBox(height: 20),
      Text(tr.usesTitle, style: Type.section),
      const SizedBox(height: 4),
      Prose(tr.usesNote, style: Type.small.copyWith(color: g.sub)),
      const SizedBox(height: 8),
      const _Uses(),
    ]);
  }
}

/// A made-up road for the drawing.
const _sample = [
  GeoPoint(37.5000, 127.0000), GeoPoint(37.5004, 127.0060), GeoPoint(37.5032, 127.0085), GeoPoint(37.5036, 127.0150),
  GeoPoint(37.5012, 127.0185), GeoPoint(37.5016, 127.0250), GeoPoint(37.5040, 127.0290),
];

class _Uses extends ConsumerWidget {
  const _Uses();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final now = ref.watch(clockProvider)();
    final g = context.garage;
    final manyCars = (ref.watch(vehiclesProvider).value?.length ?? 0) > 1;
    return Loaded(ref.watch(locationUsesProvider), onRetry: () => ref.invalidate(locationUsesProvider), builder: (page) {
      if (page.items.isEmpty) return Prose(tr.usesEmpty, style: Type.body.copyWith(color: g.sub));
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final (date, uses) in LocationUse.byDay(page.items, now)) ...[
          Padding(padding: const EdgeInsets.only(top: 14, bottom: 4), child: Text(sentence(date), style: Type.strong.copyWith(color: g.sub))),
          for (final (i, use) in uses.indexed)
            InfoRow(
              divider: i > 0,
              title: manyCars && use.vehicleName != null ? '${use.vehicleName}, ${use.title}' : use.title,
              detail: [if (use.recipient != null) tr.usesSent(recipient: use.recipient!), use.times].join('\n'),
            ),
        ],
        if (page.nextCursor != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: BigButton.quiet(context, tr.usesMore, onPressed: () => ref.read(locationUsesProvider.notifier).loadMore()),
          ),
      ]);
    });
  }
}

/// Stands where a feature cannot work because the location is off. Shows nothing while it is on or unknown.
class LocationOffNote extends ConsumerWidget {
  const LocationOffNote(this.reason, {super.key});
  final String reason;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final consent = ref.watch(locationConsentProvider).value;
    if (consent == null || consent.agreed) return const SizedBox();
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Prose(reason, style: Type.body.copyWith(color: context.garage.sub)),
        const SizedBox(height: 14),
        BigButton.quiet(context, tr.openLocation, onPressed: () => openLocation(context)),
      ]),
    );
  }
}
