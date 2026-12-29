import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:voltflow/core/models.dart';
import 'package:voltflow/features/location/location_screen.dart';
import 'package:voltflow/widgets/common.dart';

import 'support.dart';

Finder prose(String text) => find.text(keepWords(text));

/// The consent API with a memory.
class ConsentServer {
  ConsentServer([this.status = 'NONE']);
  String status;
  int records = 0;

  Answer _answer() => ok({'status': status, 'changedAt': status == 'NONE' ? null : at(const Duration(hours: 9))});

  Map<String, Answer Function(Call)> get routes => {
        'GET /me/location-consent': (_) => _answer(),
        'PUT /me/location-consent': (call) {
          status = (call.body as Map)['status'] as String;
          return _answer();
        },
        'DELETE /me/location-consent': (_) {
          status = 'NONE';
          return _answer();
        },
        'GET /me/location-records': (call) {
          records++;
          Map<String, Object?> use(String kind, Duration first, Duration last, [String? to]) =>
              {'kind': kind, 'vehicleId': 'car', 'vehicleName': '모델 Y', 'firstAt': at(first), 'lastAt': at(last), 'source': 'Tesla', 'recipient': to};
          if (call.query['before'] != null) {
            return ok({'items': [use('CHARGE_COST', const Duration(days: 40), const Duration(days: 40))], 'nextCursor': null});
          }
          return ok({
            'items': [
              use('COLLECT', const Duration(minutes: 58), const Duration(minutes: 2)),
              use('COLLECT', const Duration(minutes: 100), const Duration(minutes: 61)),
              use('WEATHER', const Duration(hours: 10), const Duration(hours: 10), 'MET Norway'),
              use('COLLECT', const Duration(hours: 10, minutes: 40), const Duration(hours: 10, minutes: 5)),
              use('CHARGE_COST', const Duration(hours: 20), const Duration(hours: 20)),
            ],
            'nextCursor': '2026-12-20T00:00:00.000Z',
          });
        },
      };
}

