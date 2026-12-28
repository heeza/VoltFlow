import 'dart:math' as math;

import '../l10n/l10n.dart';
import 'api_client.dart';
import 'format.dart';

double? _num(dynamic v) => v is num ? v.toDouble() : null;
int? _int(dynamic v) => v is num ? v.round() : null;
DateTime? _time(dynamic v) => v is String ? DateTime.tryParse(v)?.toUtc() : null;
List<T> _list<T>(dynamic v, T Function(Json) parse) => [for (final e in (v as List? ?? const [])) parse(e as Json)];

class Page<T> {
  const Page(this.items, this.nextCursor);
  final List<T> items;
  final String? nextCursor;

  static Page<T> fromJson<T>(Json json, T Function(Json) parse) =>
      Page(_list(json['items'], parse), json['nextCursor'] as String?);
}

class Vehicle {
  Vehicle.fromJson(Json j)
      : id = j['id'] as String,
        displayName = j['displayName'] as String?,
        modelCode = j['modelCode'] as String?,
        batteryCapacityKwh = _num(j['batteryCapacityKwh']),
        virtualKeyPaired = j['virtualKeyPaired'] == true,
        telemetryEnabled = j['telemetryEnabled'] == true;

  final String id;
  final String? displayName;
  final String? modelCode;
  final double? batteryCapacityKwh;
  final bool virtualKeyPaired;
  final bool telemetryEnabled;

  String get name => displayName ?? (modelCode == null ? tr.myCar : tr.modelName(code: modelCode!));
}

class VehicleState {
  VehicleState.fromJson(Json j)
      : state = j['state'] as String? ?? 'ASLEEP',
        lastSeenAt = _time(j['lastSeenAt']),
        batteryLevel = _int(j['batteryLevel']),
        rangeKm = _num(j['estRangeKm']) ?? _num(j['idealRangeKm']),
        chargeState = j['chargeState'] as String?,
        locked = j['locked'] as bool?,
        sentryMode = j['sentryMode'] as bool?,
        insideTempC = _num(j['insideTempC']),
        outsideTempC = _num(j['outsideTempC']),
        location = GeoPoint.of((j['location'] as Json?)?['lat'], (j['location'] as Json?)?['lng']);

  final String state;
  final DateTime? lastSeenAt;
  final int? batteryLevel;
  final double? rangeKm;
  final String? chargeState;
  final bool? locked;
  final bool? sentryMode;
  final double? insideTempC;
  final double? outsideTempC;
  final GeoPoint? location;

  static const _quietAfter = Duration(minutes: 15);

  bool get driving => state == 'DRIVING';
  bool get charging => state == 'CHARGING';

  /// A sleeping car stops sending. The server keeps its last state, so silence while parked is read as sleep.
  bool asleepAt(DateTime now) {
    if (state == 'ASLEEP') return true;
    final seen = lastSeenAt;
    return state == 'ONLINE_IDLE' && seen != null && now.difference(seen) > _quietAfter;
  }
}

/// Outcome of a remote command (`status` in the server's answer).
class CommandResult {
  CommandResult.fromJson(Json j)
      : status = j['status'] as String? ?? 'NOT_SENT',
        reason = j['reason'] as String?,
        retryAfter = Duration(seconds: _int(j['retryAfterSec']) ?? 15);

  const CommandResult.refused(this.reason)
      : status = 'NOT_SENT',
        retryAfter = Duration.zero;

  final String status;
  final String? reason;
  final Duration retryAfter;

  bool get done => status == 'EXECUTED';
  bool get waking => status == 'WAKING';
  bool get asleep => reason == 'vehicle_asleep';
}

class Subscription {
  Subscription.fromJson(Json j)
      : plan = (j['plan'] as String).toUpperCase(),
        expiresAt = _time(j['expires_at']),
        trial = j['trial'] == true,
        trialAvailable = j['trialAvailable'] as bool?,
        commands = Quota.of(j, 'commands'),
        wakes = Quota.of(j, 'wakes'),
        stores = {...(j['stores'] as List? ?? const []).cast<String>()};

  /// FREE, PRO or FOUNDERS.
  final String plan;
  final DateTime? expiresAt;

  /// Stores ('apple', 'google') whose purchases the server can verify now.
  final Set<String> stores;

  /// The first 14 days, which nobody pays for. [plan] is PRO meanwhile.
  final bool trial;

