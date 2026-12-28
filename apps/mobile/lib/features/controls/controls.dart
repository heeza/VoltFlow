import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_client.dart';
import '../../core/providers.dart';
import '../../core/session.dart';

/// How the car is set, as the server read it from the car. A getter is null when the car did not say, or does not have the thing.
class Controls {
  const Controls(this.raw);
  final Json raw;

  T? _at<T>(String group, String key) => switch ((raw[group] as Json?)?[key]) { final T value => value, _ => null };
  double? _number(String group, String key) => _at<num>(group, key)?.toDouble();
  Map<int, T> _seats<T>(String key) => {for (final e in (_at<Json>('climate', key) ?? const {}).entries) int.parse(e.key): e.value as T};

  /// The same car after [changes], keyed 'group.name'.
  Controls after(Map<String, Object?> changes) {
    final all = {for (final e in raw.entries) e.key: e.value is Map ? {...e.value as Json} : e.value};
    for (final MapEntry(:key, :value) in changes.entries) {
      final [group, ...rest] = key.split('.');
      if (rest.isEmpty) {
        all[group] = value;
      } else if (rest case [final name]) {
        (all[group] as Json?)?[name] = value;
      } else if (rest case [final name, final seat]) {
        final part = all[group] as Json?;
        part?[name] = {...?part[name] as Json?, seat: value};
      }
    }
    return Controls(all);
  }

  bool get cybertruck => _at<String>('car', 'type') == 'cybertruck';
  bool get sunroof => _at<bool>('car', 'sunroof') ?? false;
  bool get homelink => ((_at<Json>('car', 'homelink')?['count'] as num?) ?? 0) > 0;
  bool get homelinkNearby => _at<Json>('car', 'homelink')?['nearby'] == true;

  bool? get frunkOpen => _at('doors', 'frunkOpen');
  bool? get trunkOpen => _at('doors', 'trunkOpen');
  bool? get windowsOpen => _at('doors', 'windowsOpen');
  bool? get chargePortOpen => _at('doors', 'chargePortOpen');

  bool? get climateOn => _at('climate', 'on');
  double? get driverTemp => _number('climate', 'driverTemp');
  double? get passengerTemp => _number('climate', 'passengerTemp');
  bool? get defrost => _at('climate', 'defrost');
  int? get keeper => switch (_at<String>('climate', 'keeper')) { 'off' => 0, 'on' => 1, 'dog' => 2, 'camp' => 3, _ => null };
  bool? get bioweapon => _at('climate', 'bioweapon');

  /// 'off', 'on' or 'fan'.
  String? get overheat => _at('climate', 'overheat');
  bool get overheatFan => _at<bool>('climate', 'overheatFan') ?? true;
  int? get overheatTemp => _at<num>('climate', 'overheatTemp')?.toInt();
  bool? get wheel => _at('climate', 'wheel');
  Map<int, num> get heaters => _seats('heaters');

  /// By seat number from 0, like the heaters. The car counts these from 1.
  Map<int, num> get coolers => {for (final e in _seats<num>('coolers').entries) e.key - 1: e.value};
  Map<int, bool> get auto => {for (final e in _seats<bool>('auto').entries) e.key - 1: e.value};

  String? get chargeState => _at('charge', 'state');
  int? get limit => _at<num>('charge', 'limit')?.toInt();
  int? get amps => _at<num>('charge', 'amps')?.toInt();
  int? get ampsMax => _at<num>('charge', 'ampsMax')?.toInt();
  List<Plan> get chargePlans => [for (final p in _at<List<dynamic>>('charge', 'schedules') ?? const []) Plan(p as Json)];
  List<Plan> get climatePlans => [for (final p in _at<List<dynamic>>('charge', 'preconditions') ?? const []) Plan(p as Json)];

  /// The car does not report these; they are known only once this app has set them.
  bool? get lowPower => _at('charge', 'lowPower');
  bool? get accessoryPower => _at('charge', 'accessoryPower');
  bool? get pinToDrive => _at('security', 'pinToDrive');
  bool? parentalLimit(String setting) => _at<Json>('security', 'parentalLimits')?[setting] as bool?;

