import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;

import '../l10n/l10n.dart';
import '../core/api_client.dart';
import '../core/format.dart';
import '../features/controls/controls.dart';

/// Before the first connection, in the 14 days, after them, or paid.
enum DemoPlan { unused, trial, over, pro }

enum DemoCar { parked, charging, driving, asleep }

/// Stands in for the VoltFlow server in the trial build: one made-up car, kept in memory only.
/// Its answers have the shape of the real ones, so every screen runs its normal code.
class DemoServer extends http.BaseClient {
  DemoServer({DateTime Function()? clock}) : _clock = clock ?? (() => DateTime.now().toUtc()) {
    _reset();
  }

  final DateTime Function() _clock;

  // The account. A fresh start of a signed-in app finds the car already connected.
  bool _connected = true;
  bool _approved = true;
  DemoPlan _plan = DemoPlan.trial;
  String _consent = 'AGREED';
  late DateTime _consentAt;

  /// Withdrawing the consent erases where the car has been.
  bool _routesErased = false;

  // The car.
  DemoCar _car = DemoCar.parked;
  late DateTime _seenAt;
  int _level = 72;
  bool _locked = true;
  bool _sentry = true;
  int _commands = 0;
  double _inside = 21;
  late Json _controls;

  late List<Json> _charges, _drives, _places, _alerts, _rules, _keys, _faults;
  late String? _delivered;
  Json? _policy;
  Json _preferences = {'types': <String, dynamic>{}, 'quietHours': null};
  int _nextId = 100;

  final _live = <StreamController<List<int>>>{};

  DemoCar get car => _car;
  DemoPlan get plan => _plan;

  /// Whatever Tesla would bill for works.
  bool get _pro => _plan == DemoPlan.trial || _plan == DemoPlan.pro;

  /// Plugged in since the evening, at a slow charger.
  DateTime? _pluggedAt;

  void showCar(DemoCar car, {Duration since = const Duration(hours: 1, minutes: 20)}) {
    if (car == DemoCar.charging) _pluggedAt ??= _clock().subtract(since);
    if (car == DemoCar.driving) _pluggedAt = null;
    _car = car;
    _changed();
  }

  void showPlan(DemoPlan plan) => _plan = plan;

  /// Tesla's sign-in page has been "finished".
  void connect() => _connected = true;

  static const _home = (lat: 37.3000, lng: 127.0600), _work = (lat: 37.4020, lng: 127.1080);

  void _reset() {
    final now = _clock();
    _car = DemoCar.parked;
    _pluggedAt = null;
    _seenAt = now;
    _level = 72;
    _locked = _sentry = true;
    _inside = 21;
    _controls = _madeUpControls();
    _plan = DemoPlan.trial;
    _commands = 0;
    _routesErased = false;
    _consentAt = now.subtract(const Duration(days: 40));
    _preferences = {'types': <String, dynamic>{}, 'quietHours': null};
    _keys = [];
    _places = [
      {'id': 'home', 'name': tr.demoHome, 'locationType': 'HOME', 'lat': _home.lat, 'lng': _home.lng, 'radiusMeters': 150, 'customPriceKrw': 189},
      {'id': 'work', 'name': tr.demoWork, 'locationType': 'WORK', 'lat': _work.lat, 'lng': _work.lng, 'radiusMeters': 150, 'customPriceKrw': null},
    ];
    _charges = _madeUpCharges(now);
    _drives = _madeUpDrives(now);
    _alerts = [
      {
        'id': 'a1', 'type': 'PHANTOM_DRAIN', 'severity': 'WARNING', 'title': tr.alertDrain, 'guide': null, 'isRead': false,
        'body': tr.demoDrainBody,
        'createdAt': _iso(now.subtract(const Duration(hours: 3))),
      },
      {
        'id': 'a2', 'type': 'UNPLUGGED_REMINDER', 'severity': 'WARNING', 'title': tr.alertUnplugged, 'guide': null, 'isRead': true,
        'body': tr.demoUnpluggedBody(place: tr.demoHome),
        'createdAt': _iso(now.subtract(const Duration(hours: 26))),
      },
    ];
    _delivered = _koreanDay(now, 214);
    _faults = [
      {
        'id': 'fault', 'title': tr.demoFault, 'alertCode': null, 'serious': false, 'startedOn': _koreanDay(now, 61), 'notifiedOn': null, 'closed': false,
        'repairs': [
          {'requestedOn': _koreanDay(now, 55), 'finishedOn': _koreanDay(now, 46), 'recurredOn': _koreanDay(now, 33)},
          {'requestedOn': _koreanDay(now, 30), 'finishedOn': _koreanDay(now, 19), 'recurredOn': null},
        ],
      },
    ];
    _policy = {'renewsOn': _koreanDay(now, -225), 'navApp': 'TMAP', 'insurer': 'DB', 'premiumKrw': 980000, 'guide': true, 'checked': null, 'applied': false};
    _rules = [
      _rule('r1', tr.jobUnplugged, '0 21 * * *'),
      _rule('r2', tr.jobPreheat, '50 7 * * 1-5'),
    ];
  }