  /// True until a car of this account has started its trial. Null from a server that has no trials.
  final bool? trialAvailable;

  /// What Tesla bills for, counted per month.
  final Quota? commands, wakes;

  bool get free => plan == 'FREE';
  bool get paid => !free && !trial;

  /// The server has stopped the car's connection. Only the records so far are left to see.
  bool get cutOff => free && trialAvailable == false;

  int trialDaysLeft(DateTime now) => expiresAt == null ? 0 : math.max(0, (expiresAt!.difference(now).inMinutes / Duration.minutesPerDay).ceil());
}

class Quota {
  const Quota(this.used, this.limit);
  final int used, limit;

  static Quota? of(Json subscription, String name) => switch (subscription['usage']) {
        {'commands': _} && final Map usage => switch (usage[name]) {
            {'used': final int used, 'limit': final int limit} => Quota(used, limit),
            _ => null,
          },
        _ => null,
      };
}

class Charge {
  Charge.fromJson(Json j)
      : id = j['chargeId'] as String,
        startedAt = _time(j['startedAt'])!,
        endedAt = _time(j['endedAt']),
        type = j['chargeType'] as String?,
        energyKwh = _num(j['energyAddedKwh']),
        unitPriceKrw = _num(j['unitPriceKrw']),
        costKrw = _int(j['totalCostKrw']),
        savingsKrw = _int(j['gasSavingsKrw']),
        locationName = j['locationName'] as String?,
        providerName = j['providerNameKo'] as String?,
        needsReview = j['needsReview'] == true,
        manual = j['isManualOverride'] == true;

  final String id;
  final DateTime startedAt;
  final DateTime? endedAt;
  final String? type;
  final double? energyKwh;
  final double? unitPriceKrw;
  final int? costKrw;
  final int? savingsKrw;
  final String? locationName;
  final String? providerName;
  final bool needsReview;
  final bool manual;

  String get place => locationName ?? providerName ?? (type == 'AC_SLOW' ? tr.slowCharge : tr.fastCharge);
}

/// Totals for the charging screen: a whole month from the server (Pro) or summed from the visible sessions (free).
class ChargeTotals {
  const ChargeTotals({required this.sessions, required this.energyKwh, required this.costKrw, required this.savingsKrw, this.unsettled = 0});

  ChargeTotals.fromJson(Json j)
      : sessions = _int(j['sessions'])!,
        unsettled = _int(j['unsettledSessions']) ?? 0,
        energyKwh = _num(j['totalEnergyKwh'])!,
        costKrw = _int(j['totalCostKrw'])!,
        savingsKrw = _int(j['gasSavingsKrw'])!;

  factory ChargeTotals.of(List<Charge> items) => ChargeTotals(
        sessions: items.length,
        unsettled: items.where((c) => c.costKrw == null).length,
        energyKwh: items.fold(0, (sum, c) => sum + (c.energyKwh ?? 0)),
        costKrw: items.fold(0, (sum, c) => sum + (c.costKrw ?? 0)),
        savingsKrw: items.fold(0, (sum, c) => sum + (c.savingsKrw ?? 0)),
      );

  final int sessions;
  final int unsettled;
  final double energyKwh;
  final int costKrw;
  final int savingsKrw;

  int get gasolineKrw => costKrw + savingsKrw;
}

class ChargingProvider {
  ChargingProvider.fromJson(Json j)
      : id = j['id'] as String,
        name = j['nameKo'] as String,
        tariffs = _list(j['tariffs'], Tariff.fromJson);
  final String id;
  final String name;
  final List<Tariff> tariffs;
}

class Tariff {
  Tariff.fromJson(Json j)
      : season = j['season'] as String,
        band = j['touBand'] as String,
        startHour = _int(j['startHour'])!,
        endHour = _int(j['endHour'])!;
  final String season;
  final String band;
  final int startHour;
  final int endHour;
}

class Drive {
  Drive.fromJson(Json j)
      : id = j['id'] as String,
        startedAt = _time(j['startedAt'])!,
        distanceKm = _num(j['distanceKm']),
        durationMin = _num(j['durationMin']),
        whPerKm = _num(j['efficiencyWhPerKm']),
        percentUsed = _num(j['socUsed'])?.round(),
        outsideTempC = _num(j['avgOutsideTempC']),
        start = GeoPoint.of(j['startLat'], j['startLng']),
        end = GeoPoint.of(j['endLat'], j['endLng']);