  bool? get sentry => _at('security', 'sentry');
  bool? get valet => _at('security', 'valet');
  bool get valetNeedsPin => _at<bool>('security', 'valetNeedsPin') ?? true;
  Json? get speedLimit => _at('security', 'speedLimit');
  Json? get parental => _at('security', 'parental');

  Json? get software => raw['software'] as Json?;
  Json? get media => raw['media'] as Json?;
  String? get name => raw['name'] as String?;
}

/// A saved schedule for charging or for the climate. Times are minutes after midnight.
class Plan {
  const Plan(this.raw);
  final Json raw;
  int get id => (raw['id'] as num).toInt();
  int get days => (raw['days'] as num).toInt();
  bool get once => raw['oneTime'] == true;
  bool get enabled => raw['enabled'] == true;
  int? get start => ((raw['start'] ?? raw['time']) as num?)?.toInt();
  int? get end => (raw['end'] as num?)?.toInt();
}

class ControlsView {
  const ControlsView({this.controls, this.reason, required this.at});
  final Controls? controls;

  /// Why the car could not be read.
  final String? reason;
  final DateTime at;
}

final controlsProvider = AsyncNotifierProvider.autoDispose<ControlsReader, ControlsView>(ControlsReader.new, retry: (_, _) => null);

/// Reads the car once when the controls open. Every read is billed, so afterwards the app keeps count of what it changed itself.
class ControlsReader extends AsyncNotifier<ControlsView> {
  @override
  Future<ControlsView> build() async {
    final id = ref.watch(vehicleProvider.select((v) => v?.id));
    final now = ref.read(clockProvider)();
    if (id == null) return ControlsView(reason: 'vehicle_ref_not_stored', at: now);
    // A sleeping car would not answer, and asking costs as much.
    if (!_justAnswered && (ref.read(vehicleStateProvider).value?.asleepAt(now) ?? false)) return ControlsView(reason: 'vehicle_asleep', at: now);
    _justAnswered = false;
    final answer = await ref.read(apiProvider).get('/vehicles/$id/controls') as Json;
    return ControlsView(
      controls: answer['read'] == true ? Controls(answer['controls'] as Json) : null,
      reason: answer['reason'] as String?,
      at: now,
    );
  }

  bool _justAnswered = false;

  /// The car did what it was told.
  void applied(String command, Json params) {
    final now = state.value;
    if (now?.controls case final controls?) {
      state = AsyncData(ControlsView(controls: controls.after(changesOf(command, params, controls)), at: now!.at));
      if (_needsReading.contains(command)) ref.invalidateSelf();
    } else if (now?.reason == 'vehicle_asleep') {
      // It is awake now.
      _justAnswered = true;
      ref.invalidateSelf();
    }
  }

  /// The car gives a new schedule its own number, which is needed to delete it.
  static const _needsReading = {'charge_schedule_add', 'precondition_schedule_add'};
}

