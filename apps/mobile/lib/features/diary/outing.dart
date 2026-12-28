import 'dart:math' as math;

import '../../core/format.dart';
import '../../core/models.dart' hide Page;

/// One stretch of road without a stop worth showing.
class Leg {
  Leg(this.drives);
  final List<Drive> drives;

  DateTime get start => drives.first.startedAt;
  DateTime get end => driveEnd(drives.last);
  double? get km => _sum(drives.map((d) => d.distanceKm));

  /// On the road, without the waits between drives that were joined.
  double get minutes => _sum(drives.map((d) => d.durationMin)) ?? 0;
  int? get percent => _sum(drives.map((d) => d.percentUsed?.toDouble()))?.round();

  static double? _sum(Iterable<double?> all) => all.nonNulls.isEmpty ? null : all.nonNulls.fold<double>(0, (a, b) => a + b);
}

/// Where the car stood after a leg.
class Stop {
  Stop(this.leg, this.until, this.place);
  final Leg leg;

  /// Null while the car still stands there.
  final DateTime? until;

  /// A place that the owner has saved.
  final Place? place;

  /// Notes and photos hang on the drive that ended here: it stays the same when more drives are loaded.
  String get id => leg.drives.last.id;
  GeoPoint? get point => leg.drives.last.end;
  DateTime get from => leg.end;
  bool get atHome => place?.type == 'HOME';
}

/// From leaving to coming back: a day out, or several days when the car spent the nights elsewhere.
class Outing {
  Outing(this.stops, this.base);
  final List<Stop> stops;

  /// Where it began.
  final Place? base;

  String get id => stops.first.leg.drives.first.id;
  DateTime get start => stops.first.leg.start;
  DateTime get end => stops.last.from;

  /// Without a saved home, coming back to where it began counts.
  bool get cameHome {
    final from = stops.first.leg.drives.first.start, to = stops.last.point;
    return stops.last.atHome || stops.last.place == null && from != null && to != null && to.metersTo(from) < 200;
  }

  /// The stops that get a bay. Coming home ends the road instead.
  List<Stop> get visits => cameHome ? stops.sublist(0, stops.length - 1) : stops;
  Iterable<Drive> get drives => stops.expand((s) => s.leg.drives);
  double get km => stops.fold(0, (sum, s) => sum + (s.leg.km ?? 0));
  int get days => koreanDay(end) - koreanDay(start) + 1;

  /// Only the way between home and work, or out and back without a stop.
  bool get routine => drives.isNotEmpty && visits.every((s) => s.place?.type == 'WORK' || s.atHome);

  /// How far away the farthest stop is.
  Stop? get farthest {
    final from = stops.first.leg.drives.first.start;
    if (from == null) return null;
    Stop? best;
    for (final s in visits) {
      if (s.point != null && (best == null || s.point!.metersTo(from) > best.point!.metersTo(from))) best = s;
    }
    return best;
  }

  /// A trip leaves the neighbourhood; everything else is daily life.
  bool get trip {
    final from = stops.first.leg.drives.first.start, far = farthest?.point;
    return days > 2 || from != null && far != null && far.metersTo(from) > tripMeters;
  }
}

const tripMeters = 50000.0;

/// Shorter waits are red lights of a kind: they get no bay of their own unless something is kept there.
const _shortStop = Duration(minutes: 10);

/// Photos taken while parking or while walking back to the car belong to the stop too.
const _slack = Duration(minutes: 5);

DateTime driveEnd(Drive d) => d.startedAt.add(Duration(seconds: ((d.durationMin ?? 0) * 60).round()));
int koreanDay(DateTime time) => kst(time).millisecondsSinceEpoch ~/ Duration.millisecondsPerDay;

/// Cuts the drives into outings, newest first. [kept] tells which stops hold a photo or a note.
List<Outing> outingsOf(Iterable<Drive> drives, List<Place> places, {bool Function(String driveId)? kept}) {
  // A drive that is still going on has no length yet.
  final all = {for (final d in drives) if (d.durationMin != null) d.id: d}.values.toList()..sort((a, b) => a.startedAt.compareTo(b.startedAt));
  final home = places.where((p) => p.type == 'HOME').firstOrNull;
  final groups = <List<Drive>>[];
  for (final d in all) {
    final last = groups.lastOrNull?.last;
    if (last == null || !_goesOn(groups.last, d, last, places, home)) {
      groups.add([d]);
    } else {
      groups.last.add(d);
    }
  }
  final out = <Outing>[];
  for (final (i, group) in groups.indexed) {
    final next = i + 1 < groups.length ? groups[i + 1].first : null;
    out.add(_outing(group, next, places, kept ?? (_) => false));
  }
  return out.reversed.toList();
}