  final String id;
  final DateTime startedAt;
  final double? distanceKm;
  final double? durationMin;
  final double? whPerKm;

  /// Battery the drive took, in percent of a full one. Below zero after a long way down.
  final int? percentUsed;
  final double? outsideTempC;
  final GeoPoint? start;
  final GeoPoint? end;

  /// The same fields as the server's, for keeping a copy on the phone.
  Json toJson() => {
        'id': id, 'startedAt': startedAt.toIso8601String(), 'distanceKm': distanceKm, 'durationMin': durationMin, 'efficiencyWhPerKm': whPerKm,
        'socUsed': percentUsed, 'avgOutsideTempC': outsideTempC, 'startLat': start?.lat, 'startLng': start?.lng, 'endLat': end?.lat, 'endLng': end?.lng,
      };

  double? get kmPerKwh => whPerKm == null || whPerKm! <= 0 ? null : 1000 / whPerKm!;
}

class GeoPoint {
  const GeoPoint(this.lat, this.lng);
  final double lat;
  final double lng;

  static GeoPoint? of(dynamic lat, dynamic lng) {
    final a = _num(lat), b = _num(lng);
    return a == null || b == null ? null : GeoPoint(a, b);
  }

  static List<GeoPoint> path(Json j) =>
      [for (final p in j['points'] as List) GeoPoint((p[0] as num).toDouble(), (p[1] as num).toDouble())];

  double metersTo(GeoPoint other) {
    const earth = 6371000.0, rad = math.pi / 180;
    final dLat = (other.lat - lat) * rad, dLng = (other.lng - lng) * rad;
    final h = math.pow(math.sin(dLat / 2), 2) +
        math.cos(lat * rad) * math.cos(other.lat * rad) * math.pow(math.sin(dLng / 2), 2);
    return 2 * earth * math.asin(math.sqrt(h));
  }
}

class Place {
  Place.fromJson(Json j)
      : id = j['id'] as String,
        name = j['name'] as String,
        type = j['locationType'] as String,
        point = GeoPoint.of(j['lat'], j['lng'])!,
        radiusMeters = _int(j['radiusMeters']) ?? 150,
        customPriceKrw = _num(j['customPriceKrw']),
        bayLimitApplies = j['chargingLimitApplies'] != false;
  final String id;
  final String name;
  final String type;
  final GeoPoint point;
  final int radiusMeters;
  final double? customPriceKrw;

  /// False where the owner said that overstaying in a charging bay is not fined.
  final bool bayLimitApplies;
}

/// The car stands where it charged, and the law limits for how long.
class ChargingBay {
  ChargingBay.fromJson(Json j)
      : fast = j['kind'] == 'FAST',
        since = _time(j['since'])!,
        limitAt = _time(j['limitAt'])!,
        placeId = j['placeId'] as String?,
        placeName = j['placeName'] as String?,
        applies = j['limitApplies'] != false;

  final bool fast;
  final DateTime since, limitAt;
  final String? placeId, placeName;
  final bool applies;

  static const _newsFor = Duration(hours: 6), _soon = Duration(hours: 2);

  int get limitHours => limitAt.difference(since).inHours;
  bool over(DateTime now) => !now.isBefore(limitAt);

  /// Whether to show the limit at all. Long after it has passed it is no news.
  bool shownAt(DateTime now) => applies && now.isBefore(limitAt.add(_newsFor));
  bool urgentAt(DateTime now) => shownAt(now) && limitAt.difference(now) <= _soon;

  /// Whole minutes left, rounded up.
  int minutesLeft(DateTime now) => math.max(0, (limitAt.difference(now).inSeconds / 60).ceil());
  String deadline(DateTime now) => dayAndClock(limitAt, now);
}

/// Until when faults are repaired for free or the car can be exchanged, and what has broken so far.
class Warranty {
  Warranty.fromJson(Json j)
      : today = calendarDay(j['today'] as String),
        deliveredOn = _day(j['deliveredOn']),
        odometerKm = _num(j['odometerKm']),
        kmPerDay = _num(j['kmPerDay']),
        coverages = _list(j['coverages'], Coverage.fromJson),
        signs = _list(j['signs'], CarSign.fromJson),
        faults = _list(j['faults'], Fault.fromJson);

  final DateTime today;
  final DateTime? deliveredOn;
  final double? odometerKm, kmPerDay;
  final List<Coverage> coverages;
  final List<CarSign> signs;
  final List<Fault> faults;