void main() {
  setUpAll(loadAppFont);

  Future<void> openSettings(WidgetTester tester) async {
    await tester.tap(find.text('모델 Y'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('설정'));
    await tester.pumpAndSettle();
  }

  testWidgets('the location question comes before the first car, and saying no still connects', (tester) async {
    final consent = ConsentServer();
    var opened = 0;
    final server = FakeServer(garage(more: {
      ...consent.routes,
      'GET /vehicles': (_) => ok([]),
      'GET /auth/tesla/authorize': (_) {
        opened++;
        // Each time the question is shown, the app first asks whether this account may connect.
        return opened < 3 ? ok({'authorizationUrl': 'https://auth.tesla.com/test'}) : refuse(503, 'tesla_client_not_configured');
      },
    }));
    await pumpApp(tester, server);
    await tester.tap(find.text('테슬라 계정 연결하기'));
    await tester.pumpAndSettle();
    expect(find.byType(LocationScreen), findsOneWidget);
    expect(opened, 1);

    // Going back is no answer.
    await tester.tap(find.byTooltip('뒤로'));
    await tester.pumpAndSettle();
    expect(opened, 1);

    await tester.tap(find.text('테슬라 계정 연결하기'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('위치 없이 쓰기'));
    await tester.pumpAndSettle();
    expect(opened, 3);
    expect(consent.status, 'NONE');

    // Asked once.
    await tester.tap(find.text('테슬라 계정 연결하기'));
    await tester.pumpAndSettle();
    expect(find.byType(LocationScreen), findsNothing);
    expect(opened, 4);
  });

  testWidgets('an account that may not connect is told so and is not asked for its location', (tester) async {
    final consent = ConsentServer();
    await pumpApp(tester, FakeServer(garage(more: {
      ...consent.routes,
      'GET /vehicles': (_) => ok([]),
      'GET /auth/tesla/authorize': (_) => refuse(403, 'tesla_connect_closed'),
    })));
    await tester.tap(find.text('테슬라 계정 연결하기'));
    await tester.pumpAndSettle();
    expect(find.byType(LocationScreen), findsNothing);
    expect(find.textContaining('지금은 정해진 계정만'), findsOneWidget);
    expect(consent.status, 'NONE');
  });

  testWidgets('agrees, pauses, resumes and withdraws from settings', (tester) async {
    final consent = ConsentServer();
    await pumpApp(tester, FakeServer(garage(more: {
      ...consent.routes,
      'GET /notification-preferences': (_) => ok({'types': <String, bool>{}, 'quietHours': null}),
    })));
    await openSettings(tester);
    await tester.scrollUntilVisible(find.text('기록하지 않음'), 200, scrollable: find.byType(Scrollable).last);
    await tester.tap(find.text('기록하지 않음'));
    await tester.pumpAndSettle();
    expect(find.text('위치 없이 쓰기'), findsNothing);
    expect(prose('가족처럼 이 차를 함께 운전하는 사람이 있다면, 위치가 기록된다고 알리고 동의를 받은 뒤 켜 주세요.'), findsOneWidget);
    await tester.tap(find.text('동의하고 위치 기록하기'));
    await tester.pumpAndSettle();
    expect(consent.status, 'AGREED');
    expect(prose('차의 위치를\n기록하고 있습니다'), findsOneWidget);

    await tester.tap(find.text('잠시 멈추기'));
    await tester.pumpAndSettle();
    expect(consent.status, 'PAUSED');
    await tester.tap(find.text('다시 기록하기'));
    await tester.pumpAndSettle();
    expect(consent.status, 'AGREED');

    await tester.tap(find.text('동의 거두고 위치 지우기'));
    await tester.pumpAndSettle();
    expect(consent.status, 'AGREED');
    await tester.tap(find.widgetWithText(BigButton, '동의 거두고 위치 지우기'));
    await tester.pumpAndSettle();
    expect(consent.status, 'NONE');
    expect(find.text('동의하고 위치 기록하기'), findsOneWidget);
  });

  testWidgets('shows when the location was used and by whom, and loads older records', (tester) async {
    final consent = ConsentServer('AGREED');
    await pumpApp(tester, FakeServer(garage(more: {
      ...consent.routes,
      'GET /notification-preferences': (_) => ok({'types': <String, bool>{}, 'quietHours': null}),
    })));
    await openSettings(tester);
    await tester.scrollUntilVisible(find.text('기록하는 중'), 200, scrollable: find.byType(Scrollable).last);
    await tester.tap(find.text('기록하는 중'));
    await tester.pumpAndSettle();
    expect(prose('낮 4:20부터 저녁 5:58까지\n아침 7:20부터 아침 7:55까지'), findsOneWidget);
    expect(prose('MET Norway에 1km쯤으로 뭉갠 위치를 보냄\n아침 8:00'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('이전 기록 보기'), 200, scrollable: find.byType(Scrollable).last);
    await tester.tap(find.text('이전 기록 보기'));
    await tester.pumpAndSettle();
    expect(find.text('11월 13일'), findsOneWidget);
    expect(find.text('이전 기록 보기'), findsNothing);
  });

  test('hours in a row become one span, a gap starts a new one', () {
    LocationUse use(int first, int last) => LocationUse.fromJson({
          'kind': 'COLLECT', 'vehicleId': 'car', 'firstAt': at(Duration(minutes: first)), 'lastAt': at(Duration(minutes: last)),
        });
    final day = LocationUse.byDay([use(50, 5), use(100, 62), use(400, 300)], now).single;
    expect(day.$1, '오늘');
    expect(day.$2.single.spans.map((s) => (now.difference(s.$1).inMinutes, now.difference(s.$2).inMinutes)), [(100, 5), (400, 300)]);
  });
}
