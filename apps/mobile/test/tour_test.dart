import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/core/providers.dart';
import 'package:voltflow/core/session.dart';
import 'package:voltflow/demo/tour.dart';

import 'support.dart';

/// Looking around with a made-up car, from the sign-in screen and back.
void main() {
  setUpAll(loadAppFont);

  Future<void> settle(WidgetTester tester) async {
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 250));
    }
    await tester.pumpAndSettle();
  }

  testWidgets('someone without an account can look around, and nothing reaches the server or the saved sign-in', (tester) async {
    tester.view
      ..physicalSize = const Size(390, 844)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final server = FakeServer({});
    final saved = MemoryTokens();
    await tester.pumpWidget(AppRoot(
      overrides: [
        tokenStoreProvider.overrideWithValue(saved),
        apiProvider.overrideWith((ref) => ApiClient(origin: 'http://server', holder: ref.read(sessionProvider.notifier), client: server)),
        clockProvider.overrideWithValue(() => now),
      ],
    ));
    await settle(tester);

    await tester.tap(find.text('로그인 없이 샘플 차로 둘러보기'));
    await settle(tester);
    expect(find.text('샘플 차로 둘러보는 중'), findsOneWidget);
    await tester.tap(find.text('충전'));
    await settle(tester);
    expect(find.text('샘플 차로 둘러보는 중'), findsOneWidget);

    await tester.tap(find.text('내 차로 시작하기'));
    await settle(tester);
    expect(find.text('로그인 없이 샘플 차로 둘러보기'), findsOneWidget);
    expect(find.text('샘플 차로 둘러보는 중'), findsNothing);
    expect(server.calls, isEmpty);
    expect(saved.saved, isNull);
  });
}