  /// The fault that waits for the owner with a deadline running.
  Fault? get pressing =>
      faults.where((f) => f.step == FaultStep.canApply).firstOrNull ?? faults.where((f) => f.step == FaultStep.notify).firstOrNull;

  /// How far the car is from its delivery to the end of [coverage], 0 to 1.
  double passed(Coverage coverage) {
    final from = deliveredOn, end = coverage.endsOn;
    if (coverage.ended || from == null || end == null) return 1;
    return (today.difference(from).inDays / math.max(1, end.difference(from).inDays)).clamp(0.0, 1.0);
  }
}

enum NavApp { tmap, naver }

/// [collect]: distance is missing. [check]: it should be enough. [lowScore]: the score is not. [apply]: ask the insurer.
/// [rest]: the discount is in, and it is too early for the next one.
enum InsurancePhase { collect, check, lowScore, apply, rest }

/// The car insurance and how far its owner is from the safe-driving discount.
class Insurance {
  Insurance.fromJson(Json j)
      : today = calendarDay(j['today'] as String),
        targetKm = _int(j['targetKm'])!,
        ratesAsOf = calendarDay(j['ratesAsOf'] as String),
        plan = j['plan'] == null ? null : InsurancePlan.fromJson(j['plan'] as Json);

  final DateTime today, ratesAsOf;
  final int targetKm;
  final InsurancePlan? plan;
}

class InsurancePlan {
  InsurancePlan.fromJson(Json j)
      : renewsOn = calendarDay(j['renewsOn'] as String),
        navApp = j['navApp'] == 'NAVER' ? NavApp.naver : NavApp.tmap,
        insurer = j['insurer'] as String?,
        premiumKrw = _int(j['premiumKrw']),
        guide = j['guide'] == true,
        checked = switch (j['checked']) {
          final Map<String, dynamic> c => (at: _time(c['at'])!, km: _int(c['km'])!, score: _int(c['score'])!),
          _ => null,
        },
        daysLeft = _int(j['daysLeft'])!,
        phase = switch (j['phase']) {
          'CHECK' => InsurancePhase.check,
          'LOW_SCORE' => InsurancePhase.lowScore,
          'APPLY' => InsurancePhase.apply,
          'REST' => InsurancePhase.rest,
          _ => InsurancePhase.collect,
        },
        midTerm = j['midTerm'] == true,
        restUntil = _day(j['restUntil']),
        km = _int(j['km'])!,
        minScore = _int(j['minScore'])!,
        maxSavingKrw = _int(j['maxSavingKrw']);

  final DateTime renewsOn;
  final NavApp navApp;

  /// 'SAMSUNG', 'HYUNDAI', 'DB', 'KB', 'HANA', or null for any other.
  final String? insurer;
  final int? premiumKrw;

  /// The phone opens the navigation with the car's destination.
  final bool guide;

  /// What the navigation app showed when the owner last looked.
  final ({DateTime at, int km, int score})? checked;
  final int daysLeft, km, minScore;
  final InsurancePhase phase;

  /// The discount can still go into the running policy.
  final bool midTerm;
  final DateTime? restUntil;
  final int? maxSavingKrw;

  /// What the server takes to change the policy.
  Json toJson() => {
        'renewsOn': dayParam(renewsOn), 'navApp': navApp == NavApp.naver ? 'NAVER' : 'TMAP',
        'insurer': insurer, 'premiumKrw': premiumKrw, 'guide': guide,
      };
}

DateTime? _day(dynamic v) => v is String ? calendarDay(v) : null;

class Coverage {
  Coverage.fromJson(Json j)
      : kind = j['kind'] as String,
        limitKm = _int(j['limitKm'])!,
        limitKmAtLeast = j['limitKmAtLeast'] == true,
        endsOn = _day(j['endsOn']),
        byKm = j['endsBy'] == 'KM',
        ended = j['ended'] == true;

  /// 'EXCHANGE', 'BASIC' or 'BATTERY'.
  final String kind;
  final int limitKm;
  final bool limitKmAtLeast;
  final DateTime? endsOn;

  /// The kilometres run out before the years do, at the present pace.
  final bool byKm;
  final bool ended;

  int daysLeft(DateTime today) => endsOn == null ? 0 : math.max(0, endsOn!.difference(today).inDays);
}

