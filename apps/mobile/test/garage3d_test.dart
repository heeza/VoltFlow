import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:voltflow/core/format.dart';
import 'package:voltflow/core/models.dart' hide Page;
import 'package:voltflow/core/providers.dart';
import 'package:voltflow/core/theme.dart';
import 'package:voltflow/features/car/car_screen.dart';
import 'package:voltflow/features/garage3d/garage_panes.dart';
import 'package:voltflow/widgets/common.dart' show keepWords;

import 'support.dart';

Charge charge(String id, String startedAt, {String type = 'AC_SLOW', double kwh = 30, double? price = 300, int? cost = 10000, String? place, int hours = 5}) =>
    Charge.fromJson({
      'chargeId': id, 'startedAt': startedAt, 'endedAt': DateTime.parse(startedAt).add(Duration(hours: hours)).toIso8601String(),
      'chargeType': type, 'energyAddedKwh': kwh, 'unitPriceKrw': price, 'totalCostKrw': cost, 'gasSavingsKrw': cost == null ? null : 8000,
      'locationName': place,
    });

VehicleState parked({int? level = 60, bool here = false}) => VehicleState.fromJson({
      'state': 'ONLINE_IDLE', 'batteryLevel': level, 'estRangeKm': 260,
      if (here) 'location': {'lat': 37.3, 'lng': 127.06},
    });

