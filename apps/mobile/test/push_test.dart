import 'dart:async';
import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:voltflow/core/config.dart';
import 'package:voltflow/features/push/push_platform.dart';

import 'support.dart';

class FakePhone implements PushPlatform {
  FakePhone(this.now, {this.answer = PushPermission.on, this.issued = const ['t1', 't2']});
  PushPermission now;
  final PushPermission answer;
  final List<String> issued;
  int forgotten = 0, asked = 0, settings = 0;
  final tokenChanges = StreamController<String>.broadcast();
  final arrivals = StreamController<void>.broadcast();
  final taps = StreamController<String>.broadcast();

  @override
  Stream<String> get tokens => tokenChanges.stream;
  @override
  Stream<void> get received => arrivals.stream;
  @override
  Stream<String> opened() => taps.stream;
  bool? alone;
  int aloneAsked = 0;
  @override
  Future<bool?> opensAlone() async => alone;
  @override
  Future<void> askOpenAlone() async => aloneAsked++;
  @override
  Future<PushPermission> permission() async => now;
  @override
  Future<PushPermission> ask() async {
    asked++;
    return now = answer;
  }

  @override
  Future<String?> token() async => issued[forgotten.clamp(0, issued.length - 1)];
  @override
  Future<void> forget() async => forgotten++;
  @override
  Future<void> openSettings() async => settings++;
}

void main() {
  setUpAll(loadAppFont);

  final alerts = {
    'GET /vehicles/car/alerts': (Call _) => ok({'items': [], 'nextCursor': null}),
    'GET /vehicles/car/automations': (Call _) => ok([]),
    'GET /notification-preferences': (Call _) => ok({'types': {}, 'quietHours': null}),
  };

  Future<void> logOut(WidgetTester tester) async {
    await tester.tap(find.text('모델 Y'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('설정'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('로그아웃'), 200, scrollable: find.byType(Scrollable).last);
    await tester.ensureVisible(find.text('로그아웃'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('로그아웃'));
    await tester.pumpAndSettle();
  }

  testWidgets('the phone is asked only after a tap, and then registered', (tester) async {
    final phone = FakePhone(PushPermission.ask);
    final server = FakeServer(garage(more: {...alerts, 'POST /devices': (_) => ok({'id': 'd1'})}));
    await pumpApp(tester, server, phone: phone);
    await tester.tap(find.text('알림'));
    await tester.pumpAndSettle();
    expect(phone.asked, 0);
    expect(server.to('POST /devices'), isEmpty);
    await tester.tap(find.text('켜기'));
    await tester.pumpAndSettle();
    expect(server.to('POST /devices').single.body, {'platform': 'android', 'pushToken': 't1', 'language': 'ko', 'appVersion': AppConfig.version});
    expect(find.text('이 폰으로 알림 받기'), findsNothing);
  });

  testWidgets('blocked in the phone settings, the row opens those settings', (tester) async {
    final phone = FakePhone(PushPermission.off);
    await pumpApp(tester, FakeServer(garage(more: alerts)), phone: phone);
    await tester.tap(find.text('알림'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('설정 열기'));
    expect(phone.settings, 1);
  });

  testWidgets('logging out withdraws the phone before the session ends', (tester) async {
    final phone = FakePhone(PushPermission.on);
    final server = FakeServer(garage(more: {
      ...alerts,
      'POST /devices': (_) => ok({'id': 'd1'}),
      'DELETE /devices/d1': (_) => ok(null),
      'POST /auth/logout': (_) => ok(null),
    }));
    await pumpApp(tester, server, phone: phone);
    await logOut(tester);
    expect(server.calls.where((c) => c.method != 'GET').map((c) => '${c.method} ${c.path}'),
        ['POST /devices', 'DELETE /devices/d1', 'POST /auth/logout']);
    expect(phone.forgotten, 1);
  });

  testWidgets('logging out offline still stops pushes from the phone side', (tester) async {
    final phone = FakePhone(PushPermission.on);
    final server = FakeServer(garage(more: {...alerts, 'POST /devices': (_) => ok({'id': 'd1'})}));
    final store = await pumpApp(tester, server, phone: phone);
    server.offline = true;
    await logOut(tester);
    expect(store.saved, isNull);
    expect(phone.forgotten, 1);
  });

  testWidgets('a token held by another account is replaced once', (tester) async {
    final phone = FakePhone(PushPermission.on);
    final server = FakeServer(garage(more: {
      ...alerts,
      'POST /devices': (call) => call.body['pushToken'] == 't1' ? refuse(409, 'push_token_in_use') : ok({'id': 'd1'}),
    }));
    await pumpApp(tester, server, phone: phone);
    expect(server.to('POST /devices').map((c) => c.body['pushToken']), ['t1', 't2']);
  });

  testWidgets('if the replacement is refused too, the row says why and nothing repeats', (tester) async {
    final phone = FakePhone(PushPermission.on, issued: ['t1']);
    final server = FakeServer(garage(more: {...alerts, 'POST /devices': (_) => refuse(409, 'push_token_in_use')}));
    await pumpApp(tester, server, phone: phone);
    await tester.tap(find.text('알림'));
    await tester.pumpAndSettle();
    expect(server.to('POST /devices'), hasLength(2));
    expect(find.bySemanticsLabel(RegExp('다른 계정이 이 폰으로')), findsOneWidget);
  });

  testWidgets('a new token is registered, the same one is not sent twice', (tester) async {
    final phone = FakePhone(PushPermission.on);
    final server = FakeServer(garage(more: {...alerts, 'POST /devices': (_) => ok({'id': 'd1'})}));
    await pumpApp(tester, server, phone: phone);
    phone.tokenChanges.add('t1');
    await tester.pumpAndSettle();
    phone.tokenChanges.add('t9');
    await tester.pumpAndSettle();
    expect(server.to('POST /devices').map((c) => c.body['pushToken']), ['t1', 't9']);
  });

  testWidgets('a tapped notification closes open sheets and shows the alerts of its car', (tester) async {
    final phone = FakePhone(PushPermission.unavailable);
    final server = FakeServer(garage(more: {
      ...alerts,
      'GET /vehicles': (_) => ok([
            {'id': 'car', 'displayName': '모델 Y', 'virtualKeyPaired': true},
            {'id': 'other', 'displayName': '모델 3', 'virtualKeyPaired': true},
          ]),
      'GET /vehicles/other/state': (_) => ok({'state': 'ASLEEP'}),
      'GET /vehicles/other/alerts': (_) => ok({'items': [], 'nextCursor': null}),
      'GET /vehicles/other/automations': (_) => ok([]),
    }));
    await pumpApp(tester, server, phone: phone);
    await tester.tap(find.text('히터 켜기'));
    await tester.pumpAndSettle();
    phone.taps.add('other');
    await tester.pumpAndSettle();
    expect(find.text('실내 온도'), findsNothing);
    expect(find.text('알아서 해 주는 일'), findsOneWidget);
    expect(server.to('GET /vehicles/other/alerts'), isNotEmpty);
  });

  testWidgets('a push that arrives on screen refreshes the unread badge', (tester) async {
    final phone = FakePhone(PushPermission.unavailable);
    final server = FakeServer(garage(more: alerts));
    await pumpApp(tester, server, phone: phone);
    final before = server.to('GET /alerts/unread-count').length;
    phone.arrivals.add(null);
    await tester.pumpAndSettle();
    expect(server.to('GET /alerts/unread-count').length, before + 1);
  });

  test('the version sent to the server is the one in pubspec.yaml', () {
    expect(File('pubspec.yaml').readAsStringSync(), contains('version: ${AppConfig.version}+'));
  });
}
