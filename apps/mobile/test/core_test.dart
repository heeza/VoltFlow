import 'package:flutter_test/flutter_test.dart';
import 'package:voltflow/core/format.dart';
import 'package:voltflow/core/models.dart';
import 'package:voltflow/widgets/common.dart';

import 'support.dart';

void main() {
  test('dates are Korean, whatever the phone is set to', () {
    expect(dayAndClock(DateTime.utc(2026, 12, 22, 15, 5), now), '오늘 새벽 12:05');
    expect(dayAndClock(DateTime.utc(2026, 12, 22, 14, 59), now), '어제 밤 11:59');
    expect(day(DateTime.utc(2026, 12, 14, 3), now), '12월 14일');
    expect(clock(DateTime.utc(2026, 12, 23, 3)), '낮 12:00');
  });

  test('months start at Korean midnight and roll over the year', () {
    expect(Month.of(DateTime.utc(2026, 12, 31, 15)), const Month(2027, 1));
    expect(const Month(2027, 1).previous.param, '2026-12');
    expect(const Month(2026, 12).next.start, DateTime.utc(2026, 12, 31, 15));
  });

  test('numbers and time left', () {
    expect([won(0), won(999), won(38705), thousands(-1234567)], ['0원', '999원', '38,705원', '-1,234,567']);
    expect(left(now.add(const Duration(minutes: 59, seconds: 1)), now), '1시간 남음');
    expect(left(now.add(const Duration(hours: 26)), now), '1일 2시간 남음');
    expect([ago(now, now), ago(now.subtract(const Duration(minutes: 190)), now)], ['방금', '3시간 전']);
  });

  test('a parked car that went quiet is asleep; a driving or charging one is not', () {
    bool asleep(String state, Duration quiet) => VehicleState.fromJson({'state': state, 'lastSeenAt': at(quiet)}).asleepAt(now);
    expect(asleep('ONLINE_IDLE', const Duration(minutes: 14)), isFalse);
    expect(asleep('ONLINE_IDLE', const Duration(minutes: 16)), isTrue);
    expect(asleep('CHARGING', const Duration(hours: 2)), isFalse);
    expect(asleep('DRIVING', const Duration(hours: 2)), isFalse);
    expect(asleep('ASLEEP', Duration.zero), isTrue);
  });

  test('a saved place matches only inside its radius', () {
    final home = Place.fromJson({'id': '1', 'name': '집', 'locationType': 'HOME', 'lat': 37.3, 'lng': 127.06, 'radiusMeters': 150});
    expect(placeAt([home], const GeoPoint(37.3010, 127.06)), home);
    expect(placeAt([home], const GeoPoint(37.3020, 127.06)), isNull);
    expect(placeAt([home], null), isNull);
  });

  test('Korean words stay whole, and spaces still allow a line break', () {
    expect(keepWords('글을 붙여 넣으세요.'), '글\u2060을 붙\u2060여 넣\u2060으\u2060세\u2060요\u2060.');
    expect(keepWords('VoltFlow key'), 'VoltFlow key');
  });
}
