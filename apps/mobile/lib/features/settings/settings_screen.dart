import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../l10n/l10n.dart';
import '../car/bay_limit.dart';
import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../demo/demo.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../auth/social_sign_in.dart';
import '../diary/diary.dart';
import '../location/location_screen.dart';
import 'language_sheet.dart';
import '../onboarding/connect_tesla_screen.dart';
import '../pro/pro_screen.dart';
import '../push/push.dart';
import '../push/push_row.dart';

String _planName(Subscription s, DateTime now) => switch (s) {
      Subscription(trial: true) => tr.trialLeft(n: s.trialDaysLeft(now)),
      Subscription(plan: 'FOUNDERS') => tr.planFounders,
      Subscription(free: false) => 'Pro',
      Subscription(cutOff: true) => tr.planNotPro,
      _ => tr.planBeforeTrial,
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
        leading: IconButton(tooltip: tr.back, icon: const VfIconView(VfIcon.back), onPressed: () => Navigator.pop(context)),
        title: Text(tr.settings),
      ),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.fromLTRB(24, 8, 24, 32), children: [
          if (ref.watch(demoProvider) case final demo?) DemoControls(demo),
          Text(tr.tabAlerts, style: Type.section),
          const SizedBox(height: 8),
          const PushRow(),
          const _NotificationSettings(),
          const SizedBox(height: 28),
          const _ModelYVariant(),
          Text(tr.carLocation, style: Type.section),
          const SizedBox(height: 8),
          const _LocationRow(),
          const SizedBox(height: 28),
          Text(tr.places, style: Type.section),
          const SizedBox(height: 8),
          const _Places(),
          const SizedBox(height: 28),
          Text(tr.account, style: Type.section),
          const SizedBox(height: 8),
          if (subscription != null) InfoRow(divider: false, title: tr.planRow, value: _planName(subscription, ref.watch(clockProvider)()), trailing: const VfIconView(VfIcon.next, size: 20), onTap: () => openPro(context)),
          InfoRow(
            title: tr.reconnectTesla,
            detail: tr.reconnectTeslaWhen,
            onTap: () => attempt(() async {
              await openTeslaSignIn(ref);
              ref.invalidate(vehiclesProvider);
            }),
          ),
          const LanguageRow(),
          InfoRow(title: tr.terms, onTap: () => launchUrl(Uri.parse(AppConfig.termsUrl))),
          InfoRow(title: tr.privacy, onTap: () => launchUrl(Uri.parse(AppConfig.privacyUrl))),
          InfoRow(title: tr.signOut, onTap: () async {
            await ref.read(pushProvider.notifier).leave();
            await ref.read(sessionProvider.notifier).signOut();
          }),
          InfoRow(
            title: tr.deleteAccount,
            detail: tr.deleteAccountWhat,
            onTap: () async {
              final sure = await confirm(context, title: tr.deleteAccountAsk, body: [tr.deleteAccountBody, if (ref.read(diaryProvider).value?.drives.isNotEmpty ?? false) tr.diaryErased, if (subscription?.paid ?? false) tr.deleteAccountStore].join(' '), action: tr.deleteAll);
              if (!sure || !context.mounted) return;
              // This screen is gone once the account is.
              final erase = diaryEraser(ref);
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
                await erase();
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

  static Map<String, String> get _types => {
    'PHANTOM_DRAIN': tr.notifyDrain,
    'UNPLUGGED_REMINDER': tr.notifyUnplugged,
    'CHARGING_BAY_LIMIT': tr.notifyBay,
    'WARRANTY_GUARD': tr.notifyWarranty,
    'INSURANCE_GUARD': tr.notifyInsurance,
    'SERVICE_MODE_MOVE': tr.notifyService,
    'VEHICLE_ALERT_CODE': tr.notifyCodes,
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
          title: tr.quietNights,
          detail: quiet == null ? tr.quietDefault : tr.fromTo(from: quiet.start, to: quiet.end),
          trailing: Semantics(
            label: tr.quietNights,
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
        Text(tr.carModel, style: Type.section),
        const SizedBox(height: 8),
        for (final (i, car) in cars.indexed)
          InfoRow(
            divider: i > 0,
            title: tr.sixSeats,
            detail: cars.length > 1 ? car.name : tr.sixSeatsWhy,
            trailing: Semantics(label: tr.sixSeats, child: Switch(value: car.modelCode == 'Y L', onChanged: (v) => save(car, v))),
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
            title: switch (consent.status) { 'AGREED' => tr.locationOn, 'PAUSED' => tr.locationPaused, _ => tr.locationOff },
            detail: consent.off ? tr.locationOffDetail : tr.locationOnDetail,
            trailing: const VfIconView(VfIcon.next, size: 20),
            onTap: () => openLocation(context),
          ));
}

String _placeDetail(Place place) {
  final price = place.customPriceKrw;
  final detail = price == null ? tr.placeByCharger : tr.pricePerKwh(price: won(price));
  return place.bayLimitApplies ? detail : tr.placeNoFines(detail: detail);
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
              detail: _placeDetail(place),
              onTap: () => showGarageSheet<void>(context, (_) => _PlaceSheet(place.id)),
              trailing: IconButton(
                tooltip: tr.deletePlace(name: place.name),
                icon: Text(tr.delete, style: Type.small.copyWith(color: context.garage.danger)),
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
          if (list.isEmpty) Prose(tr.placesEmpty, style: Type.body.copyWith(color: context.garage.sub)),
          const SizedBox(height: 12),
          BigButton.quiet(context, tr.addPlace, onPressed: () => showGarageSheet<void>(context, (_) => const _NewPlaceSheet())),
        ]));
  }
}

