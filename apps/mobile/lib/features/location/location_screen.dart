import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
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
          ref.invalidate(drivesProvider);
          ref.invalidate(driveTrackProvider);
          ref.invalidate(chargesProvider);
        }
        if (mounted && widget.beforeConnecting) Navigator.pop(context, true);
      });

  Future<void> _withdraw() async {
    final sure = await confirm(context,
        title: '위치 동의를 거둘까요?',
        body: '지금까지 저장한 차 위치와 주행 경로를 바로 지우며 되살릴 수 없습니다. 주행 거리와 충전 금액, 직접 등록한 장소는 남습니다.',
        action: '동의 거두고 위치 지우기');
    if (sure) await _set(null);
  }

  @override
  Widget build(BuildContext context) {
    final consent = ref.watch(locationConsentProvider);
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: '뒤로', icon: const VfIconView(VfIcon.back), onPressed: () => Navigator.pop(context)),
        title: const Text('차 위치'),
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
            child: ExcludeSemantics(child: CustomPaint(size: Size.infinite, painter: RoadPainter(_sample, '집', '회사', g, margin: const EdgeInsets.fromLTRB(56, 44, 56, 40)))),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 22, 24, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Prose('차가 어디 있었는지\n기록해도 될까요?', style: Type.title),
              const SizedBox(height: 10),
              Prose('테슬라가 보내 주는 차의 위치를 받아 아래 일에만 씁니다. 폰의 위치는 쓰지 않습니다.', style: sub),
              const SizedBox(height: 14),
              const InfoRow(divider: false, title: '충전 요금 계산', detail: '충전한 곳을 알아내 그곳의 요금으로 계산합니다'),
              const InfoRow(title: '주행 기록', detail: '달린 길과 출발지, 도착지를 남깁니다'),
              const InfoRow(title: '위치를 쓰는 자동화와 알림', detail: '집에 온 것을 알아보고, 차가 있는 곳의 날씨를 확인합니다'),
              const SizedBox(height: 14),
              Prose('동의하지 않아도 배터리 확인, 차 조작, 주행 거리 기록은 그대로 쓸 수 있습니다. 위치는 계정을 지우거나 동의를 거둘 때까지 보관하고, 설정에서 언제든 거두거나 잠시 멈출 수 있습니다.', style: sub),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(
                  style: TextButton.styleFrom(padding: EdgeInsets.zero),
                  onPressed: () => launchUrl(Uri.parse('${AppConfig.termsUrl}#location')),
                  child: Text('위치기반서비스 약관 보기', style: Type.body.copyWith(color: g.ink, decoration: TextDecoration.underline)),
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
          BigButton('동의하고 위치 기록하기', busy: busy, onPressed: () => _set('AGREED')),
          if (widget.beforeConnecting) ...[
            const SizedBox(height: 10),
            BigButton.quiet(context, '위치 없이 쓰기', onPressed: busy ? null : () => Navigator.pop(context, true)),
          ],
        ]),
      ),
    ]);
  }

  Widget _manage(BuildContext context, LocationConsent consent) {
    final g = context.garage;
    final now = ref.watch(clockProvider)();
    final since = consent.changedAt == null ? '' : '${dayAndClock(consent.changedAt!, now)}부터 ';
    return ListView(padding: const EdgeInsets.fromLTRB(24, 16, 24, 32), children: [
      Prose(consent.agreed ? '차의 위치를\n기록하고 있습니다' : '위치 기록을\n잠시 멈췄습니다', style: Type.title),
      const SizedBox(height: 10),
      Prose(
          consent.agreed
              ? '$since충전 요금 계산, 주행 기록, 자동화와 알림에 쓰고 있습니다.'
              : '$since새 위치를 받지도 쓰지도 않습니다. 그전에 저장한 주행 경로는 남아 있습니다.',
          style: Type.body.copyWith(color: g.sub)),
      const SizedBox(height: 20),
      SheetProblem(problem),
      if (consent.agreed)
        BigButton.quiet(context, '잠시 멈추기', busy: busy, onPressed: () => _set('PAUSED'))
      else
        BigButton('다시 기록하기', busy: busy, onPressed: () => _set('AGREED')),
      TextButton(
        onPressed: busy ? null : _withdraw,
        child: Text('동의 거두고 위치 지우기', style: Type.body.copyWith(color: g.danger)),
      ),
      const SizedBox(height: 20),
      const Text('위치를 받고 쓴 기록', style: Type.section),
      const SizedBox(height: 4),
      Prose('위치는 모두 테슬라에서 받았습니다. 기록은 6개월 뒤에 지워집니다.', style: Type.small.copyWith(color: g.sub)),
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
      if (page.items.isEmpty) return Prose('아직 위치를 받거나 쓴 적이 없습니다.', style: Type.body.copyWith(color: g.sub));
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final (date, uses) in LocationUse.byDay(page.items, now)) ...[
          Padding(padding: const EdgeInsets.only(top: 14, bottom: 4), child: Text(date, style: Type.strong.copyWith(color: g.sub))),
          for (final (i, use) in uses.indexed)
            InfoRow(
              divider: i > 0,
              title: manyCars && use.vehicleName != null ? '${use.vehicleName}, ${use.title}' : use.title,
              detail: [if (use.recipient != null) '${use.recipient}에 1km쯤으로 뭉갠 위치를 보냄', use.times].join('\n'),
            ),
        ],
        if (page.nextCursor != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: BigButton.quiet(context, '이전 기록 보기', onPressed: () => ref.read(locationUsesProvider.notifier).loadMore()),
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
        BigButton.quiet(context, '차 위치 설정 열기', onPressed: () => openLocation(context)),
      ]),
    );
  }
}
