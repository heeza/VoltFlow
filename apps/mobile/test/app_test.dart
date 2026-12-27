import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/features/auth/social_sign_in.dart';
import 'package:voltflow/widgets/common.dart';

import 'support.dart';

final asleep = {'lastSeenAt': at(const Duration(hours: 3))};
Map<String, dynamic> executed() => {'command': 'x', 'status': 'EXECUTED', 'reason': null, 'retryAfterSec': null};
Finder prose(String text) => find.text(keepWords(text));

class EveryProvider implements SocialSignIn {
  @override
  List<SocialProvider> get available => SocialProvider.values;
  @override
  Future<Json?> credentials(SocialProvider provider) async => null;
  @override
  Future<String?> appleCode() async => 'apple-code';
}

void main() {
  setUpAll(loadAppFont);

  group('session', () {
    testWidgets('without tokens the login screen shows and nothing is requested', (tester) async {
      final server = FakeServer({});
      await pumpApp(tester, server, tokens: MemoryTokens());
      expect(prose('이 앱에는 아직 로그인 설정이 들어 있지 않습니다.'), findsOneWidget);
      expect(server.calls, isEmpty);
    });

    testWidgets('the login screen opens the terms and the privacy policy, also on a small phone', (tester) async {
      final opened = <String>[];
      const launcher = MethodChannel('plugins.flutter.io/url_launcher');
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(launcher, (call) async {
        opened.add((call.arguments as Map)['url'] as String);
        return true;
      });
      addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(launcher, null));
      await pumpApp(tester, FakeServer({}), tokens: MemoryTokens(), social: EveryProvider(), size: const Size(320, 568));
      expect(find.text('카카오로 계속하기'), findsOneWidget);
      for (final (label, path) in [('이용약관', '/terms'), ('개인정보 처리방침', '/privacy')]) {
        await tester.tap(find.text(label));
        await tester.pumpAndSettle();
        expect(opened.last, endsWith(path));
      }
    });

    testWidgets('a refused refresh token returns to the login screen and forgets the tokens', (tester) async {
      final store = await pumpApp(tester, FakeServer({
        'GET /vehicles': (_) => refuse(401, 'unauthorized'),
        'POST /auth/refresh': (_) => refuse(401, 'invalid_refresh_token'),
      }));
      expect(find.text('72 %', findRichText: true), findsNothing);
      expect(prose('이 앱에는 아직 로그인 설정이 들어 있지 않습니다.'), findsOneWidget);
      expect(store.saved, isNull);
    });

    testWidgets('offline keeps the session and offers another try', (tester) async {
      final server = FakeServer(garage())..offline = true;
      final store = await pumpApp(tester, server);
      expect(prose('서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.'), findsOneWidget);
      expect(store.saved, isNotNull);
      server.offline = false;
      await tester.tap(find.text('다시 시도'));
      await tester.pumpAndSettle();
      expect(find.text('72 %', findRichText: true), findsOneWidget);
    });

    testWidgets('an account without a car is asked to connect Tesla', (tester) async {
      await pumpApp(tester, FakeServer({'GET /vehicles': (_) => ok([])}));
      expect(find.textContaining('테슬라'), findsWidgets);
      expect(find.text('충전'), findsNothing);
    });

    testWidgets('an account made with Apple can be deleted without a car, and ends its Apple sign-in', (tester) async {
      final server = FakeServer(garage(more: {
        'GET /vehicles': (_) => ok([]),
        'GET /notification-preferences': (_) => ok({'types': {}, 'quietHours': null}),
        'GET /me': (_) => ok({'id': 'user-1', 'provider': 'apple'}),
        'DELETE /me': (_) => (status: 204, body: null),
      }));
      final store = await pumpApp(tester, server, social: EveryProvider());
      await tester.tap(find.text('설정'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.text('계정 지우기'), 200, scrollable: find.byType(Scrollable).last);
      await tester.tap(find.text('계정 지우기'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('모두 지우기'));
      await tester.pumpAndSettle();
      expect(server.to('DELETE /me').single.body, {'appleAuthorizationCode': 'apple-code'});
      expect(store.saved, isNull);
      expect(find.text('카카오로 계속하기'), findsOneWidget);
    });

    testWidgets('the owner says a Model Y is the six-seat Y L', (tester) async {
      var model = 'Y';
      final server = FakeServer(garage(more: {
        'GET /notification-preferences': (_) => ok({'types': {}, 'quietHours': null}),
        'GET /vehicles': (_) => ok([{'id': 'car', 'modelCode': model, 'virtualKeyPaired': true, 'telemetryEnabled': true}]),
        'PUT /vehicles/car/model': (call) => ok({'modelCode': model = call.body['modelCode'] as String}),
      }));
      await pumpApp(tester, server);
      await tester.tap(find.text('모델 Y'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('설정'));
      await tester.pumpAndSettle();
      final choice = find.descendant(of: find.widgetWithText(InfoRow, '6인승 모델 Y L'), matching: find.byType(Switch));
      await tester.scrollUntilVisible(choice, 200, scrollable: find.byType(Scrollable).last);
      await tester.ensureVisible(choice);
      await tester.pumpAndSettle();
      await tester.tap(choice);
      await tester.pumpAndSettle();
      expect(server.to('PUT /vehicles/car/model').single.body, {'modelCode': 'Y L'});
      expect(tester.widget<Switch>(choice).value, isTrue);
    });

    testWidgets('logging out from settings revokes the refresh token and closes the page', (tester) async {
      final server = FakeServer(garage(more: {
        'GET /notification-preferences': (_) => ok({'types': {}, 'quietHours': null}),
        'POST /auth/logout': (_) => ok(null),
      }));
      final store = await pumpApp(tester, server);
      await tester.tap(find.text('모델 Y'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('설정'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.text('로그아웃'), 200, scrollable: find.byType(Scrollable).last);
      await tester.ensureVisible(find.text('로그아웃'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('로그아웃'));
      await tester.pumpAndSettle();
      expect(server.to('POST /auth/logout').single.body, {'refreshToken': 'refresh'});
      expect(store.saved, isNull);
      expect(find.text('설정'), findsNothing);
    });
  });

  group('commands', () {
    testWidgets('an awake car is unlocked without asking and without permission to wake it', (tester) async {
      final server = FakeServer(garage(more: {'POST /vehicles/car/commands/unlock': (_) => ok(executed())}));
      await pumpApp(tester, server);
      await tester.tap(find.text('잠겨 있음'));
      await tester.pumpAndSettle();
      expect(server.to('POST /vehicles/car/commands/unlock').single.body, {'params': {}, 'wakeIfAsleep': false});
      expect(find.text('문 잠금을 풀었습니다.'), findsOneWidget);
    });

    testWidgets('opening the app never sends anything to a sleeping car, and cancelling leaves it asleep', (tester) async {
      final server = FakeServer(garage(state: asleep));
      await pumpApp(tester, server);
      expect(find.text('자는 중'), findsOneWidget);
      await tester.tap(find.text('잠겨 있음'));
      await tester.pumpAndSettle();
      expect(find.text('차를 깨울까요?'), findsOneWidget);
      await tester.tap(find.text('취소'));
      await tester.pumpAndSettle();
      expect(server.calls.where((c) => c.method != 'GET'), isEmpty);
    });

    testWidgets('after a yes the car is woken and asked again until it answers', (tester) async {
      var tries = 0;
      final server = FakeServer(garage(state: asleep, more: {
        'POST /vehicles/car/commands/unlock': (_) =>
            ok(++tries < 3 ? {'status': 'WAKING', 'reason': 'vehicle_asleep', 'retryAfterSec': 15} : executed()),
      }));
      await pumpApp(tester, server);
      await tester.tap(find.text('잠겨 있음'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('깨워서 문 열기'));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.text('깨우는 중'), findsOneWidget);
      await tester.pump(const Duration(seconds: 15));
      await tester.pump(const Duration(seconds: 15));
      await tester.pumpAndSettle();
      expect(server.to('POST /vehicles/car/commands/unlock').map((c) => c.body['wakeIfAsleep']), [true, true, true]);
      expect(find.text('문 잠금을 풀었습니다.'), findsOneWidget);
    });

    testWidgets('a car that never wakes is reported, not retried forever', (tester) async {
      final server = FakeServer(garage(state: asleep, more: {
        'POST /vehicles/car/commands/unlock': (_) => ok({'status': 'WAKING', 'reason': 'vehicle_asleep', 'retryAfterSec': 15}),
      }));
      await pumpApp(tester, server);
      await tester.tap(find.text('잠겨 있음'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('깨워서 문 열기'));
      for (var i = 0; i < 4; i++) {
        await tester.pump(const Duration(seconds: 15));
      }
      await tester.pumpAndSettle();
      expect(server.to('POST /vehicles/car/commands/unlock'), hasLength(5));
      expect(find.text('차가 자고 있어 실행되지 않았습니다.'), findsOneWidget);
    });

    testWidgets('a lost answer is not reported as a failure', (tester) async {
      final server = FakeServer(garage(more: {'POST /vehicles/car/commands/unlock': (_) => throw Exception('cut off')}));
      await pumpApp(tester, server);
      await tester.tap(find.text('잠겨 있음'));
      await tester.pumpAndSettle();
      expect(find.text('연결이 끊겨 실행됐는지 확인하지 못했습니다. 차를 직접 확인해 주세요.'), findsOneWidget);
    });

    testWidgets('the front trunk opens only after a warning that the app cannot close it', (tester) async {
      final server = FakeServer(garage(more: {'POST /vehicles/car/commands/frunk': (_) => ok(executed())}));
      await pumpApp(tester, server);
      await tester.tap(find.text('앞 트렁크'));
      await tester.pumpAndSettle();
      expect(server.to('POST /vehicles/car/commands/frunk'), isEmpty);
      await tester.tap(find.text('앞 트렁크 열기'));
      await tester.pumpAndSettle();
      expect(server.to('POST /vehicles/car/commands/frunk'), hasLength(1));
    });

    testWidgets('the heater starts first and then takes the chosen temperature', (tester) async {
      final server = FakeServer(garage(more: {
        'POST /vehicles/car/commands/climate_on': (_) => ok(executed()),
        'POST /vehicles/car/commands/set_temps': (_) => ok(executed()),
      }));
      await pumpApp(tester, server);
      await tester.tap(find.text('히터 켜기'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('이 온도로 켜기'));
      await tester.pumpAndSettle();
      final sent = server.calls.where((c) => c.method == 'POST').toList();
      expect(sent.map((c) => c.path.split('/').last), ['climate_on', 'set_temps']);
      expect(sent.last.body['params'], {'driver_temp': 21, 'passenger_temp': 21});
    });
  });

  testWidgets('a place is shown first and sent to the car only on the second tap', (tester) async {
    final server = FakeServer(garage(more: {
      'POST /vehicles/car/nav/share': (call) => ok({
            'destination': {'name': '서울역', 'address': '서울 용산구'},
            'dispatch': call.body['dryRun'] == true ? null : {'accepted': true, 'reason': null},
          }),
    }));
    await pumpApp(tester, server);
    await tester.tap(find.text('길 보내기'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), '서울역');
    await tester.tap(find.text('장소 찾기'));
    await tester.pumpAndSettle();
    expect(server.to('POST /vehicles/car/nav/share').single.body['dryRun'], isTrue);
    await tester.tap(find.text('차로 보내기'));
    await tester.pumpAndSettle();
    expect(server.to('POST /vehicles/car/nav/share').last.body['dryRun'], isFalse);
    expect(find.text('차로 보냈습니다'), findsOneWidget);
  });

  testWidgets('the plan limit on lending keys is explained in the sheet', (tester) async {
    await pumpApp(tester, FakeServer(garage(plan: 'FREE', more: {
      'GET /vehicles/car/temp-keys': (_) => ok([]),
      'POST /vehicles/car/temp-keys': (_) => refuse(402, 'plan_limit', feature: 'temporaryKeysPerMonth'),
    })));
    await tester.tap(find.text('키 빌려주기'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('링크 만들기'));
    await tester.pumpAndSettle();
    expect(find.textContaining('체험 기간이나 Pro에서'), findsOneWidget);
  });

  group('the 14-day trial', () {
    String inDays(int days) => now.add(Duration(days: days)).toIso8601String();
    const usage = {
      'commands': {'used': 12, 'limit': 500},
      'wakes': {'used': 3, 'limit': 40},
    };

    testWidgets('is promised before the car is approved, and starts with the approval', (tester) async {
      var approved = false;
      final server = FakeServer(garage(plan: 'FREE', more: {
        'GET /vehicles': (_) => ok([
              {'id': 'car', 'displayName': '모델 Y', 'virtualKeyPaired': approved, 'telemetryEnabled': approved},
            ]),
        'GET /me/subscription': (_) => ok({
              'plan': approved ? 'PRO' : 'FREE', 'expires_at': approved ? inDays(14) : null, 'stores': <String>[],
              'trial': approved, 'trialAvailable': !approved, 'usage': usage,
            }),
        'POST /vehicles/car/telemetry/enable': (_) {
          approved = true;
          return ok({'teslaAccepted': true});
        },
      }));
      await pumpApp(tester, server);
      await tester.tap(find.textContaining(keepWords('승인이 필요합니다')));
      await tester.pumpAndSettle();
      expect(find.textContaining(keepWords('14일 무료 체험이 시작됩니다')), findsOneWidget);
      await tester.tap(find.text('이미 승인했습니다'));
      await tester.pumpAndSettle();
      expect(find.textContaining(keepWords('승인이 필요합니다')), findsNothing);
      expect(server.to('GET /me/subscription').length, greaterThan(1));
    });

    for (final (days, shown) in const [(4, false), (3, true)]) {
      testWidgets('with $days days left the car screen ${shown ? 'says so' : 'stays quiet'}', (tester) async {
        await pumpApp(tester, FakeServer(garage(subscription: {'expires_at': inDays(days), 'trial': true, 'trialAvailable': false, 'usage': usage})));
        expect(find.textContaining(keepWords('무료 체험이')), shown ? findsOneWidget : findsNothing);
      });
    }

    testWidgets('after it, the car is not asked for anything and Pro is one tap away', (tester) async {
      final server = FakeServer(garage(plan: 'FREE', subscription: {'trial': false, 'trialAvailable': false, 'usage': usage}));
      await pumpApp(tester, server);
      expect(find.text('연결 멈춤'), findsOneWidget);
      await tester.tap(find.text('잠겨 있음'));
      await tester.pumpAndSettle();
      expect(server.calls.where((c) => c.path.contains('/commands/')), isEmpty);
      await tester.tap(find.textContaining(keepWords('테슬라 연결이 멈췄습니다')));
      await tester.pumpAndSettle();
      expect(prose('Pro로 다시 연결하기'), findsOneWidget);
      expect(prose('한 달에 조작 500번, 깨우기 40번까지'), findsOneWidget);
    });

    testWidgets('a used-up month is explained', (tester) async {
      await pumpApp(tester, FakeServer(garage(more: {
        'POST /vehicles/car/commands/unlock': (_) => ok({'status': 'NOT_SENT', 'reason': 'command_limit_reached'}),
      })));
      await tester.tap(find.text('잠겨 있음'));
      await tester.pumpAndSettle();
      expect(find.textContaining('이번 달에 쓸 수 있는 조작을 모두 썼습니다'), findsOneWidget);
    });
  });

  group('charging', () {
    final charge = {
      'chargeId': 'c1', 'startedAt': '2026-12-21T14:10:00Z', 'endedAt': '2026-12-21T21:20:00Z', 'chargeType': 'AC_SLOW',
      'energyAddedKwh': 38.4, 'unitPriceKrw': 189, 'totalCostKrw': 8064, 'gasSavingsKrw': 24000, 'locationName': '우리 아파트',
      'needsReview': true, 'isManualOverride': false,
    };

    testWidgets('Pro shows the server totals for the month', (tester) async {
      final server = FakeServer(garage(more: {
        'GET /vehicles/car/charges': (_) => ok({'items': [charge], 'nextCursor': null}),
        'GET /vehicles/car/charges/monthly-summary': (_) =>
            ok({'sessions': 4, 'unsettledSessions': 0, 'totalEnergyKwh': 134.9, 'totalCostKrw': 38705, 'gasSavingsKrw': 74611}),
      }));
      await pumpApp(tester, server);
      await tester.tap(find.text('충전'));
      await tester.pumpAndSettle();
      expect(find.text('38,705 원', findRichText: true), findsOneWidget);
      expect(server.to('GET /vehicles/car/charges/monthly-summary').single.query, {'month': '2026-12'});
      expect(server.to('GET /vehicles/car/charges').single.query['from'], '2026-11-30T15:00:00.000Z');
    });

    testWidgets('without a plan the month is summed from its records, not asked from the server', (tester) async {
      final server = FakeServer(garage(plan: 'FREE', more: {
        'GET /vehicles/car/charges': (_) => ok({'items': [charge], 'nextCursor': null}),
      }));
      await pumpApp(tester, server);
      await tester.tap(find.text('충전'));
      await tester.pumpAndSettle();
      expect(find.text('8,064 원', findRichText: true), findsOneWidget);
      expect(server.to('GET /vehicles/car/charges').single.query['from'], '2026-11-30T15:00:00.000Z');
      expect(server.to('GET /vehicles/car/charges/monthly-summary'), isEmpty);
    });

    testWidgets('a corrected price outside the allowed range is not sent', (tester) async {
      final server = FakeServer(garage(plan: 'FREE', more: {
        'GET /vehicles/car/charges': (_) => ok({'items': [charge], 'nextCursor': null}),
        'PATCH /charges/c1/tariff': (_) => ok({}),
      }));
      await pumpApp(tester, server);
      await tester.tap(find.text('충전'));
      await tester.pumpAndSettle();
      await tester.tap(find.textContaining('우리 아파트', findRichText: true));
      await tester.pumpAndSettle();
      await tester.tap(find.text('요금 고치기'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), '20000');
      await tester.tap(find.text('이 요금으로 다시 계산하기'));
      await tester.pumpAndSettle();
      expect(server.to('PATCH /charges/c1/tariff'), isEmpty);
      await tester.enterText(find.byType(TextField), '210.5');
      await tester.tap(find.text('이 요금으로 다시 계산하기'));
      await tester.pumpAndSettle();
      expect(server.to('PATCH /charges/c1/tariff').single.body, {'unitPriceKrw': 210.5});
    });
  });

  testWidgets('seeing the alerts marks them read once', (tester) async {
    final server = FakeServer(garage(more: {
      'GET /vehicles/car/alerts': (_) => ok({
            'items': [
              {'id': 'a1', 'type': 'PHANTOM_DRAIN', 'severity': 'WARNING', 'title': 't', 'body': '배터리가 3% 줄었습니다.', 'isRead': false, 'createdAt': at(const Duration(hours: 2))},
            ],
            'nextCursor': null,
          }),
      'GET /vehicles/car/automations': (_) => ok([]),
      'POST /vehicles/car/alerts/read': (_) => ok({'updated': 1}),
    }));
    await pumpApp(tester, server);
    await tester.tap(find.text('알림'));
    await tester.pumpAndSettle();
    expect(find.text('주차 중에 배터리가 빨리 줄었습니다'), findsOneWidget);
    expect(find.text('감시 모드 끄기'), findsOneWidget);
    expect(server.to('POST /vehicles/car/alerts/read').single.body, {'all': true});
  });

  group('every tab fits', () {
    final data = garage(plan: 'FREE', vehicle: {'virtualKeyPaired': false}, more: {
      'GET /vehicles/car/charges': (_) => ok({'items': [], 'nextCursor': null}),
      'GET /vehicles/car/drives': (_) => ok({'items': [], 'nextCursor': null}),
      'GET /vehicles/car/battery-health': (_) => ok({'latest': null, 'series': []}),
      'GET /vehicles/car/alerts': (_) => ok({'items': [], 'nextCursor': null}),
      'GET /vehicles/car/automations': (_) => ok([]),
    });
    // An overflow fails a widget test by itself.
    for (final (size, scale) in const [(Size(320, 568), 1.0), (Size(360, 640), 1.3), (Size(390, 844), 2.0), (Size(820, 1180), 1.0)]) {
      testWidgets('${size.width.toInt()}x${size.height.toInt()} with text at ${scale}x', (tester) async {
        tester.platformDispatcher.textScaleFactorTestValue = scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        await pumpApp(tester, FakeServer(data), size: size);
        for (final tab in ['충전', '주행', '알림', '차']) {
          await tester.tap(find.text(tab).last);
          await tester.pumpAndSettle();
        }
        expect(find.text('72 %', findRichText: true), findsOneWidget);
      });
    }
  });


  group('drives', () {
    Json drive(String id, Duration ago, {num km = 39.3, num minutes = 77, int? used = 8, num? whPerKm, double from = 37.55, double to = 37.55}) => {
          'id': id, 'startedAt': at(ago), 'distanceKm': km, 'durationMin': minutes, 'socUsed': used, 'efficiencyWhPerKm': whPerKm,
          'avgOutsideTempC': -5, 'startLat': from, 'startLng': 127.0, 'endLat': to, 'endLng': 127.0,
        };
    Future<void> open(WidgetTester tester, List<Json> drives, {List<Object>? track}) async {
      await pumpApp(tester, FakeServer(garage(more: {
        'GET /locations': (_) => ok([{'id': 'h', 'name': '집', 'locationType': 'HOME', 'lat': 37.55, 'lng': 127.0, 'radiusMeters': 200}]),
        'GET /vehicles/car/battery-health': (_) => ok({'latest': null, 'series': null}),
        'GET /vehicles/car/drives': (_) => ok({'items': drives, 'nextCursor': null}),
        for (final d in drives)
          'GET /vehicles/car/drives/${d['id']}/path': (_) => ok({'points': track ?? [[37.55, 127.0, ''], [37.5, 127.1, ''], [d['endLat'], 127.0, '']]}),
      })), size: const Size(390, 1400));
      await tester.tap(find.text('주행').last);
      await tester.pumpAndSettle();
    }

    testWidgets('a round trip says so, and its numbers explain themselves', (tester) async {
      await open(tester, [drive('a', const Duration(minutes: 90), whPerKm: 179.5)]);
      expect(find.text('집에서 나갔다 돌아옴'), findsNWidgets(2));
      expect(find.text('오늘 낮 4:30 출발'), findsOneWidget);
      expect(find.text(keepWords('낮 4:30부터 1시간 17분')), findsOneWidget);
      expect(find.text('쓴 배터리'), findsOneWidget);
      expect(find.textContaining(keepWords('1 kWh로 약 5.6 km')), findsOneWidget);
    });

    testWidgets('a drive with timed spots offers the 3D city', (tester) async {
      final timed = [for (var i = 0; i < 8; i++) [37.55 + i / 1000, 127.0, at(Duration(minutes: 90 - i))]];
      await open(tester, [drive('a', const Duration(minutes: 90))], track: timed);
      expect(find.text('이 길에 불 켜기'), findsOneWidget);
    });

    testWidgets('an unknown number is left out, and the list keeps the chosen drive', (tester) async {
      await open(tester, [drive('a', const Duration(minutes: 90)), drive('b', const Duration(hours: 26), km: .4, minutes: 3, used: null, from: 37.5)]);
      expect(find.textContaining('--'), findsNothing);
      expect(find.textContaining('kWh'), findsNothing);
      expect(find.text('어제'), findsOneWidget);
      expect(find.text('이 길에 불 켜기'), findsNothing);
      await tester.tap(find.text('집에 도착'));
      await tester.pumpAndSettle();
      expect(find.text('집에 도착'), findsNWidgets(2));
      expect(find.text('집에서 나갔다 돌아옴'), findsOneWidget);
      expect(find.text('쓴 배터리'), findsNothing);
      expect(find.text('400 m'), findsNWidgets(2));
    });
  });
}
