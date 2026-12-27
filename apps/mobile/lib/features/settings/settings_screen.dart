import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../car/bay_limit.dart';
import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../demo/demo.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../auth/social_sign_in.dart';
import '../location/location_screen.dart';
import '../onboarding/connect_tesla_screen.dart';
import '../pro/pro_screen.dart';
import '../push/push.dart';
import '../push/push_row.dart';

String _planName(Subscription s, DateTime now) => switch (s) {
      Subscription(trial: true) => '체험 ${s.trialDaysLeft(now)}일 남음',
      Subscription(plan: 'FOUNDERS') => '파운더스',
      Subscription(free: false) => 'Pro',
      Subscription(cutOff: true) => 'Pro 아님',
      _ => '체험 전',
    };

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final subscription = ref.watch(subscriptionProvider).value;
    Future<void> attempt(Future<void> Function() job) async {
      try {
        await job();
      } on Exception catch (error) {
        if (context.mounted) showMessage(context, messageFor(error));
      }
    }

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: '뒤로', icon: const VfIconView(VfIcon.back), onPressed: () => Navigator.pop(context)),
        title: const Text('설정'),
      ),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.fromLTRB(24, 8, 24, 32), children: [
          if (ref.watch(demoProvider) case final demo?) DemoControls(demo),
          const Text('알림', style: Type.section),
          const SizedBox(height: 8),
          const PushRow(),
          const _NotificationSettings(),
          const SizedBox(height: 28),
          const _ModelYVariant(),
          const Text('차 위치', style: Type.section),
          const SizedBox(height: 8),
          const _LocationRow(),
          const SizedBox(height: 28),
          const Text('장소', style: Type.section),
          const SizedBox(height: 8),
          const _Places(),
          const SizedBox(height: 28),
          const Text('계정', style: Type.section),
          const SizedBox(height: 8),
          if (subscription != null) InfoRow(divider: false, title: '요금제', value: _planName(subscription, ref.watch(clockProvider)()), trailing: const VfIconView(VfIcon.next, size: 20), onTap: () => openPro(context)),
          InfoRow(
            title: '테슬라 계정 다시 연결하기',
            detail: '차 조작이 안 되거나 새 차가 생겼을 때',
            onTap: () => attempt(() async {
              await openTeslaSignIn(ref);
              ref.invalidate(vehiclesProvider);
            }),
          ),
          InfoRow(title: '이용약관', onTap: () => launchUrl(Uri.parse(AppConfig.termsUrl))),
          InfoRow(title: '개인정보 처리방침', onTap: () => launchUrl(Uri.parse(AppConfig.privacyUrl))),
          InfoRow(title: '로그아웃', onTap: () async {
            await ref.read(pushProvider.notifier).leave();
            await ref.read(sessionProvider.notifier).signOut();
          }),
          InfoRow(
            title: '계정 지우기',
            detail: '충전과 주행 기록까지 모두 지워지고 되돌릴 수 없습니다',
            onTap: () async {
              final sure = await confirm(context, title: '계정을 지울까요?', body: '충전, 주행, 배터리 기록과 자동화가 모두 지워집니다. 되돌릴 수 없습니다.${subscription == null || !subscription.paid ? '' : ' 스토어 구독은 함께 해지되지 않으니 스토어에서 따로 해지해 주세요.'}', action: '모두 지우기');
              if (!sure) return;
              await attempt(() async {
                final me = await ref.read(apiProvider).get('/me') as Json;
                String? code;
                if (me['provider'] == 'apple') {
                  try {
                    code = await ref.read(socialSignInProvider).appleCode();
                  } on AppleCancelled {
                    return;
                  }
                }
                await ref.read(sessionProvider.notifier).deleteAccount(appleCode: code);
              });
            },
          ),
        ]),
      ),
    );
  }
}

class _NotificationSettings extends ConsumerWidget {
  const _NotificationSettings();

  static const _types = {
    'PHANTOM_DRAIN': '주차 중 배터리가 빨리 줄 때',
    'UNPLUGGED_REMINDER': '집에서 충전기가 빠져 있을 때',
    'CHARGING_BAY_LIMIT': '충전 구역 과태료가 가까울 때',
    'SERVICE_MODE_MOVE': '정비 중에 차가 움직일 때',
    'VEHICLE_ALERT_CODE': '차에 고장 코드가 뜰 때',
  };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final prefs = ref.watch(notificationPreferencesProvider);
    final free = ref.watch(planProvider).value == 'FREE';
    Future<void> save(NotificationPreferences next) async {
      try {
        await ref.read(apiProvider).put('/notification-preferences', next.toJson());
      } on ApiError catch (error) {
        if (context.mounted) showMessage(context, messageFor(error));
      }
      ref.invalidate(notificationPreferencesProvider);
    }