/// A fault code the car sent by itself.
class CarSign {
  CarSign.fromJson(Json j)
      : code = j['code'] as String,
        title = j['title'] as String,
        titleKo = j['titleKo'] as String,
        times = _int(j['times'])!,
        firstAt = _time(j['firstAt'])!,
        lastAt = _time(j['lastAt'])!;

  final String code, title;

  /// What goes into the Korean document.
  final String titleKo;
  final int times;
  final DateTime firstAt, lastAt;
}

enum FaultStep {
  needRepair('NEED_REPAIR'), inRepair('IN_REPAIR'), watch('WATCH'), repairAgain('REPAIR_AGAIN'),
  notify('NOTIFY'), canApply('CAN_APPLY'), warrantyOnly('WARRANTY_ONLY'), closed('CLOSED');

  const FaultStep(this.wire);
  final String wire;
}

class Repair {
  const Repair(this.requestedOn, [this.finishedOn, this.recurredOn]);
  Repair.fromJson(Json j) : this(_day(j['requestedOn'])!, _day(j['finishedOn']), _day(j['recurredOn']));

  final DateTime requestedOn;
  final DateTime? finishedOn, recurredOn;

  Json toJson() => {
        'requestedOn': dayParam(requestedOn),
        'finishedOn': finishedOn == null ? null : dayParam(finishedOn!),
        'recurredOn': recurredOn == null ? null : dayParam(recurredOn!),
      };
}

class Fault {
  Fault.fromJson(Json j)
      : id = j['id'] as String,
        title = j['title'] as String,
        alertCode = j['alertCode'] as String?,
        serious = j['serious'] == true,
        startedOn = _day(j['startedOn'])!,
        notifiedOn = _day(j['notifiedOn']),
        closed = j['closed'] == true,
        repairs = _list(j['repairs'], Repair.fromJson),
        step = FaultStep.values.firstWhere((s) => s.wire == j['step'], orElse: () => FaultStep.warrantyOnly),
        repairCount = _int(j['repairCount']) ?? 0,
        repairDays = _int(j['repairDays']) ?? 0,
        repairsNeeded = _int(j['repairsNeeded']) ?? 0,
        applyBy = _day(j['applyBy']);

  final String id, title;
  final String? alertCode;

  /// It concerns driving, steering or braking, where fewer repairs are enough.
  final bool serious;
  final DateTime startedOn;
  final DateTime? notifiedOn;
  final bool closed;
  final List<Repair> repairs;
  final FaultStep step;
  final int repairCount, repairDays, repairsNeeded;
  final DateTime? applyBy;

  /// What the server stores; the rest it works out.
  Json toJson() => {
        'title': title, 'alertCode': alertCode, 'serious': serious, 'startedOn': dayParam(startedOn),
        'notifiedOn': notifiedOn == null ? null : dayParam(notifiedOn!), 'closed': closed,
        'repairs': [for (final r in repairs) r.toJson()],
      };
}

class LocationConsent {
  LocationConsent.fromJson(Json j)
      : status = j['status'] as String,
        changedAt = _time(j['changedAt']);

  /// 'NONE', 'AGREED' or 'PAUSED'.
  final String status;
  final DateTime? changedAt;

  bool get off => status == 'NONE';
  bool get agreed => status == 'AGREED';
}

/// The hours in which the car's location was received or used for one purpose. It never says where.
class LocationUse {
  LocationUse.fromJson(Json j)
      : kind = j['kind'] as String,
        vehicleId = j['vehicleId'] as String,
        vehicleName = j['vehicleName'] as String?,
        recipient = j['recipient'] as String?,
        spans = [(_time(j['firstAt'])!, _time(j['lastAt'])!)];
  LocationUse._(LocationUse of, this.spans)
      : kind = of.kind, vehicleId = of.vehicleId, vehicleName = of.vehicleName, recipient = of.recipient;

  final String kind;
  final String vehicleId;
  final String? vehicleName;
  final String? recipient;
  final List<(DateTime, DateTime)> spans;

  String get title => switch (kind) {
        'COLLECT' => tr.useCollect,
        'CHARGE_COST' => tr.useCost,
        'ALERT' => tr.useAlert,
        'AUTOMATION' => tr.useAutomation,
        'WEATHER' => tr.useWeather,
        _ => tr.useView,
      };

  String get times => [
        for (final (first, last) in spans) clock(first) == clock(last) ? clock(first) : tr.fromTo(from: clock(first), to: clock(last)),
      ].join('\n');

