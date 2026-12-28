import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../l10n/l10n.dart';
import 'api_client.dart';
import 'format.dart';
import 'models.dart' hide Page;
import 'models.dart' as m show Page;
import 'session.dart';

final clockProvider = Provider<DateTime Function()>((_) => () => DateTime.now().toUtc());

/// Everything here belongs to one account, so signing out or in rebuilds it.
ApiClient _api(Ref ref) {
  ref.watch(sessionProvider);
  return ref.watch(apiProvider);
}

final vehiclesProvider = FutureProvider<List<Vehicle>>((ref) async {
  final list = await _api(ref).get('/vehicles') as List;
  return [for (final v in list) Vehicle.fromJson(v as Json)];
}, retry: (_, _) => null);

class SelectedVehicle extends Notifier<String?> {
  @override
  String? build() {
    ref.watch(sessionProvider);
    return null;
  }

  void select(String id) => state = id;
}

final selectedVehicleProvider = NotifierProvider<SelectedVehicle, String?>(SelectedVehicle.new);

/// The car every tab shows. Screens below the tabs exist only when there is one.
final vehicleProvider = Provider<Vehicle?>((ref) {
  final all = ref.watch(vehiclesProvider).value ?? const [];
  final id = ref.watch(selectedVehicleProvider);
  return all.where((v) => v.id == id).firstOrNull ?? all.firstOrNull;
});

String _vehicleId(Ref ref) => ref.watch(vehicleProvider.select((v) => v?.id)) ?? (throw const ApiError('vehicle_not_found', status: 404));

final subscriptionProvider = FutureProvider<Subscription>(
    (ref) async => Subscription.fromJson(await _api(ref).get('/me/subscription') as Json), retry: (_, _) => null);

final planProvider = FutureProvider<String>((ref) async => (await ref.watch(subscriptionProvider.future)).plan, retry: (_, _) => null);

/// True while the app is on screen. The live stream closes in the background.
class Foreground extends Notifier<bool> with WidgetsBindingObserver {
  @override
  bool build() {
    WidgetsBinding.instance.addObserver(this);
    ref.onDispose(() => WidgetsBinding.instance.removeObserver(this));
    return true;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) =>
      this.state = state == AppLifecycleState.resumed || state == AppLifecycleState.inactive;
}

final foregroundProvider = NotifierProvider<Foreground, bool>(Foreground.new);

/// Live state. Reading it never wakes the car. The last value stays on screen while the stream reconnects.
final vehicleStateProvider = StreamProvider.autoDispose<VehicleState>((ref) async* {
  final api = _api(ref);
  final id = _vehicleId(ref);
  if (!ref.watch(foregroundProvider) || ref.watch(sessionProvider) != SessionStatus.signedIn) return;
  var alive = true;
  final gone = Completer<void>();
  ref.onDispose(() {
    alive = false;
    gone.complete();
  });
  try {
    yield VehicleState.fromJson(await api.get('/vehicles/$id/state') as Json);
  } on ApiError {
    // Nobody is left to show it to once the screen is gone.
    if (!alive) return;
    rethrow;
  }
  var wait = 2;
  while (alive) {
    try {
      await for (final json in api.events('/vehicles/$id/live', abort: gone.future)) {
        wait = 2;
        yield VehicleState.fromJson(json);
      }
    } on ApiError catch (error) {
      if (error.status == 401 || error.status == 404) rethrow;
    }
    if (!alive) return;
    await Future<void>.delayed(Duration(seconds: wait));
    wait = wait >= 30 ? 30 : wait * 2;
  }
}, retry: (_, _) => null);

/// The limit of the charging bay the car stands in. Null away from one, and from a server that does not know bays.
final chargingBayProvider = FutureProvider.autoDispose<ChargingBay?>((ref) async {
  final api = _api(ref), id = _vehicleId(ref);
  // It begins with a charge and ends with a drive.
  final state = ref.watch(vehicleStateProvider.select((s) => s.value?.state));
  if (state == null || !ref.watch(foregroundProvider)) return null;
  final Object? json;
  try {
    json = (await api.get('/vehicles/$id/charging-bay') as Json)['bay'];
  } on ApiError catch (error) {
    if (error.status == 404) return null;
    rethrow;
  }
  if (json == null) return null;
  // The car may tell only later that the charger is a fast one.
  if (ref.mounted) {
    final again = Timer(const Duration(minutes: 1), ref.invalidateSelf);
    ref.onDispose(again.cancel);
  }
  return ChargingBay.fromJson(json as Json);
}, retry: (_, _) => null);