bool _goesOn(List<Drive> group, Drive next, Drive last, List<Place> places, Place? home) {
  if (koreanDay(next.startedAt) == koreanDay(group.last.startedAt)) return true;
  final end = last.end, first = group.first.start;
  // Without a location only the calendar is left.
  if (end == null) return false;
  final base = home?.point ?? first;
  if (base == null || end.metersTo(base) < 300 || placeAt(places, end)?.type == 'HOME') return false;
  // After midnight, on the way back from the evening before.
  if (kst(next.startedAt).hour < 4 && next.startedAt.difference(driveEnd(last)) < const Duration(hours: 6)) return true;
  // The car slept far from home, so the trip goes on. A car that has moved away for good must not make one endless trip.
  return end.metersTo(base) > 30000 && koreanDay(next.startedAt) - koreanDay(group.first.startedAt) < 14;
}

Outing _outing(List<Drive> group, Drive? next, List<Place> places, bool Function(String) kept) {
  final stops = <Stop>[];
  var leg = <Drive>[];
  for (final (i, d) in group.indexed) {
    leg.add(d);
    final after = i + 1 < group.length ? group[i + 1] : null, place = placeAt(places, d.end);
    if (after != null && place == null && !kept(d.id) && after.startedAt.difference(driveEnd(d)) < _shortStop) continue;
    stops.add(Stop(Leg(leg), (after ?? next)?.startedAt, place));
    leg = [];
  }
  return Outing(stops, placeAt(places, group.first.start));
}

/// The stop a photo belongs to, by the time it was taken. Null before the outing and after coming home.
Stop? stopAt(Outing outing, DateTime taken, DateTime now) {
  if (taken.isBefore(outing.start)) return null;
  final visits = outing.visits;
  for (final (i, s) in visits.indexed) {
    // Taken from the passenger's seat: the nearer end of the drive.
    if (taken.isBefore(s.from)) {
      if (i == 0) return s;
      final left = visits[i - 1].until ?? s.leg.start;
      return taken.difference(left) < s.from.difference(taken) ? visits[i - 1] : s;
    }
    if (!taken.isAfter((s.until ?? now).add(_slack))) return s;
  }
  // On the last drive home.
  return visits.isNotEmpty && outing.cameHome && taken.isBefore(outing.end) ? visits.last : null;
}

/// The light outside, from how high the sun stood at that place and time.
enum Sky {
  night(0xFF0F1719, true),
  before(0xFF1C2A3B, true),
  sunrise(0xFFF2C08C, false),
  morning(0xFFE9E6DA, false),
  noon(0xFFE4E9E7, false),
  after(0xFFEFDCAE, false),
  dusk(0xFF4B3A5E, true);

  const Sky(this.color, this.dark);
  final int color;

  /// Light letters and headlights.
  final bool dark;

  static Sky at(DateTime time, GeoPoint? point) {
    final lat = point?.lat ?? 37.5, lng = point?.lng ?? 127.0;
    final now = sunHeight(time, lat, lng), rising = sunHeight(time.add(const Duration(minutes: 5)), lat, lng) > now;
    if (rising) {
      return switch (now) { < -12 => night, < -4 => before, < 7 => sunrise, < 24 => morning, _ => noon };
    }
    return switch (now) { < -7 => night, < 3 => dusk, < 16 => after, _ => noon };
  }
}

/// Degrees above the horizon, good to about half a degree.
double sunHeight(DateTime time, double lat, double lng) {
  const rad = math.pi / 180;
  final days = time.toUtc().difference(DateTime.utc(2000, 1, 1, 12)).inSeconds / 86400;
  final mean = (357.529 + .98560028 * days) * rad, long = 280.459 + .98564736 * days;
  final ecliptic = (long + 1.915 * math.sin(mean) + .02 * math.sin(2 * mean)) * rad, tilt = 23.439 * rad;
  final declination = math.asin(math.sin(tilt) * math.sin(ecliptic));
  final ascension = math.atan2(math.cos(tilt) * math.sin(ecliptic), math.cos(ecliptic));
  final hour = (280.46062 + 360.98564737 * days + lng) * rad - ascension;
  return math.asin(math.sin(lat * rad) * math.sin(declination) + math.cos(lat * rad) * math.cos(declination) * math.cos(hour)) / rad;
}
