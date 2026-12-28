import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' show BottomSheet, Slider, Switch, TextField;
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/core/messages.dart';
import 'package:voltflow/core/models.dart';
import 'package:voltflow/features/controls/controls.dart';
import 'package:voltflow/features/controls/more_tab.dart' show secondsToTwo;
import 'package:voltflow/features/controls/parts.dart';
import 'package:voltflow/widgets/common.dart' show keepWords;

import 'support.dart';

const _car = {
  'car': {'type': 'modely', 'sunroof': false, 'homelink': {'count': 0, 'nearby': false}},
  'doors': {'windowsOpen': false, 'chargePortOpen': false},
  'climate': {
    'on': false, 'driverTemp': 22, 'passengerTemp': 21, 'defrost': false, 'keeper': 'off', 'bioweapon': null, 'overheat': 'off', 'overheatFan': true,
    'overheatTemp': 2, 'wheel': false, 'heaters': {'0': 0, '1': 2, '2': 0, '5': 0}, 'coolers': {'1': 0}, 'auto': {'1': false},
  },
  'charge': {
    'state': 'Stopped', 'limit': 80, 'amps': 16, 'ampsMax': 32,
    'schedules': [{'id': 9, 'days': 127, 'oneTime': false, 'enabled': true, 'start': 1380, 'end': 420}], 'preconditions': <Json>[],
  },
  'security': {
    'sentry': true, 'valet': false, 'valetNeedsPin': true,
    'speedLimit': {'active': false, 'pinSet': false, 'mph': 68.35, 'minMph': 50, 'maxMph': 120}, 'parental': {'active': false, 'pinSet': false},
  },
  'software': {'status': 'available', 'version': '2026.44.3', 'minutes': 25},
  'media': {'playing': true, 'title': 'Vexations', 'artist': 'Satie'},
  'name': '흰둥이',
};

Finder inSheet(Finder what) => find.descendant(of: find.byType(BottomSheet), matching: what);