/// Ticks so that '3분 전' and the sleep guess stay true without new data.
final minuteProvider = StreamProvider.autoDispose<int>((ref) => Stream.periodic(const Duration(seconds: 30), (i) => i));

class ShownMonth extends Notifier<Month> {
  @override
  Month build() => Month.of(ref.watch(clockProvider)());
  void show(Month month) => state = month;
}

final shownMonthProvider = NotifierProvider<ShownMonth, Month>(ShownMonth.new);

class ChargesView {
  const ChargesView(this.totals, this.items);
  final ChargeTotals totals;
  final List<Charge> items;
}

final chargesProvider = FutureProvider.autoDispose<ChargesView>((ref) async {
  final api = _api(ref), id = _vehicleId(ref), month = ref.watch(shownMonthProvider);
  final free = await ref.watch(planProvider.future) == 'FREE';
  final page = m.Page.fromJson(
      await api.get('/vehicles/$id/charges', query: {
        'limit': '100',
        'from': month.start.toIso8601String(),
        'to': month.next.start.subtract(const Duration(milliseconds: 1)).toIso8601String(),
      }) as Json,
      Charge.fromJson);
  // The server's own monthly total is part of Pro.
  if (free) return ChargesView(ChargeTotals.of(page.items), page.items);
  final summary = await api.get('/vehicles/$id/charges/monthly-summary', query: {'month': month.param}) as Json;
  return ChargesView(ChargeTotals.fromJson(summary), page.items);
}, retry: (_, _) => null);

final chargingProvidersProvider = FutureProvider<List<ChargingProvider>>((ref) async => [
      for (final p in await _api(ref).get('/kr-charging/providers') as List) ChargingProvider.fromJson(p as Json),
    ], retry: (_, _) => null);

final placesProvider = FutureProvider<List<Place>>((ref) async =>
    [for (final p in await _api(ref).get('/locations') as List) Place.fromJson(p as Json)], retry: (_, _) => null);

/// Newest first, one page more on each [loadMore].
class Drives extends AsyncNotifier<m.Page<Drive>> {
  bool _loading = false;

  @override
  Future<m.Page<Drive>> build() => _load(null);

  Future<m.Page<Drive>> _load(String? cursor) async {
    final id = _vehicleId(ref);
    return m.Page.fromJson(await _api(ref).get('/vehicles/$id/drives', query: {'limit': '30', 'cursor': cursor}) as Json, Drive.fromJson);
  }

  Future<void> loadMore() async {
    final current = state.value;
    if (_loading || current?.nextCursor == null) return;
    _loading = true;
    try {
      final id = ref.read(vehicleProvider)!.id;
      final next = m.Page.fromJson(
          await ref.read(apiProvider).get('/vehicles/$id/drives', query: {'limit': '30', 'cursor': current!.nextCursor}) as Json,
          Drive.fromJson);
      if (!ref.mounted || !identical(state.value, current)) return;
      state = AsyncData(m.Page([...current.items, ...next.items], next.nextCursor));
    } finally {
      _loading = false;
    }
  }
}

final drivesProvider = AsyncNotifierProvider.autoDispose<Drives, m.Page<Drive>>(Drives.new, retry: (_, _) => null);

/// The spots of a drive as the server sends them: `[lat, lng, time]`.
final driveTrackProvider = FutureProvider.autoDispose.family<List<dynamic>, String>((ref, driveId) async {
  final id = _vehicleId(ref);
  return (await _api(ref).get('/vehicles/$id/drives/$driveId/path') as Json)['points'] as List;
}, retry: (_, _) => null);