/// What a command that worked has changed.
Map<String, Object?> changesOf(String command, Json p, Controls before) => switch (command) {
      'lock' || 'unlock' => {'doors.locked': command == 'lock'},
      'frunk' => {'doors.frunkOpen': true},
      'trunk' => {'doors.trunkOpen': before.trunkOpen == null ? null : !before.trunkOpen!},
      'windows_vent' || 'windows_close' => {'doors.windowsOpen': command == 'windows_vent'},
      'charge_port_open' || 'charge_port_close' => {'doors.chargePortOpen': command == 'charge_port_open'},
      'climate_on' => {'climate.on': true},
      'climate_off' => {'climate.on': false, 'climate.defrost': false, 'climate.keeper': 'off'},
      'set_temps' => {'climate.driverTemp': p['driver_temp'], 'climate.passengerTemp': p['passenger_temp']},
      'defrost_on' => {'climate.defrost': true, 'climate.on': true},
      'defrost_off' => {'climate.defrost': false},
      'climate_keeper' => {
          'climate.keeper': const ['off', 'on', 'dog', 'camp'][p['climate_keeper_mode'] as int],
          if (p['climate_keeper_mode'] != 0) 'climate.on': true,
        },
      'bioweapon' => {'climate.bioweapon': p['on']},
      'overheat_protection' => {'climate.overheat': p['on'] != true ? 'off' : (p['fan_only'] == true ? 'fan' : 'on')},
      'overheat_temp' => {'climate.overheatTemp': p['cop_temp']},
      'seat_heater' => {
          'climate.heaters.${p['seat_position']}': p['level'],
          if (p['seat_position'] as int < 2) 'climate.auto.${(p['seat_position'] as int) + 1}': false,
        },
      'seat_cooler' => {
          'climate.coolers.${p['seat_position']}': (p['seat_cooler_level'] as int) - 1,
          'climate.auto.${p['seat_position']}': false,
        },
      'seat_auto' => {'climate.auto.${p['auto_seat_position']}': p['auto_climate_on']},
      'steering_wheel_heater' => {'climate.wheel': p['on']},
      'charge_limit' => {'charge.limit': p['percent']},
      'charge_amps' => {'charge.amps': p['charging_amps']},
      'low_power' => {'charge.lowPower': p['enable']},
      'accessory_power' => {'charge.accessoryPower': p['enable']},
      'sentry_on' || 'sentry_off' => {'security.sentry': command == 'sentry_on'},
      'pin_to_drive_on' || 'pin_to_drive_off' => {'security.pinToDrive': command == 'pin_to_drive_on'},
      'parental_setting' => {'security.parentalLimits.${p['setting']}': p['enable']},
      'charge_start' => {'charge.state': 'Charging'},
      'charge_stop' => {'charge.state': 'Stopped'},
      'charge_schedule_remove' => {'charge.schedules': [for (final s in before.chargePlans) if (s.id != p['schedule_id']) s.raw]},
      'precondition_schedule_remove' => {'charge.preconditions': [for (final s in before.climatePlans) if (s.id != p['schedule_id']) s.raw]},
      'valet_on' || 'valet_off' => {'security.valet': command == 'valet_on', 'security.valetNeedsPin': false},
      'valet_pin_reset' => {'security.valetNeedsPin': true},
      'speed_limit_set' => {'security.speedLimit': {...?before.speedLimit, 'mph': p['limit_mph']}},
      'speed_limit_on' => {'security.speedLimit': {...?before.speedLimit, 'active': true, 'pinSet': true}},
      'speed_limit_off' => {'security.speedLimit': {...?before.speedLimit, 'active': false}},
      'speed_limit_pin_clear' => {'security.speedLimit': {...?before.speedLimit, 'pinSet': false}},
      'parental_on' => {'security.parental': {'active': true, 'pinSet': true}},
      'parental_off' => {'security.parental': {'active': false, 'pinSet': true}},
      'parental_pin_clear' => {'security.parental': {'active': false, 'pinSet': false}},
      'vehicle_name' => {'name': p['vehicle_name']},
      'media_toggle' when before.media != null => {'media': {...before.media!, 'playing': before.media!['playing'] != true}},
      // The new title is not known yet.
      'media_next' || 'media_previous' || 'media_next_favorite' || 'media_previous_favorite' when before.media != null =>
        {'media': {'playing': true, 'title': null, 'artist': null}},
      'software_install' when before.software != null => {'software': {...before.software!, 'status': p['offset_sec'] == 0 ? 'installing' : 'scheduled'}},
      'software_cancel' when before.software != null => {'software': {...before.software!, 'status': 'available'}},
      _ => const {},
    };

/// Tesla takes speeds in miles; the app shows kilometres.
double mphOf(num kmh) => kmh / 1.609344;
int kmhOf(num mph) => (mph * 1.609344).round();