  static Json _madeUpControls() => {
        'car': {'type': 'modely', 'sunroof': false, 'homelink': {'count': 1, 'nearby': true}, 'seatCooling': true, 'remoteComfort': true, 'userPresent': false},
        'doors': {'locked': true, 'open': false, 'frunkOpen': false, 'trunkOpen': false, 'windowsOpen': false, 'chargePortOpen': false, 'remoteStarted': false},
        'climate': {
          'on': true, 'driverTemp': 21.5, 'passengerTemp': 21, 'defrost': false, 'keeper': 'off', 'bioweapon': false, 'overheat': 'fan', 'overheatFan': true,
          'overheatTemp': 2, 'wheel': true, 'heaters': {'0': 3, '1': 0, '2': 0, '4': 0, '5': 1}, 'coolers': {'1': 0, '2': 1}, 'auto': {'1': false, '2': false},
        },
        'charge': {
          'state': 'Disconnected', 'limit': 80, 'amps': 32, 'ampsMax': 32,
          'schedules': [{'id': 1, 'name': null, 'days': 127, 'oneTime': false, 'enabled': true, 'start': 1380, 'end': 420}],
          'preconditions': [{'id': 2, 'name': null, 'days': 62, 'oneTime': false, 'enabled': true, 'time': 470}],
        },
        'security': {
          'sentry': true, 'valet': false, 'valetNeedsPin': true, 'speedLimit': {'active': false, 'pinSet': true, 'mph': 74.56, 'minMph': 50, 'maxMph': 120},
          'parental': {'active': false, 'pinSet': false},
        },
        'software': {'status': 'available', 'version': '2026.44.3', 'minutes': 25, 'scheduledAt': null},
        'media': {'playing': true, 'title': 'Gymnopédie No. 1', 'artist': 'Erik Satie'},
        'name': null,
      };

  /// Reading the settings never wakes the car.
  (int, Object?) _readControls() {
    if (!_pro) return _ok({'read': false, 'reason': _plan == DemoPlan.unused ? 'connection_unfinished' : 'plan_required'});
    if (_car == DemoCar.asleep) return _ok({'read': false, 'reason': 'vehicle_asleep'});
    return _ok({'read': true, 'controls': _controls});
  }

  static const _dayBits = {'Sun': 1, 'Mon': 2, 'Tues': 4, 'Wed': 8, 'Thurs': 16, 'Fri': 32, 'Sat': 64};

  /// Does to the made-up car what the command does to a real one.
  void _control(String command, Json params) {
    if (command == 'charge_schedule_add' || command == 'precondition_schedule_add') {
      final charge = _controls['charge'] as Json, key = command == 'charge_schedule_add' ? 'schedules' : 'preconditions';
      final plan = {
        'id': _nextId++, 'name': null, 'oneTime': params['one_time'], 'enabled': true,
        'days': (params['days_of_week'] as String).split(',').fold(0, (bits, day) => bits | _dayBits[day]!),
        'start': params['start_time'], 'end': params['end_time'], 'time': params['precondition_time'],
      };
      _controls = {..._controls, 'charge': {...charge, key: [...charge[key] as List, plan]}};
      return;
    }
    final before = Controls(_controls);
    _controls = before.after(changesOf(command, params, before)).raw;
  }

  static Json _rule(String id, String name, String cron) =>
      {'id': id, 'name': name, 'is_enabled': true, 'trigger_type': 'SCHEDULE', 'trigger_config': {'cron': cron}, 'conditions': <Json>[]};

  static String _iso(DateTime t) => t.toUtc().toIso8601String();

  static String _koreanDay(DateTime now, int daysAgo) => dayParam(_midnight(now, daysAgo));

  /// Midnight in Korea, [daysAgo] days before [now].
  static DateTime _midnight(DateTime now, int daysAgo) {
    final korea = now.toUtc().add(const Duration(hours: 9));
    return DateTime.utc(korea.year, korea.month, korea.day - daysAgo).subtract(const Duration(hours: 9));
  }

  /// Three months: at home every third night, the odd fast charge in between.
  static List<Json> _madeUpCharges(DateTime now) {
    final random = Random(7);
    final all = <Json>[];
    for (var i = 1; i <= 90; i++) {
      final at = _midnight(now, i);
      if (i % 3 == 1) {
        final kwh = 26 + random.nextInt(140) / 10;
        all.add(_charge('h$i', at.add(Duration(hours: 22, minutes: random.nextInt(80))), Duration(minutes: (kwh / 5.6 * 60).round()),
            'AC_SLOW', kwh, 189, place: 'home'));
      } else if (i % 11 == 2) {
        all.add(_charge('s$i', at.add(Duration(hours: 19, minutes: random.nextInt(50))), const Duration(minutes: 26), 'SUPERCHARGER',
            28 + random.nextInt(80) / 10, 339, provider: tr.demoSupercharger));
      } else if (i % 17 == 3) {
        all.add(_charge('f$i', at.add(Duration(hours: 14, minutes: random.nextInt(50))), const Duration(minutes: 32), 'DC_FAST',
            24 + random.nextInt(60) / 10, 348.4, provider: tr.demoMinistry, needsReview: i == 3));
      }
    }
    return all;
  }