class _PlaceSheet extends ConsumerWidget {
  const _PlaceSheet(this.id);
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final place = (ref.watch(placesProvider).value ?? const <Place>[]).where((p) => p.id == id).firstOrNull;
    return SheetBody(title: place?.name ?? tr.place, children: [if (place != null) BayLimitSwitch(place)]);
  }
}

class _NewPlaceSheet extends ConsumerStatefulWidget {
  const _NewPlaceSheet();
  @override
  ConsumerState<_NewPlaceSheet> createState() => _NewPlaceSheetState();
}

class _NewPlaceSheetState extends ConsumerState<_NewPlaceSheet> with SheetWork {
  static Map<String, String> get _types => {'HOME': tr.home, 'WORK': tr.work, 'CUSTOM': tr.otherPlace};
  final _name = TextEditingController(text: tr.home);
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
    if (_name.text.trim().isEmpty) return setState(() => problem = tr.needPlaceName);
    if (_price.text.trim().isNotEmpty && (price == null || price < 1 || price > 2000)) {
      return setState(() => problem = tr.needPrice);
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
      return SheetBody(title: tr.carLocationOff, children: [LocationOffNote(tr.carLocationOffWhy)]);
    }
    if (point == null) {
      return SheetBody(title: tr.carLocationUnknown, children: [
        Prose(tr.carLocationUnknownWhy, style: Type.body.copyWith(color: context.garage.sub)),
        const SizedBox(height: 20),
        BigButton(tr.close, onPressed: () => Navigator.pop(context)),
      ]);
    }
    return SheetBody(title: tr.whereIsThis, children: [
      SegmentedButton<String>(
        segments: [for (final e in _types.entries) ButtonSegment(value: e.key, label: FittedBox(fit: BoxFit.scaleDown, child: Text(e.value)))],
        selected: {_type},
        showSelectedIcon: false,
        onSelectionChanged: (s) => setState(() {
          if (_types.containsValue(_name.text)) _name.text = s.first == 'CUSTOM' ? '' : _types[s.first]!;
          _type = s.first;
        }),
      ),
      const SizedBox(height: 14),
      TextField(controller: _name, maxLength: 40, style: Type.body, decoration: InputDecoration(hintText: tr.placeName, counterText: '')),
      const SizedBox(height: 10),
      TextField(controller: _price, style: Type.body, keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: InputDecoration(hintText: tr.priceHint, suffixText: tr.wonSign)),
      const SizedBox(height: 16),
      SheetProblem(problem),
      BigButton(tr.add, busy: busy, onPressed: () => _save(point)),
    ]);
  }
}