    return Loaded(prefs, onRetry: () => ref.invalidate(notificationPreferencesProvider), builder: (p) {
      // The free plan pushes one of the two safety alerts: phantom drain unless it is switched off.
      bool on(String type) => type == 'UNPLUGGED_REMINDER' && free ? !p.wants('PHANTOM_DRAIN') && p.wants(type) : p.wants(type);
      Map<String, bool> set(String type, bool value) => {
            ...p.types,
            type: value,
            if (free && value && type == 'PHANTOM_DRAIN') 'UNPLUGGED_REMINDER': false,
            if (free && value && type == 'UNPLUGGED_REMINDER') 'PHANTOM_DRAIN': false,
          };
      final quiet = p.quietHours;
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final e in _types.entries)
          InfoRow(
            divider: e.key != _types.keys.first,
            title: e.value,
            trailing: Semantics(label: e.value, child: Switch(value: on(e.key), onChanged: (v) => save(NotificationPreferences(set(e.key, v), quiet)))),
          ),
        InfoRow(
          title: '밤에는 울리지 않기',
          detail: quiet == null ? '밤 11시부터 아침 7시까지' : '${quiet.start}부터 ${quiet.end}까지',
          trailing: Semantics(
            label: '밤에는 울리지 않기',
            child: Switch(value: quiet != null, onChanged: (v) => save(NotificationPreferences(p.types, v ? (start: '23:00', end: '07:00') : null))),
          ),
        ),
        if (free) Prose(planMessage('safetyAlertTypes'), style: Type.small.copyWith(color: context.garage.sub)),
        if (free) const ProLink(),
      ]);
    });
  }
}

/// Korean Model Y and Y L share the same kind of VIN, so only the owner can tell. The battery size depends on it.
class _ModelYVariant extends ConsumerWidget {
  const _ModelYVariant();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cars = [for (final v in ref.watch(vehiclesProvider).value ?? const <Vehicle>[]) if (v.modelCode == 'Y' || v.modelCode == 'Y L') v];
    if (cars.isEmpty) return const SizedBox.shrink();
    Future<void> save(Vehicle car, bool long) async {
      try {
        await ref.read(apiProvider).put('/vehicles/${car.id}/model', {'modelCode': long ? 'Y L' : 'Y'});
      } on ApiError catch (error) {
        if (context.mounted) showMessage(context, messageFor(error));
      }
      ref.invalidate(vehiclesProvider);
    }

    return Padding(
      padding: const EdgeInsets.only(bottom: 28),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('차 모델', style: Type.section),
        const SizedBox(height: 8),
        for (final (i, car) in cars.indexed)
          InfoRow(
            divider: i > 0,
            title: '6인승 모델 Y L',
            detail: cars.length > 1 ? car.name : '배터리 크기가 달라 건강도 계산에 쓰입니다',
            trailing: Semantics(label: '6인승 모델 Y L', child: Switch(value: car.modelCode == 'Y L', onChanged: (v) => save(car, v))),
          ),
      ]),
    );
  }
}

class _LocationRow extends ConsumerWidget {
  const _LocationRow();

  @override
  Widget build(BuildContext context, WidgetRef ref) => Loaded(ref.watch(locationConsentProvider),
      onRetry: () => ref.invalidate(locationConsentProvider),
      builder: (consent) => InfoRow(
            divider: false,
            title: switch (consent.status) { 'AGREED' => '기록하는 중', 'PAUSED' => '잠시 멈춤', _ => '기록하지 않음' },
            detail: consent.off ? '켜면 충전 요금과 달린 길을 정확히 남깁니다' : '동의 바꾸기, 위치를 쓴 기록 보기',
            trailing: const VfIconView(VfIcon.next, size: 20),
            onTap: () => openLocation(context),
          ));
}