  static Json _charge(String id, DateTime start, Duration long, String type, double kwh, double price,
          {String? place, String? provider, bool needsReview = false}) =>
      _priced({
        'chargeId': id, 'startedAt': _iso(start), 'endedAt': _iso(start.add(long)), 'chargeType': type, 'energyAddedKwh': kwh,
        'placeId': place, 'locationName': place == null ? null : tr.demoHome, 'providerNameKo': provider,
        'needsReview': needsReview, 'isManualOverride': false,
      }, price);

  /// A tenth is lost on the way to the battery. 840 won of petrol goes as far as 1 kWh.
  static Json _priced(Json charge, double price) {
    final kwh = charge['energyAddedKwh'] as double, cost = (kwh / .9 * price).round();
    return {...charge, 'unitPriceKrw': price, 'totalCostKrw': cost, 'gasSavingsKrw': (kwh * 840).round() - cost};
  }

  static List<Json> _madeUpDrives(DateTime now) {
    final random = Random(3);
    final all = <Json>[];
    var been = false;
    for (var i = 1; i <= 60; i++) {
      final at = _midnight(now, i), korean = at.add(const Duration(hours: 9));
      // A Saturday at the sea for the drive diary, never the newest drive.
      if (korean.weekday == 6 && i > 2 && !been) {
        been = true;
        all.addAll(_dayAtTheSea(at));
      }
      if (korean.weekday > 5) continue;
      for (final back in [true, false]) {
        final from = back ? _work : _home, to = back ? _home : _work;
        final start = at.add(back ? Duration(hours: 18, minutes: 30 + random.nextInt(50)) : Duration(hours: 8, minutes: random.nextInt(25)));
        final town = all.isEmpty;
        final km = (town ? 14.3 : 16.4) + random.nextInt(6) / 10, minutes = (town ? 27 : 19) + random.nextInt(10), whPerKm = 138 + random.nextInt(38);
        all.add({
          'id': 'd$i${back ? 'b' : 'a'}', 'startedAt': _iso(start), 'distanceKm': km,
          'durationMin': minutes, 'efficiencyWhPerKm': whPerKm, 'socUsed': (km * whPerKm / 780).round(), 'avgOutsideTempC': random.nextInt(9) - 1,
          'startLat': from.lat, 'startLng': from.lng, 'endLat': to.lat, 'endLng': to.lng, 'town': town,
        });
      }
    }
    return all;
  }