void main() {
  setUpAll(loadAppFont);
  const december = Month(2026, 12);

  group('the money on the floor', () {
    test('adds up settled charges of the month, by Korean day', () {
      final costs = MonthCosts.of([
        charge('late', '2026-12-10T14:00:00Z', cost: 4000),
        // 00:30 on the 1st in Korea, still November in UTC.
        charge('first', '2026-11-30T15:30:00Z', cost: 1000),
        charge('november', '2026-11-20T03:00:00Z'),
        charge('unsettled', '2026-12-05T03:00:00Z', cost: null),
      ], december, kst(now));
      expect(costs.days, 23);
      expect(costs.until(1).cost, 1000);
      expect(costs.until(9).count, 1);
      expect(costs.until(23), (count: 2, cost: 5000, gasoline: 21000, last: costs.charges.last));
    });

    test('names the span that has no charge', () {
      final today = DateTime.utc(2026, 12, 26);
      final now = MonthCosts.of(const [], const Month(2026, 12), today);
      expect(now.emptyText, '이번 달 충전 기록이 없습니다');
      expect(MonthCosts.of(const [], const Month(2026, 11), today).emptyText, '11월 충전 기록이 없습니다');
    });
    test('an earlier month runs to its last day', () {
      expect(MonthCosts.of(const [], const Month(2026, 11), kst(now)).days, 30);
    });
  });

  group('what a charge will cost', () {
    final home = Place.fromJson({'id': 'home', 'name': '우리 아파트', 'locationType': 'HOME', 'lat': 37.3, 'lng': 127.06});
    ChargePlan plan({int target = 80, VehicleState? state, double? capacity = 80, List<Charge>? charges}) => ChargePlan.of(
        target: target,
        state: state ?? parked(here: true),
        capacityKwh: capacity,
        places: [home],
        charges: charges ??
            [
              charge('fast', '2026-12-20T03:00:00Z', type: 'DC_FAST', price: 350),
              charge('home', '2026-12-18T12:00:00Z', price: 180, place: '우리 아파트'),
            ]);

    test('uses the last price and speed at the place where the car stands', () {
      // 20% of 80 kWh, a tenth lost on the way, at 180 won; 30 kWh took 5 hours last time.
      final p = plan();
      expect(p.here, isTrue);
      expect(p.cost, (16 / .9 * 180).round());
      expect(p.time, const Duration(minutes: 160));
    });

    test('elsewhere the latest charge counts, without a time for a fast one', () {
      final p = plan(state: parked());
      expect(p.cost, (16 / .95 * 350).round());
      expect(p.time, isNull);
    });

    test('says nothing it does not know', () {
      expect(plan(capacity: null).cost, isNull);
      expect(plan(charges: const []).cost, isNull);
      expect(plan(state: parked(level: null)).cost, isNull);
      expect(plan(state: parked(level: 85)).reached, isTrue);
    });
  });

  test('the notice names the one thing to do, a stopped connection first', () {
    Vehicle car({required bool paired}) => Vehicle.fromJson({'id': 'car', 'displayName': '모델 Y', 'virtualKeyPaired': paired, 'telemetryEnabled': paired});
    Subscription plan(String name, {bool trial = false, int days = 9}) => Subscription.fromJson({
          'plan': name, 'trial': trial, 'trialAvailable': false, 'stores': <String>[],
          'expires_at': name == 'FREE' ? null : now.add(Duration(days: days)).toIso8601String(),
        });
    expect(CarNotice.textFor(car(paired: false), plan('FREE'), now), contains('연결이 멈췄습니다'));
    expect(CarNotice.textFor(car(paired: false), plan('PRO'), now), contains('승인이 필요합니다'));
    expect(CarNotice.textFor(car(paired: true), plan('PRO', trial: true, days: 3), now), '무료 체험이 3일 남았습니다');
    expect(CarNotice.textFor(car(paired: true), plan('PRO', trial: true), now), isNull);
    expect(CarNotice.textFor(car(paired: true), plan('PRO', days: 2), now), isNull);
    final fault = Fault.fromJson({'id': 'f', 'title': '화면이 꺼짐', 'startedOn': '2026-10-01', 'step': 'NOTIFY'});
    expect(CarNotice.textFor(car(paired: true), plan('PRO', trial: true, days: 3), now, null, fault), contains('서면으로 알릴 때입니다'));
  });

  group('the limit of a charging bay', () {
    ChargingBay bay(Duration left, {String kind = 'SLOW', bool applies = true}) => ChargingBay.fromJson({
          'kind': kind, 'limitAt': now.add(left).toIso8601String(), 'placeId': 'home', 'placeName': '우리 아파트', 'limitApplies': applies,
          'since': now.add(left).subtract(Duration(hours: kind == 'FAST' ? 1 : 14)).toIso8601String(),
        });
    String? notice(ChargingBay b) => CarNotice.textFor(
        Vehicle.fromJson({'id': 'car', 'virtualKeyPaired': true, 'telemetryEnabled': true}), null, now, b);

    test('is told early on the charging view and pressed only near the end', () {
      expect(bay(const Duration(hours: 12, minutes: 30)).minutesLeft(now), 750);
      expect(bay(const Duration(hours: 12)).shownAt(now), isTrue);
      expect(notice(bay(const Duration(hours: 12))), isNull);
      expect(notice(bay(const Duration(hours: 1))), startsWith('오늘 저녁 7:00까지 차를 옮기세요'));
      expect(notice(bay(const Duration(minutes: 50), kind: 'FAST')), isNotNull);
      expect(notice(bay(-const Duration(minutes: 5))), contains('지났습니다'));
      expect(bay(-const Duration(minutes: 5)).minutesLeft(now), 0);
    });

    test('is silent where it does not apply, and once it is old', () {
      expect(notice(bay(const Duration(hours: 1), applies: false)), isNull);
      expect(notice(bay(-const Duration(hours: 7))), isNull);
    });
  });

  for (final width in const [320.0, 412.0]) {
    testWidgets('the panes fit a $width wide phone', (tester) async {
      tester.view
        ..physicalSize = Size(width, 800)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final charges = [charge('a', '2026-12-08T12:00:00Z', place: '이름이 아주 긴 우리 아파트 지하 주차장'), charge('b', '2026-12-19T12:00:00Z', type: 'DC_FAST', cost: 25000)];
      final costs = MonthCosts.of(charges, december, kst(now));
      final days = <int>[], targets = <int>[];
      Future<void> show(Widget pane) => tester.pumpWidget(ProviderScope(
            child: MaterialApp(
              theme: garageTheme(Garage.dark),
              home: Scaffold(body: SingleChildScrollView(padding: const EdgeInsets.all(22), child: pane)),
            ),
          ));

      await show(MoneyPane(charges: AsyncData(ChargesView(ChargeTotals.of(charges), charges)), costs: costs, day: 19, onDay: days.add));
      expect(find.text('25,000원'), findsNothing);
      expect(find.text('35,000원'), findsOneWidget);
      await tester.drag(find.text('1일'), const Offset(60, 0));
      expect(days, isNotEmpty);

      await show(ChargingPane(
          plan: const ChargePlan(target: 80, level: 60, unitPrice: 189, cost: 3000, time: Duration(minutes: 160)), charging: false, onTarget: targets.add, onSend: () {}));
      expect(find.text('80%까지 약 2시간 40분'), findsOneWidget);
      await tester.tap(find.text('90%'));
      expect(targets, [90]);

      await show(ChargingPane(
          plan: ChargePlan(target: 80, level: 60, basis: charges.first, unitPrice: 189, cost: 3000), charging: true, onTarget: targets.add, onSend: () {}, now: now,
          bay: ChargingBay.fromJson({'kind': 'SLOW', 'since': at(const Duration(hours: 1)), 'limitAt': at(-const Duration(hours: 13))})));
      expect(find.text('내일 아침 7:00까지 옮기세요'), findsOneWidget);
      expect(find.textContaining(keepWords('약 3,000원')), findsOneWidget);
    });
  }
}