class _Places extends ConsumerWidget {
  const _Places();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final places = ref.watch(placesProvider);
    return Loaded(places, onRetry: () => ref.invalidate(placesProvider), builder: (list) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final (i, place) in list.indexed)
            InfoRow(
              divider: i > 0,
              title: place.name,
              detail: '${place.customPriceKrw == null ? '충전소 요금대로 계산' : '1 kWh에 ${place.customPriceKrw!.round()}원'}${place.bayLimitApplies ? '' : ', 과태료 알림 끔'}',
              onTap: () => showGarageSheet<void>(context, (_) => _PlaceSheet(place.id)),
              trailing: IconButton(
                tooltip: '${place.name} 지우기',
                icon: Text('지우기', style: Type.small.copyWith(color: context.garage.danger)),
                onPressed: () async {
                  try {
                    await ref.read(apiProvider).delete('/locations/${place.id}');
                    ref.invalidate(placesProvider);
                  } on ApiError catch (error) {
                    if (context.mounted) showMessage(context, messageFor(error));
                  }
                },
              ),
            ),
          if (list.isEmpty) Prose('집과 회사를 등록하면 충전 요금과 출퇴근을 알아봅니다.', style: Type.body.copyWith(color: context.garage.sub)),
          const SizedBox(height: 12),
          BigButton.quiet(context, '지금 차가 있는 곳 등록하기', onPressed: () => showGarageSheet<void>(context, (_) => const _NewPlaceSheet())),
        ]));
  }
}

class _PlaceSheet extends ConsumerWidget {
  const _PlaceSheet(this.id);
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final place = (ref.watch(placesProvider).value ?? const <Place>[]).where((p) => p.id == id).firstOrNull;
    return SheetBody(title: place?.name ?? '장소', children: [if (place != null) BayLimitSwitch(place)]);
  }
}

class _NewPlaceSheet extends ConsumerStatefulWidget {
  const _NewPlaceSheet();
  @override
  ConsumerState<_NewPlaceSheet> createState() => _NewPlaceSheetState();
}

class _NewPlaceSheetState extends ConsumerState<_NewPlaceSheet> with SheetWork {
  static const _types = {'HOME': '집', 'WORK': '회사', 'CUSTOM': '다른 곳'};
  final _name = TextEditingController(text: '집');
  final _price = TextEditingController();
  String _type = 'HOME';

  @override
  void dispose() {
    _name.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _save(GeoPoint point) async {
    final price = _price.text.trim().isEmpty ? null : double.tryParse(_price.text.trim());
    if (_name.text.trim().isEmpty) return setState(() => problem = '장소 이름을 넣어 주세요.');
    if (_price.text.trim().isNotEmpty && (price == null || price < 1 || price > 2000)) {
      return setState(() => problem = '1 kWh 요금을 1원에서 2,000원 사이로 넣어 주세요.');
    }
    await work(() async {
      await ref.read(apiProvider).post('/locations', body: {
        'name': _name.text.trim(), 'locationType': _type, 'lat': point.lat, 'lng': point.lng, 'customPriceKrw': ?price,
      });
      ref.invalidate(placesProvider);
      if (mounted) Navigator.pop(context);
    });
  }

  @override
  Widget build(BuildContext context) {
    final point = ref.watch(vehicleStateProvider).value?.location;
    final consent = ref.watch(locationConsentProvider).value;
    if (point == null && consent != null && !consent.agreed) {
      return const SheetBody(title: '차의 위치가 꺼져 있습니다', children: [LocationOffNote('차가 지금 있는 곳을 등록하려면 차 위치를 기록해야 합니다.')]);
    }
    if (point == null) {
      return SheetBody(title: '차의 위치를 모릅니다', children: [
        Prose('차가 위치를 보내면 등록할 수 있습니다. 차를 한 번 운전한 뒤 다시 열어 주세요.', style: Type.body.copyWith(color: context.garage.sub)),
        const SizedBox(height: 20),
        BigButton('닫기', onPressed: () => Navigator.pop(context)),
      ]);
    }
    return SheetBody(title: '여기는 어디인가요?', children: [
      SegmentedButton<String>(
        segments: [for (final e in _types.entries) ButtonSegment(value: e.key, label: Text(e.value))],
        selected: {_type},
        showSelectedIcon: false,
        onSelectionChanged: (s) => setState(() {
          if (_types.containsValue(_name.text)) _name.text = s.first == 'CUSTOM' ? '' : _types[s.first]!;
          _type = s.first;
        }),
      ),
      const SizedBox(height: 14),
      TextField(controller: _name, maxLength: 40, style: Type.body, decoration: const InputDecoration(hintText: '장소 이름', counterText: '')),
      const SizedBox(height: 10),
      TextField(controller: _price, style: Type.body, keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(hintText: '1 kWh 요금 (모르면 비워 두세요)', suffixText: '원')),
      const SizedBox(height: 16),
      SheetProblem(problem),
      BigButton('등록하기', busy: busy, onPressed: () => _save(point)),
    ]);
  }
}