final drivePathProvider = FutureProvider.autoDispose.family<List<GeoPoint>, String>(
    (ref, driveId) async => GeoPoint.path({'points': await ref.watch(driveTrackProvider(driveId).future)}),
    retry: (_, _) => null);

final batteryHealthProvider = FutureProvider.autoDispose<BatteryHealth>((ref) async {
  final id = _vehicleId(ref);
  return BatteryHealth.fromJson(await _api(ref).get('/vehicles/$id/battery-health', query: {'days': '730'}) as Json);
}, retry: (_, _) => null);

final unreadCountProvider = FutureProvider<int>((ref) async =>
    ((await _api(ref).get('/alerts/unread-count') as Json)['count'] as num).toInt(), retry: (_, _) => null);

final alertsProvider = FutureProvider.autoDispose<m.Page<AlertItem>>((ref) async {
  // The server writes them in the language of the request.
  ref.watch(languageProvider);
  final id = _vehicleId(ref);
  return m.Page.fromJson(await _api(ref).get('/vehicles/$id/alerts', query: {'limit': '50'}) as Json, AlertItem.fromJson);
}, retry: (_, _) => null);

final automationsProvider = FutureProvider.autoDispose<List<AutomationRule>>((ref) async {
  final id = _vehicleId(ref);
  return [for (final r in await _api(ref).get('/vehicles/$id/automations') as List) AutomationRule.fromJson(r as Json)];
}, retry: (_, _) => null);

final tempKeysProvider = FutureProvider.autoDispose<List<TempKey>>((ref) async {
  final id = _vehicleId(ref);
  return [for (final k in await _api(ref).get('/vehicles/$id/temp-keys') as List) TempKey.fromJson(k as Json)];
}, retry: (_, _) => null);

final warrantyProvider = FutureProvider.autoDispose<Warranty>((ref) async {
  // The server names the car's signs in the language of the request.
  ref.watch(languageProvider);
  final id = _vehicleId(ref);
  return Warranty.fromJson(await _api(ref).get('/vehicles/$id/warranty') as Json);
}, retry: (_, _) => null);

final insuranceProvider = FutureProvider.autoDispose<Insurance>((ref) async {
  final id = _vehicleId(ref);
  return Insurance.fromJson(await _api(ref).get('/vehicles/$id/insurance') as Json);
}, retry: (_, _) => null);

final notificationPreferencesProvider = FutureProvider.autoDispose<NotificationPreferences>(
    (ref) async => NotificationPreferences.fromJson(await _api(ref).get('/notification-preferences') as Json), retry: (_, _) => null);

class LocationConsentState extends AsyncNotifier<LocationConsent> {
  @override
  Future<LocationConsent> build() async => LocationConsent.fromJson(await _api(ref).get('/me/location-consent') as Json);

  /// The answer to a change, so the screen does not ask again.
  void show(LocationConsent consent) => state = AsyncData(consent);
}

final locationConsentProvider =
    AsyncNotifierProvider<LocationConsentState, LocationConsent>(LocationConsentState.new, retry: (_, _) => null);

class LocationUses extends AsyncNotifier<m.Page<LocationUse>> {
  bool _loading = false;

  @override
  Future<m.Page<LocationUse>> build() => _load(null);

  Future<m.Page<LocationUse>> _load(String? before) async => m.Page.fromJson(
      await _api(ref).get('/me/location-records', query: {'before': before}) as Json, LocationUse.fromJson);

  Future<void> loadMore() async {
    final current = state.value;
    if (_loading || current?.nextCursor == null) return;
    _loading = true;
    try {
      final next = m.Page.fromJson(
          await ref.read(apiProvider).get('/me/location-records', query: {'before': current!.nextCursor}) as Json, LocationUse.fromJson);
      if (ref.mounted && identical(state.value, current)) {
        state = AsyncData(m.Page([...current.items, ...next.items], next.nextCursor));
      }
    } on ApiError {
      // The button stays, so the next tap tries again.
    } finally {
      _loading = false;
    }
  }
}

final locationUsesProvider =
    AsyncNotifierProvider.autoDispose<LocationUses, m.Page<LocationUse>>(LocationUses.new, retry: (_, _) => null);
