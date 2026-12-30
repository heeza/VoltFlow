import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' show Switch;
import 'package:voltflow/app.dart';
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/core/providers.dart';
import 'package:voltflow/core/session.dart';
import 'package:voltflow/demo/demo.dart';
import 'package:voltflow/demo/demo_server.dart';
import 'package:voltflow/widgets/common.dart' show keepWords;

import 'support.dart';

/// Every screen of the trial build answered by its own sample server, with nothing else faked.
void main() {
  setUpAll(loadAppFont);

  /// The sample server answers after a moment, during which nothing moves.
  Future<void> settle(WidgetTester tester) async {
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 250));
    }
    await tester.pumpAndSettle();
  }

  Future<DemoServer> open(WidgetTester tester, {bool signedIn = true, double height = 844}) async {
    tester.view
      ..physicalSize = Size(390, height)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final server = DemoServer(clock: () => now);
    await tester.pumpWidget(demoApp(server, (messenger) => VoltFlowApp(messenger: messenger), more: [
      tokenStoreProvider.overrideWithValue(MemoryTokens(signedIn ? const Tokens('demo', 'demo') : null)),
      clockProvider.overrideWithValue(() => now),
    ]));
    await settle(tester);
    return server;
  }

  Future<void> tap(WidgetTester tester, Finder what) async {
    await tester.ensureVisible(what);
    await tester.tap(what);
    await settle(tester);
  }

  testWidgets('a first visit goes from sign-in to an approved car', (tester) async {
    await open(tester, signedIn: false);
    expect(find.textContaining(keepWords('체험판입니다')), findsOneWidget);
    await tap(tester, find.text('카카오로 계속하기'));
    expect(find.textContaining('차를 세울 자리가'), findsOneWidget);
    await tap(tester, find.text('테슬라 계정 연결하기'));
    await tap(tester, find.text('동의하고 위치 기록하기'));
    await tap(tester, find.text('내 차 확인하기'));
    expect(find.text('모델 Y'), findsOneWidget);
    await tap(tester, find.textContaining(keepWords('승인이 필요합니다')));
    await tap(tester, find.text('테슬라 앱에서 승인하기'));
    await tap(tester, find.text('승인을 마쳤습니다'));
    expect(find.textContaining(keepWords('승인이 필요합니다')), findsNothing);
  });

  testWidgets('the car answers, and a sleeping one has to be woken', (tester) async {
    final server = await open(tester);
    await tap(tester, find.text('잠겨 있음'));
    expect(find.text('열려 있음'), findsOneWidget);
    server.showCar(DemoCar.asleep);
    await settle(tester);
    expect(find.text('자는 중'), findsOneWidget);
    await tap(tester, find.text('열려 있음'));
    await tap(tester, find.text('깨워서 문 잠그기'));
    await tester.pump(const Duration(seconds: 3));
    await settle(tester);
    expect(server.car, DemoCar.parked);
    expect(find.text('잠겨 있음'), findsOneWidget);
  });

  testWidgets('a car near the end of its time in a charging bay is told to move, unless the owner says it need not', (tester) async {
    final server = await open(tester, height: 2600);
    server.showCar(DemoCar.charging, since: const Duration(hours: 13));
    await settle(tester);
    await tap(tester, find.textContaining(keepWords('오늘 저녁 7:00까지 차를 옮기세요')));
    expect(find.text('오늘 저녁 7:00까지 옮기세요'), findsOneWidget);
    await tap(tester, find.byType(Switch));
    await tester.tapAt(const Offset(195, 20));
    await settle(tester);
    expect(find.textContaining(keepWords('차를 옮기세요')), findsNothing);
    server.showCar(DemoCar.driving);
    await settle(tester);
  });

  testWidgets('every tab has something to show, and the free plan can be tried', (tester) async {
    await open(tester, height: 3600);
    await tap(tester, find.text('충전'));
    expect(find.textContaining('휘발유였다면'), findsOneWidget);
    await tap(tester, find.text('주행'));
    expect(find.textContaining('86%').evaluate().isNotEmpty || find.textContaining('96.4').evaluate().isNotEmpty, isTrue);
    await tap(tester, find.text('알림').first);
    expect(find.text('추운 평일 아침에 히터 켜기'), findsOneWidget);
    await tap(tester, find.text('차'));
    await tap(tester, find.text('모델 Y'));
    await tap(tester, find.text('설정'));
    expect(find.text('샘플 차'), findsOneWidget);
    await tap(tester, find.byType(Switch).first);
    await tap(tester, find.text('요금제'));
    expect(find.text(keepWords('Pro로 다시 연결하기')), findsOneWidget);
    await tap(tester, find.text('1년에 39,000원으로 시작하기'));
    expect(find.text('Pro를 쓰고 있습니다'), findsOneWidget);
    expect(find.byType(Switch), findsNothing);
  });
}