void main() {
  setUpAll(loadAppFont);

  Future<FakeServer> open(WidgetTester tester, String tab, {Json state = const {}, Object? answer, List<Json> places = const []}) async {
    final server = FakeServer({
      ...garage(state: state),
      'GET /locations': (_) => ok(places),
      'GET /vehicles/car/controls': (_) => ok(answer ?? {'read': true, 'controls': _car}),
      for (final command in [
        'climate_on', 'set_temps', 'seat_heater', 'seat_cooler', 'climate_keeper', 'windows_vent', 'charge_limit', 'charge_schedule_add',
        'charge_schedule_remove', 'valet_on', 'speed_limit_set', 'speed_limit_on', 'software_install', 'remote_start', 'media_next', 'unlock',
      ])
        'POST /vehicles/car/commands/$command': (_) => ok({'status': 'EXECUTED'}),
    });
    await pumpApp(tester, server, size: const Size(390, 2400));
    await tester.tap(find.text('전체 제어'));
    await tester.pumpAndSettle();
    await tester.tap(find.text(tab).first);
    await tester.pumpAndSettle();
    return server;
  }

  Future<void> tap(WidgetTester tester, Finder what) async {
    await tester.tap(what);
    await tester.pumpAndSettle();
  }

  List<Json> sent(FakeServer server) => [
        for (final c in server.calls)
          if (c.path.contains('/commands/')) {c.path.split('/').last: (c.body as Json)['params']},
      ];

  Finder inPanel(String title, Finder what) => find.descendant(of: find.ancestor(of: find.text(title), matching: find.byType(Panel)).first, matching: what);

  testWidgets('the car is read once for all tabs, and again only when asked', (tester) async {
    final server = await open(tester, '공조');
    await tap(tester, find.text('충전').first);
    await tap(tester, find.text('문').first);
    expect(server.to('GET /vehicles/car/controls'), hasLength(1));
    expect(find.text(keepWords('저녁 6:00에 차에서 확인')), findsOneWidget);
    await tap(tester, find.text('다시 확인'));
    expect(server.to('GET /vehicles/car/controls'), hasLength(2));
  });

  testWidgets('a sleeping car is not asked, and its reading follows the first command that woke it', (tester) async {
    final server = await open(tester, '문', state: {'state': 'ASLEEP'});
    expect(server.to('GET /vehicles/car/controls'), isEmpty);
    expect(find.textContaining(keepWords('차가 자고 있어')), findsOneWidget);
    expect(find.text('다시 확인'), findsNothing);
    await tap(tester, find.text('살짝 열기'));
    expect(sent(server), isEmpty);
    await tap(tester, find.text('깨워서 적용하기'));
    expect(sent(server), [{'windows_vent': <String, dynamic>{}}]);
    expect(server.to('GET /vehicles/car/controls'), hasLength(1));
  });

  testWidgets('what the car has not told is never shown as if it had', (tester) async {
    final server = await open(tester, '공조', state: {'state': 'ASLEEP'});
    expect(find.text('21°'), findsNothing);
    expect(find.bySemanticsLabel('운전석, 모름'), findsOneWidget);
    expect(find.text('이 온도로 켜기'), findsNothing);
    // The first press begins somewhere sensible, and stands for both sides.
    final plus = find.descendant(of: find.byType(NumberStepper).first, matching: find.byType(CustomPaint)).last;
    await tap(tester, plus);
    expect(find.text('21°'), findsNWidgets(2));
    expect(find.text('이 온도로 켜기'), findsOneWidget);
    await tap(tester, find.text('충전').first);
    for (final guess in ['80%', '32 A']) {
      expect(find.text(guess), findsNothing);
    }
    expect(find.text('바꾸기'), findsNothing);
    await tester.drag(find.byType(Slider).first, const Offset(400, 0));
    await tester.pumpAndSettle();
    expect(find.text('100%'), findsOneWidget);
    expect(find.text('바꾸기'), findsOneWidget);
    await tap(tester, find.text('보안'));
    expect(find.text('110 km/h'), findsNothing);
    await tap(tester, find.text('미디어'));
    expect(find.text('재생 중인 곡이 없습니다'), findsNothing);
    expect(find.text('모름'), findsOneWidget);
    expect(sent(server), isEmpty);
  });

  testWidgets('the climate of a car that has told nothing goes on at its own temperature', (tester) async {
    final server = await open(tester, '공조', answer: {'read': false, 'reason': 'read_limit_reached'});
    await tap(tester, inPanel(keepWords('실내 온도'), find.text('켜기')));
    expect(sent(server), [{'climate_on': <String, dynamic>{}}]);
  });

  testWidgets('a used-up reading allowance leaves the controls in use', (tester) async {
    final server = await open(tester, '충전', answer: {'read': false, 'reason': 'read_limit_reached'});
    expect(find.textContaining(keepWords('확인할 수 있는 횟수를 모두')), findsOneWidget);
    expect(find.text('충전 시작'), findsOneWidget);
    expect(server.calls.where((c) => c.path.contains('/commands/')), isEmpty);
  });

  testWidgets('a seat gets its number and level, with the climate on first', (tester) async {
    final server = await open(tester, '공조');
    await tap(tester, find.bySemanticsLabel('운전석, 꺼짐'));
    await tap(tester, inSheet(find.text('3')).first);
    expect(sent(server), [{'climate_on': <String, dynamic>{}}, {'seat_heater': {'seat_position': 0, 'level': 3}}]);
    expect(find.bySemanticsLabel('운전석, 열선 3'), findsOneWidget);
    // It is on now, so once is enough. Cooling counts seats and levels from 1.
    await tap(tester, find.bySemanticsLabel('운전석, 열선 3'));
    await tap(tester, inSheet(find.text('2')).last);
    expect(sent(server).last, {'seat_cooler': {'seat_position': 1, 'seat_cooler_level': 3}});
    expect(sent(server), hasLength(3));
  });

  testWidgets('each side has its own temperature', (tester) async {
    final server = await open(tester, '공조');
    final plus = find.descendant(of: find.byType(NumberStepper).first, matching: find.byType(CustomPaint)).last;
    await tap(tester, plus);
    expect(find.text('22.5°'), findsOneWidget);
    await tap(tester, find.text('이 온도로 켜기'));
    expect(sent(server), [{'climate_on': <String, dynamic>{}}, {'set_temps': {'driver_temp': 22.5, 'passenger_temp': 21.0}}]);
  });

  testWidgets('dog mode goes out as the number the car knows', (tester) async {
    final server = await open(tester, '공조');
    await tap(tester, find.text('반려동물'));
    expect(sent(server), [{'climate_keeper': {'climate_keeper_mode': 2}}]);
  });

  testWidgets('a charging schedule is made for a saved place and one can be deleted', (tester) async {
    final server = await open(tester, '충전', places: [
      {'id': 'h', 'name': '우리 집', 'locationType': 'HOME', 'lat': 37.3, 'lng': 127.06},
    ]);
    await tap(tester, find.text('예약 추가').first);
    await tap(tester, find.text('토'));
    await tap(tester, find.text('적용하기'));
    expect(sent(server).single, {
      'charge_schedule_add': {
        'lat': 37.3, 'lon': 127.06, 'days_of_week': 'Mon,Tues,Wed,Thurs,Fri,Sat', 'one_time': false,
        'start_enabled': true, 'start_time': 1380, 'end_enabled': false,
      },
    });
    // Its number comes from the car.
    expect(server.to('GET /vehicles/car/controls'), hasLength(2));
    await tap(tester, find.text('지우기'));
    expect(sent(server).last, {'charge_schedule_remove': {'schedule_id': 9}});
    expect(find.text('매일 밤 11:00'), findsNothing);
  });

  testWidgets('a schedule for once names the next day it can happen', (tester) async {
    final server = await open(tester, '충전', state: {'location': {'lat': 37.4, 'lng': 127.1}});
    await tap(tester, find.text('예약 추가').first);
    await tap(tester, find.text('한 번만'));
    await tap(tester, find.text('적용하기'));
    // Wednesday, six in the evening: eleven at night is still today.
    expect((sent(server).single['charge_schedule_add'] as Json)['days_of_week'], 'Wed');
    expect((sent(server).single['charge_schedule_add'] as Json)['one_time'], true);
  });

  testWidgets('valet mode asks for a PIN and names it as the car expects', (tester) async {
    final server = await open(tester, '보안');
    await tap(tester, inPanel('발렛 모드', find.byType(Switch)));
    expect(sent(server), isEmpty);
    await tester.enterText(find.byType(TextField), '12a34');
    await tester.pump();
    await tap(tester, find.text('적용하기'));
    expect(sent(server), [{'valet_on': {'password': '1234'}}]);
    expect(tester.widget<Switch>(inPanel('발렛 모드', find.byType(Switch))).value, isTrue);
  });

  testWidgets('the speed limit is shown in kilometres and sent in miles', (tester) async {
    final server = await open(tester, '보안');
    expect(find.text('110 km/h'), findsOneWidget);
    await tester.drag(inPanel('속도 제한', find.byType(Slider)), const Offset(400, 0));
    await tester.pumpAndSettle();
    expect(find.text('190 km/h'), findsOneWidget);
    await tap(tester, find.text('바꾸기'));
    expect(sent(server), [{'speed_limit_set': {'limit_mph': 118.06}}]);
  });

  testWidgets('an update is installed only after a yes, or at two at night', (tester) async {
    final server = await open(tester, '미디어');
    await tap(tester, find.text('지금 설치'));
    expect(sent(server), isEmpty);
    await tap(tester, find.text('취소'));
    await tap(tester, find.text('새벽 2시에 설치'));
    expect(sent(server), [{'software_install': {'offset_sec': 8 * 3600}}]);
    expect(find.text('설치 예약 취소'), findsOneWidget);
  });

  testWidgets('driving without a key is confirmed first', (tester) async {
    final server = await open(tester, '문');
    await tap(tester, find.text(keepWords('키 없이 운전')));
    expect(sent(server), isEmpty);
    await tap(tester, find.text('켜기'));
    expect(sent(server), [{'remote_start': <String, dynamic>{}}]);
  });

  test('two at night is never more than a day away', () {
    expect(secondsToTwo(DateTime.utc(2026, 12, 23, 17)), 86400);
    expect(secondsToTwo(DateTime.utc(2026, 12, 23, 16, 59)), 60);
  });

  test('what a command changes leaves the rest of the car as it was', () {
    const before = Controls(_car);
    final after = before.after(changesOf('seat_heater', {'seat_position': 1, 'level': 0}, before));
    expect(after.heaters, {0: 0, 1: 0, 2: 0, 5: 0});
    expect(before.heaters[1], 2);
    expect(after.limit, 80);
  });

  test("the car's own reasons are told in plain words", () {
    String text(String reason) => commandFailure(CommandResult.refused(reason));
    expect(text('already_set'), '이미 그렇게 되어 있습니다.');
    expect(text('is_charging'), '이미 그렇게 되어 있습니다.');
    expect(text('user_not_present'), '차에 사람이 타고 있을 때만 됩니다.');
    expect(text('disconnected'), '충전기를 먼저 꽂아 주세요.');
    expect(text('invalid pin'), contains('비밀번호'));
  });
}