  /// Jumunjin beach, tofu in Chodang, coffee at Anmok, the pass at Daegwallyeong and home again, newest first.
  static List<Json> _dayAtTheSea(DateTime midnight) {
    const legs = [
      (at: 290, minutes: 150, km: 231.4, percent: 48, to: (lat: 37.9105, lng: 128.8205)),
      (at: 515, minutes: 25, km: 17.2, percent: 4, to: (lat: 37.7912, lng: 128.9142)),
      (at: 600, minutes: 9, km: 4.1, percent: 1, to: (lat: 37.7718, lng: 128.9475)),
      (at: 800, minutes: 48, km: 31.6, percent: 11, to: (lat: 37.6880, lng: 128.7560)),
      (at: 935, minutes: 160, km: 204.8, percent: 38, to: _home),
    ];
    var from = _home;
    final all = <Json>[];
    for (final (i, leg) in legs.indexed) {
      all.insert(0, {
        'id': 'sea$i', 'startedAt': _iso(midnight.add(Duration(minutes: leg.at))), 'distanceKm': leg.km, 'durationMin': leg.minutes,
        'efficiencyWhPerKm': (leg.percent * 780 / leg.km).round(), 'socUsed': leg.percent, 'avgOutsideTempC': 2 + i,
        'startLat': from.lat, 'startLng': from.lng, 'endLat': leg.to.lat, 'endLng': leg.to.lng, 'town': false,
      });
      from = leg.to;
    }
    return all;
  }

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    final path = request.url.path.replaceFirst('/api/v1', '');
    if (path == '/vehicles/car/live') {
      final live = _watch();
      if (request case http.Abortable(:final abortTrigger?)) unawaited(abortTrigger.then((_) => live.close()));
      return http.StreamedResponse(live.stream, 200);
    }
    final text = request is http.Request ? request.body : '';
    // Long enough to see the waiting state of a button, as over a real network.
    await Future<void>.delayed(Duration(milliseconds: path.contains('/commands/') ? 900 : 180));
    final (status, body) =
        _answer(request.method, path, request.url.queryParameters, text.isEmpty ? const {} : jsonDecode(text) as Json);
    return http.StreamedResponse(Stream.value(utf8.encode(body == null ? '' : jsonEncode(body))), status);
  }

  StreamController<List<int>> _watch() {
    final live = StreamController<List<int>>();
    final charging = Timer.periodic(const Duration(seconds: 8), (_) {
      if (_car != DemoCar.charging || _level >= 100) return;
      _level++;
      _changed();
    });
    _live.add(live);
    unawaited(live.done.then((_) {
      charging.cancel();
      _live.remove(live);
    }));
    return live;
  }

  void _changed() {
    if (_car != DemoCar.asleep) _seenAt = _clock();
    final event = utf8.encode('data: ${jsonEncode(_state())}\n\n');
    for (final live in _live) {
      live.add(event);
    }
  }

  Json _state() => {
        'state': switch (_car) {
          DemoCar.parked => 'ONLINE_IDLE',
          DemoCar.charging => 'CHARGING',
          DemoCar.driving => 'DRIVING',
          DemoCar.asleep => 'ASLEEP',
        },
        'lastSeenAt': _iso(_seenAt), 'batteryLevel': _level, 'estRangeKm': (_level * 4.33).round(),
        'chargeState': _car == DemoCar.charging ? 'Charging' : 'Disconnected', 'locked': _locked, 'sentryMode': _sentry,
        'insideTempC': _inside, 'outsideTempC': 3,
        'location': _consent == 'AGREED' ? {'lat': _home.lat, 'lng': _home.lng} : null,
      };

  static (int, Object?) _ok([Object? body]) => (200, body ?? <String, dynamic>{});
  static (int, Object?) _planLimit(String feature) => (402, {'error': 'plan_limit', 'feature': feature});

  (int, Object?) _answer(String method, String path, Map<String, String> query, Json body) {
    final parts = path.split('/').skip(1).toList();
    if (parts case ['auth', 'kakao' || 'apple' || 'google']) {
      // A new account: no car yet, and the location question is still to come.
      _reset();
      _connected = _approved = false;
      _plan = DemoPlan.unused;
      _consent = 'NONE';
      return _ok({'accessToken': 'demo', 'refreshToken': 'demo'});
    }
    return switch ((method, parts)) {
      ('POST', ['auth', 'refresh']) => _ok({'accessToken': 'demo', 'refreshToken': 'demo'}),
      ('GET', ['auth', 'tesla', 'authorize']) => _ok({'authorizationUrl': 'https://auth.tesla.com/demo'}),
      ('GET', ['me']) => _ok({'id': 'demo'}),
      ('GET', ['me', 'subscription']) => _subscription(),
      ('POST', ['me', 'subscription', _]) => _buy(),
      ('GET', ['me', 'location-consent']) => _consentNow(),
      ('PUT', ['me', 'location-consent']) => _setConsent(body['status'] as String),
      ('DELETE', ['me', 'location-consent']) => _setConsent('NONE'),
      ('GET', ['me', 'location-records']) => _ok({'items': _consent == 'NONE' ? const <Json>[] : _uses(), 'nextCursor': null}),
      ('GET', ['kr-charging', 'providers']) => _ok(const <Json>[]),
      ('GET', ['alerts', 'unread-count']) => _ok({'count': _alerts.where((a) => a['isRead'] == false).length}),
      ('GET', ['notification-preferences']) => _ok(_preferences),
      ('PUT', ['notification-preferences']) => _ok(_preferences = body),
      ('GET', ['locations']) => _ok(_places),
      ('POST', ['locations']) => _ok(_addPlace(body)),
      ('PATCH', ['locations', final id]) => _ok(_places.firstWhere((p) => p['id'] == id)..addAll(body)),
      ('DELETE', ['locations', final id]) => _charges.any((c) => c['placeId'] == id)
          ? (409, {'error': 'location_in_use'})
          : _remove(_places, id),
      ('PATCH', ['charges', final id, 'tariff']) => _reprice(id, body),
      ('GET', ['vehicles']) => _ok([
          if (_connected)
            {'id': 'car', 'displayName': tr.modelName(code: 'Y'), 'modelCode': 'modely', 'batteryCapacityKwh': 78.4, 'virtualKeyPaired': _approved, 'telemetryEnabled': _approved},
        ]),
      (_, ['vehicles', 'car', ...final rest]) => _vehicle(method, rest, query, body),
      // Signing out, syncing, registering a phone: nothing to show for them here.
      _ => _ok(),
    };
  }

  (int, Object?) _vehicle(String method, List<String> path, Map<String, String> query, Json body) => switch ((method, path)) {
        ('GET', ['state']) => _ok(_state()),
        ('GET', ['charging-bay']) => _ok({'bay': _bay()}),
        ('GET', ['virtual-key']) => _ok({'deepLink': 'https://tesla.com/_ak/demo'}),
        ('POST', ['telemetry', 'enable']) => _approve(),
        ('POST', ['commands', final command]) => _ok(_command(command, body)),
        ('POST', ['nav', 'share']) => _navigate(body),
        ('GET', ['charges']) => _ok({'items': _within(_charges, query)}),
        ('GET', ['charges', 'monthly-summary']) => _ok(_month(query['month']!)),
        ('GET', ['drives']) => _ok(_drivePage(query)),
        ('GET', ['drives', final id, 'path']) => _ok({'points': _noRoutes ? const <Object>[] : _route(_drives.firstWhere((d) => d['id'] == id))}),
        ('GET', ['battery-health']) => _ok(_health()),
        ('GET', ['controls']) => _readControls(),
        ('GET', ['warranty']) => _ok(_warranty()),
        ('PUT', ['warranty']) => _setDelivered(body['deliveredOn'] as String),
        ('POST', ['warranty', 'faults']) => _addFault(body),
        ('PUT', ['warranty', 'faults', final id]) => _changeFault(id, body),
        ('DELETE', ['warranty', 'faults', final id]) => _remove(_faults, id),
        ('GET', ['warranty', 'faults', _, 'document']) => _ok({'text': tr.demoDocument}),
        ('GET', ['insurance']) => _ok(_insurance()),
        ('PUT', ['insurance']) => changePolicy({...body, 'applied': body['alreadyApplied'] == true || (_policy?['applied'] ?? false)}),
        ('POST', ['insurance', 'check']) => changePolicy({'checked': {...body, 'at': _iso(_clock())}}),
        ('POST', ['insurance', 'applied']) => changePolicy({'applied': true}),
        ('DELETE', ['insurance']) => dropPolicy(),
        ('GET', ['alerts']) => _ok({'items': _alerts, 'nextCursor': null}),
        ('POST', ['alerts', 'read']) => _read(),
        ('GET', ['automations']) => _ok(_rules),
        ('POST', ['automations']) => _addRule(body),
        ('PATCH', ['automations', final id]) => _ok(_rules.firstWhere((r) => r['id'] == id)..addAll(body)),
        ('DELETE', ['automations', final id]) => _remove(_rules, id),
        ('GET', ['temp-keys']) => _ok(_keys),
        ('POST', ['temp-keys']) => _addKey(body),
        ('DELETE', ['temp-keys', final id]) => _ok(_keys.firstWhere((k) => k['id'] == id)..['revoked_at'] = _iso(_clock())),
        _ => _ok(),
      };

  Json? _bay() => switch (_pluggedAt) {
        null => null,
        final since => {
            'kind': 'SLOW', 'since': _iso(since), 'limitAt': _iso(since.add(const Duration(hours: 14))),
            'placeId': 'home', 'placeName': tr.demoHome,
            'limitApplies': _places.where((p) => p['id'] == 'home').firstOrNull?['chargingLimitApplies'] != false,
          },
      };

  (int, Object?) _subscription() => _ok({
        'plan': _pro ? 'PRO' : 'FREE',
        'expires_at': switch (_plan) {
          DemoPlan.trial => _iso(_clock().add(const Duration(days: 9))),
          DemoPlan.pro => _iso(_clock().add(const Duration(days: 365))),
          _ => null,
        },
        'trial': _plan == DemoPlan.trial,
        'trialAvailable': _plan == DemoPlan.unused,
        'usage': {
          'commands': {'used': _commands, 'limit': 500},
          'wakes': {'used': 0, 'limit': 40},
        },
        'stores': ['google'],
      });

  (int, Object?) _buy() {
    _plan = DemoPlan.pro;
    return _subscription();
  }

  (int, Object?) _consentNow() => _ok({'status': _consent, 'changedAt': _consent == 'NONE' ? null : _iso(_consentAt)});

  (int, Object?) _setConsent(String status) {
    if (status == 'NONE') _routesErased = true;
    _consent = status;
    _consentAt = _clock();
    return _consentNow();
  }

  bool get _noRoutes => _routesErased || _consent == 'NONE';

  List<Json> _uses() {
    final hour = _clock().subtract(const Duration(hours: 1));
    Json use(String kind, int hoursAgo, {String? recipient}) => {
          'kind': kind, 'vehicleId': 'car', 'vehicleName': tr.modelName(code: 'Y'), 'recipient': recipient,
          'firstAt': _iso(hour.subtract(Duration(hours: hoursAgo, minutes: 20))), 'lastAt': _iso(hour.subtract(Duration(hours: hoursAgo))),
        };
    return [use('VIEW', 0), use('COLLECT', 0), use('COLLECT', 9), use('CHARGE_COST', 12), use('ALERT', 13), use('COLLECT', 22)];
  }

  Json _addPlace(Json body) {
    final place = {'radiusMeters': 150, 'customPriceKrw': null, ...body, 'id': 'p${_nextId++}'};
    _places.add(place);
    return place;
  }

  (int, Object?) _remove(List<Json> from, String id) {
    from.removeWhere((e) => e['id'] == id);
    return (204, null);
  }

  (int, Object?) _reprice(String id, Json body) {
    final i = _charges.indexWhere((c) => c['chargeId'] == id);
    var charge = _priced({..._charges[i], 'needsReview': false, 'isManualOverride': true}, (body['unitPriceKrw'] as num).toDouble());
    if (body['savePresetForLocation'] case final Json preset) {
      final place = _addPlace({...preset, 'lat': 37.35, 'lng': 127.09, 'customPriceKrw': body['unitPriceKrw']});
      charge = {...charge, 'placeId': place['id'], 'locationName': place['name']};
    }
    return _ok(_charges[i] = charge);
  }

  (int, Object?) _approve() {
    _approved = true;
    if (_plan == DemoPlan.unused) _plan = DemoPlan.trial;
    return _ok({'teslaAccepted': true});
  }

  Json _command(String command, Json body) {
    if (!_pro) return {'status': 'NOT_SENT', 'reason': _plan == DemoPlan.unused ? 'connection_unfinished' : 'plan_required'};
    if (_car == DemoCar.asleep) {
      if (body['wakeIfAsleep'] != true) return {'status': 'NOT_SENT', 'reason': 'vehicle_asleep'};
      showCar(DemoCar.parked);
      return {'status': 'WAKING', 'retryAfterSec': 2};
    }
    _commands++;
    switch (command) {
      case 'lock' || 'unlock':
        _locked = command == 'lock';
      case 'set_temps':
        _inside = ((body['params'] as Json)['driver_temp'] as num).toDouble();
      case 'sentry_on' || 'sentry_off':
        _sentry = command == 'sentry_on';
      case 'charge_start' when _car == DemoCar.parked:
        showCar(DemoCar.charging, since: Duration.zero);
      case 'charge_stop' when _car == DemoCar.charging:
        showCar(DemoCar.parked);
    }
    _control(command, body['params'] as Json? ?? const {});
    _changed();
    return {'status': 'EXECUTED'};
  }

  /// Takes the first line that is not a link as the name of the place. The real server looks the place up.
  (int, Object?) _navigate(Json body) {
    final name = (body['sharedText'] as String).split('\n').map((l) => l.replaceAll(RegExp(r'https?://\S+'), '').trim()).where((l) => l.isNotEmpty).firstOrNull;
    if (name == null) return (422, {'error': 'nav_link_unresolvable'});
    return _ok({
      'destination': {'name': name, 'address': null},
      'dispatch': body['dryRun'] == true ? null : _pro ? {'accepted': true} : {'accepted': false, 'reason': 'plan_required'},
    });
  }

  List<Json> _within(List<Json> all, Map<String, String> query) {
    final from = DateTime.tryParse(query['from'] ?? '');
    final to = DateTime.tryParse(query['to'] ?? '');
    return [
      for (final e in all)
        if (DateTime.parse(e['startedAt'] as String) case final at when (from == null || !at.isBefore(from)) && (to == null || !at.isAfter(to))) e,
    ];
  }

  Json _month(String month) {
    final [year, number] = month.split('-').map(int.parse).toList();
    DateTime start(int m) => DateTime.utc(year, m).subtract(const Duration(hours: 9));
    final items = [
      for (final c in _charges)
        if (DateTime.parse(c['startedAt'] as String) case final at when !at.isBefore(start(number)) && at.isBefore(start(number + 1))) c,
    ];
    num sum(String key) => items.fold<num>(0, (total, c) => total + (c[key] as num));
    return {
      'sessions': items.length, 'unsettledSessions': 0, 'totalEnergyKwh': sum('energyAddedKwh'),
      'totalCostKrw': sum('totalCostKrw'), 'gasSavingsKrw': sum('gasSavingsKrw'),
    };
  }

  Json _drivePage(Map<String, String> query) {
    final all = _within(_drives, const {}), from = int.parse(query['cursor'] ?? '0'), next = from + int.parse(query['limit'] ?? '30');
    return {
      'items': [
        for (final drive in all.skip(from).take(next - from))
          _noRoutes ? {...drive, 'startLat': null, 'startLng': null, 'endLat': null, 'endLng': null} : drive,
      ],
      'nextCursor': next < all.length ? '$next' : null,
    };
  }

  /// The road from [_home] to [_work], in steps of equal driving time: latitude and longitude in turn, in 1/100000 of a
  /// degree past 37 and 127. The quickest way over the OpenStreetMap roads that "내가 켠 도시" draws.
  static const _road = [
    30000, 6000, 30176, 5894, 30362, 5766, 30553, 5649, 30745, 5533, 30941, 5431, 31147, 5363, 31357, 5326, 31570, 5320, 31779, 5362,
    31985, 5431, 32181, 5533, 32370, 5654, 32563, 5767, 32765, 5848, 32975, 5887, 33188, 5901, 33400, 5892, 33612, 5880, 33825, 5874,
    34037, 5888, 34246, 5936, 34453, 5998, 34653, 6085, 34851, 6183, 35053, 6268, 35257, 6343, 35467, 6373, 35680, 6364, 35891, 6341,
    36101, 6300, 36313, 6277, 36525, 6265, 36737, 6275, 36948, 6306, 37155, 6366, 37358, 6447, 37558, 6535, 37759, 6623, 37959, 6712,
    38160, 6800, 38360, 6889, 38566, 6955, 38776, 6995, 38986, 7032, 39196, 7069, 39407, 7108, 39559, 7168, 39590, 7395, 39659, 7647,
    39753, 7887, 39891, 8090, 40035, 8286, 40176, 8486, 40298, 8704, 40407, 8934, 40516, 9162, 40657, 9360, 40650, 9616, 40457, 9684,
    40273, 9806, 40113, 9981, 39916, 10073, 39710, 10136, 39581, 10344, 39456, 10557, 39540, 10637, 39623, 10686, 39618, 10770, 39619,
    10855, 39620, 10939, 39664, 10968, 39731, 10969, 39798, 10969, 39865, 10969, 39932, 10968, 39999, 10967, 40067, 10967, 40134,
    10968, 40201, 10970, 40239, 10941, 40240, 10871, 40240, 10800,
  ];

  /// The way that stays off the expressway. The newest drive took it, so that it has houses to light that no other drive passed.
  static const _townRoad = [
    30000, 6000, 29964, 6024, 29929, 6046, 29915, 6057, 29904, 6071, 29895, 6089, 29889, 6108, 29887, 6128, 29886, 6149, 29886, 6170,
    29888, 6190, 29889, 6211, 29891, 6231, 29892, 6252, 29894, 6272, 29895, 6293, 29897, 6314, 29898, 6334, 29900, 6355, 29901, 6375,
    29920, 6486, 29955, 6634, 29999, 6778, 30052, 6918, 30116, 7051, 30184, 7179, 30254, 7307, 30322, 7435, 30399, 7557, 30474, 7679,
    30548, 7803, 30614, 7933, 30694, 8051, 30788, 8148, 30889, 8235, 31001, 8300, 31113, 8364, 31220, 8440, 31320, 8530, 31419, 8622,
    31498, 8739, 31572, 8862, 31647, 8985, 31723, 9105, 31797, 9230, 31871, 9353, 31945, 9477, 32021, 9599, 32101, 9717, 32183, 9832,
    32255, 9957, 32325, 10084, 32392, 10213, 32475, 10291, 32598, 10288, 32720, 10291, 32843, 10287, 32966, 10287, 33089, 10285,
    33213, 10283, 33336, 10281, 33459, 10281, 33582, 10281, 33704, 10273, 33827, 10274, 33950, 10278, 34073, 10280, 34195, 10263,
    34312, 10218, 34430, 10172, 34552, 10166, 34675, 10166, 34798, 10165, 34921, 10165, 35044, 10165, 35167, 10165, 35290, 10169,
    35413, 10172, 35536, 10170, 35659, 10174, 35782, 10175, 35905, 10176, 36028, 10178, 36151, 10167, 36274, 10160, 36397, 10162,
    36520, 10159, 36643, 10159, 36766, 10160, 36889, 10162, 37012, 10169, 37135, 10175, 37258, 10174, 37381, 10170, 37503, 10175,
    37626, 10180, 37749, 10186, 37870, 10216, 37992, 10230, 38115, 10229, 38238, 10237, 38360, 10248, 38483, 10252, 38605, 10230,
    38726, 10203, 38844, 10160, 38963, 10169, 39083, 10201, 39191, 10269, 39282, 10373, 39359, 10493, 39444, 10569, 39551, 10644,
    39618, 10718, 39619, 10814, 39619, 10910, 39651, 10968, 39727, 10969, 39804, 10969, 39880, 10968, 39957, 10967, 40033, 10967,
    40110, 10968, 40186, 10970, 40239, 10955, 40240, 10904, 40240, 10852, 40240, 10800,
  ];

  static List<List<Object>> _route(Json drive) {
    final start = DateTime.parse(drive['startedAt'] as String), length = Duration(minutes: drive['durationMin'] as int);
    // Too few points for "내가 켠 도시", which would draw a car across the mountains.
    if ('${drive['id']}'.startsWith('sea')) {
      return [[drive['startLat']!, drive['startLng']!, _iso(start)], [drive['endLat']!, drive['endLng']!, _iso(start.add(length))]];
    }
    final back = drive['startLat'] == _work.lat, road = drive['town'] == true ? _townRoad : _road, last = road.length ~/ 2 - 1;
    return [
      for (var i = 0; i <= last; i++)
        if (back ? last - i : i case final at) [37 + road[at * 2] / 1e5, 127 + road[at * 2 + 1] / 1e5, _iso(start.add(length * (i / last)))],
    ];
  }

  Json _health() {
    final series = [
      for (var i = 0; i < 12; i++)
        {'odometerKm': 2000 + i * 2073, 'sohPercent': double.parse((99.6 - 3.2 * pow(i / 11, .7)).toStringAsFixed(1)), 'peerPercentile': _pro ? 86 : null},
    ];
    return {'latest': series.last, 'series': _pro ? series : null};
  }

  (int, Object?) _read() {
    // New maps, so that a list already on screen keeps its unread marks.
    _alerts = [for (final a in _alerts) {...a, 'isRead': true}];
    return _ok();
  }

  (int, Object?) _addRule(Json body) {
    if (!_pro) return _planLimit('automationRules');
    final rule = {...body, 'id': 'r${_nextId++}', 'is_enabled': true};
    _rules.add(rule);
    return (201, rule);
  }

  (int, Object?) _addKey(Json body) {
    if (!_pro) return _planLimit('temporaryKeysPerMonth');
    final id = 'k${_nextId++}';
    final key = <String, dynamic>{
      'id': id, 'label': body['label'], 'revoked_at': null,
      'expires_at': _iso(_clock().add(Duration(minutes: body['expiresInMinutes'] as int))),
    };
    _keys.insert(0, key);
    return (201, {...key, 'shareUrl': 'https://voltflow.co.kr/k/체험판-링크는-열리지-않습니다'});
  }

  static const _kmPerDay = 43;

  Json _warranty() {
    final now = _clock(), today = _koreanDay(now, 0), delivered = _delivered;
    final km = delivered == null ? 9202 : calendarDay(today).difference(calendarDay(delivered)).inDays * _kmPerDay;
    Json cover(String kind, int years, int limitKm) {
      final day = DateTime.parse('${delivered}T00:00:00Z');
      final byYears = DateTime.utc(day.year + years, day.month, day.day).toIso8601String().substring(0, 10);
      final byKm = _koreanDay(now, -((limitKm - km) / _kmPerDay).ceil());
      final kmFirst = byKm.compareTo(byYears) < 0, end = kmFirst ? byKm : byYears;
      return {
        'kind': kind, 'years': years, 'limitKm': limitKm, 'limitKmAtLeast': kind == 'BATTERY',
        'endsOn': end, 'endsBy': kmFirst ? 'KM' : 'DATE', 'ended': end.compareTo(today) < 0,
      };
    }

    return {
      'today': today, 'deliveredOn': delivered, 'odometerKm': km, 'kmPerDay': _kmPerDay,
      'coverages': delivered == null ? const <Json>[] : [cover('EXCHANGE', 1, 20000), cover('BASIC', 4, 80000), cover('BATTERY', 8, 160000)],
      'signs': [
        {
          'code': 'DI_a138', 'title': tr.demoSign, 'titleKo': tr.demoSign, 'times': 4, 'days': 3,
          'firstAt': _iso(now.subtract(const Duration(days: 24))), 'lastAt': _iso(now.subtract(const Duration(days: 2))), 'lastOdometerKm': km - 86,
        },
      ],
      'faults': [for (final fault in _faults) {...fault, ..._progress(fault, today)}],
    };
  }

  /// The rules of the real server, without the ends of the periods.
  Json _progress(Json fault, String today) {
    final repairs = (fault['repairs'] as List).cast<Json>(), needed = fault['serious'] == true ? 2 : 3;
    int days(Json r) => calendarDay((r['finishedOn'] ?? today) as String).difference(calendarDay(r['requestedOn'] as String)).inDays;
    final spent = repairs.fold(0, (sum, r) => sum + days(r)), done = repairs.where((r) => r['finishedOn'] != null).length;
    final last = repairs.lastOrNull, back = last?['recurredOn'] != null, told = fault['notifiedOn'] != null;
    final year = _delivered == null ? null : int.parse(_delivered!.substring(0, 4)) + 2;
    return {
      'step': switch (null) {
        _ when fault['closed'] == true => 'CLOSED',
        _ when _delivered == null => 'WARRANTY_ONLY',
        _ when spent > 30 || (done >= needed && back && told) => 'CAN_APPLY',
        _ when last == null => 'NEED_REPAIR',
        _ when last['finishedOn'] == null => 'IN_REPAIR',
        _ when !back => 'WATCH',
        _ => done >= needed - 1 && !told ? 'NOTIFY' : 'REPAIR_AGAIN',
      },
      'repairCount': done, 'repairDays': spent, 'repairsNeeded': needed, 'applyBy': year == null ? null : '$year${_delivered!.substring(4)}',
    };
  }

  /// The rules of the real server for a policy that has just begun or is about to end, without the years between them.
  Json _insurance() {
    final policy = _policy, today = _koreanDay(_clock(), 0);
    if (policy == null) return {'today': today, 'targetKm': 500, 'ratesAsOf': '2026-12-07', 'plan': null};
    const rates = {'SAMSUNG': 23.1, 'HYUNDAI': 27.0, 'DB': 25.4, 'KB': 27.3, 'HANA': 22.6};
    final ends = calendarDay(policy['renewsOn'] as String), left = ends.difference(calendarDay(today)).inDays;
    final checked = policy['checked'] as Json?, km = (checked?['km'] ?? policy['km'] ?? 312) as int, applied = policy['applied'] == true;
    final minScore = policy['insurer'] == 'DB' ? 61 : 81, midTerm = left >= 92;
    final rate = rates[policy['insurer']], premium = policy['premiumKrw'] as int?;
    return {
      'today': today, 'targetKm': 500, 'ratesAsOf': '2026-12-07',
      'plan': {
        ...policy, 'daysLeft': left, 'km': km, 'midTerm': midTerm, 'minScore': minScore,
        'phase': switch (null) {
          _ when applied => 'REST',
          _ when km < 500 => 'COLLECT',
          _ when checked == null => 'CHECK',
          _ => (checked['score'] as int) < minScore ? 'LOW_SCORE' : 'APPLY',
        },
        'restUntil': applied ? dayParam(ends.subtract(const Duration(days: 182))) : null,
        'maxSavingKrw': rate == null || premium == null
            ? null
            : (premium * rate / 100 * (midTerm && !applied ? min(1, left / 365) : 1)) ~/ 1000 * 1000,
      },
    };
  }

  (int, Object?) changePolicy(Json change) {
    _policy = {'checked': null, ...?_policy, ...change};
    return _ok(_insurance());
  }

  (int, Object?) dropPolicy() {
    _policy = null;
    return (204, null);
  }

  (int, Object?) _setDelivered(String day) {
    _delivered = day;
    return _ok(_warranty());
  }

  (int, Object?) _addFault(Json body) {
    final id = 'f${_nextId++}';
    _faults.insert(0, {...body, 'id': id});
    return (201, {'id': id});
  }

  (int, Object?) _changeFault(String id, Json body) {
    _faults[_faults.indexWhere((f) => f['id'] == id)] = {...body, 'id': id};
    return _ok(_warranty());
  }
}