  /// Newest day first. The server keeps one row per hour; hours that follow each other become one span.
  static List<(String, List<LocationUse>)> byDay(List<LocationUse> uses, DateTime now) {
    final days = <String, Map<String, LocationUse>>{};
    for (final use in uses) {
      final (first, last) = use.spans.single;
      final rows = days.putIfAbsent(day(first, now), () => {});
      final key = '${use.vehicleId} ${use.kind}';
      final spans = [...?rows[key]?.spans];
      // Rows arrive newest first, so a new one can only join the span added last.
      if (spans.isNotEmpty && spans.last.$1.difference(last) <= const Duration(minutes: 30)) {
        spans.last = (first, spans.last.$2);
      } else {
        spans.add((first, last));
      }
      rows[key] = LocationUse._(use, spans);
    }
    return [for (final e in days.entries) (e.key, e.value.values.toList())];
  }
}

Place? placeAt(List<Place> places, GeoPoint? point) {
  if (point == null) return null;
  for (final place in places) {
    if (place.point.metersTo(point) <= place.radiusMeters) return place;
  }
  return null;
}

class BatteryHealth {
  BatteryHealth.fromJson(Json j)
      : sohPercent = _num((j['latest'] as Json?)?['sohPercent']),
        odometerKm = _num((j['latest'] as Json?)?['odometerKm']),
        percentile = _num((j['latest'] as Json?)?['peerPercentile']),
        trend = [
          for (final p in (j['series'] as List? ?? const []))
            (km: _num(p['odometerKm']) ?? 0, soh: _num(p['sohPercent']) ?? 0),
        ];
  final double? sohPercent;
  final double? odometerKm;
  final double? percentile;
  final List<({double km, double soh})> trend;
}

class AlertItem {
  AlertItem.fromJson(Json j)
      : id = j['id'] as String,
        type = j['type'] as String,
        severity = j['severity'] as String,
        title = j['title'] as String,
        body = j['body'] as String,
        guide = j['guide'] as String?,
        isRead = j['isRead'] == true,
        createdAt = _time(j['createdAt'])!;
  final String id;
  final String type;
  final String severity;
  final String title;
  final String body;
  final String? guide;
  final bool isRead;
  final DateTime createdAt;
}

class AutomationRule {
  AutomationRule.fromJson(Json j)
      : id = j['id'] as String,
        name = j['name'] as String,
        enabled = j['is_enabled'] == true,
        triggerType = j['trigger_type'] as String,
        trigger = (j['trigger_config'] as Map).cast<String, dynamic>(),
        conditions = [for (final c in j['conditions'] as List) (c as Map).cast<String, dynamic>()];
  final String id;
  final String name;
  final bool enabled;
  final String triggerType;
  final Json trigger;
  final List<Json> conditions;
}

class TempKey {
  TempKey.fromJson(Json j)
      : id = j['id'] as String,
        label = j['label'] as String?,
        expiresAt = _time(j['expires_at'])!,
        revoked = j['revoked_at'] != null,
        shareUrl = j['shareUrl'] as String?;
  final String id;
  final String? label;
  final DateTime expiresAt;
  final bool revoked;

  /// Only in the answer that created the key. The server keeps a hash, so it cannot be shown again.
  final String? shareUrl;

  bool activeAt(DateTime now) => !revoked && expiresAt.isAfter(now);
}

class NavTarget {
  NavTarget.fromJson(Json j)
      : name = (j['destination'] as Json)['name'] as String?,
        address = (j['destination'] as Json)['address'] as String?,
        accepted = (j['dispatch'] as Json?)?['accepted'] == true,
        reason = (j['dispatch'] as Json?)?['reason'] as String?;
  final String? name;
  final String? address;
  final bool accepted;
  final String? reason;
}

class NotificationPreferences {
  const NotificationPreferences(this.types, this.quietHours);
  NotificationPreferences.fromJson(Json j)
      : types = (j['types'] as Map? ?? const {}).cast<String, bool>(),
        quietHours = j['quietHours'] == null
            ? null
            : (start: j['quietHours']['start'] as String, end: j['quietHours']['end'] as String);
  final Map<String, bool> types;
  final ({String start, String end})? quietHours;

  bool wants(String type) => types[type] ?? true;

  Json toJson() => {
        'types': types,
        'quietHours': quietHours == null ? null : {'start': quietHours!.start, 'end': quietHours!.end},
      };
}
