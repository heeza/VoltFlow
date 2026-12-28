import 'package:flutter/widgets.dart' show Size, SizedBox;
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' show Switch, TextField;
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/features/push/push_platform.dart';
import 'package:voltflow/widgets/common.dart' show keepWords;

import 'push_test.dart' show FakePhone;
import 'support.dart';

/// 보험료 지킴이: the policy, the way to 500 km and what to do at each step.
void main() {
  setUpAll(loadAppFont);

  const path = '/vehicles/car/insurance';
  Json view([Json? plan]) => {
        'today': '2026-12-23', 'targetKm': 500, 'ratesAsOf': '2026-12-07',
        'plan': plan == null
            ? null
            : {
                'renewsOn': '2027-08-10', 'navApp': 'TMAP', 'insurer': 'DB', 'premiumKrw': 800000, 'guide': true, 'appliedOn': null, 'checked': null,
                'daysLeft': 230, 'phase': 'COLLECT', 'midTerm': true, 'restUntil': null, 'km': 312, 'minScore': 61, 'maxSavingKrw': 128000, ...plan,
              },
      };
  Finder says(String text) => find.textContaining(keepWords(text), findRichText: true);

  Future<FakeServer> open(WidgetTester tester, Json answer, {FakePhone? phone, Map<String, Answer> more = const {}}) async {
    final server = FakeServer(garage(more: {
      'GET $path': (_) => ok(answer),
      'GET /vehicles/car/alerts': (_) => ok({'items': <Json>[], 'nextCursor': null}),
      'GET /vehicles/car/automations': (_) => ok(<Json>[]),
      'POST /devices': (_) => ok({'id': 'd1'}),
      for (final e in more.entries) e.key: (_) => e.value,
    }));
    await pumpApp(tester, server, phone: phone, size: const Size(390, 1800));
    await tester.tap(find.text('알림'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('보험료 지킴이'));
    await tester.pumpAndSettle();
    return server;
  }

  testWidgets('a new owner picks the renewal day, the app and the insurer', (tester) async {
    final server = await open(tester, view(), more: {'PUT $path': ok(view({}))});
    await tester.tap(find.text('만기일 적고 시작하기'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('저장하기'));
    await tester.pumpAndSettle();
    expect(find.text('만기일을 먼저 골라 주세요.'), findsOneWidget);
    await tester.tap(find.text('보험 만기일'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('28'));
    await tester.tap(find.text('확인'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('네이버지도'));
    await tester.tap(find.text('삼성화재'));
    await tester.enterText(find.byType(TextField), '5000');
    await tester.tap(find.text('저장하기'));
    await tester.pumpAndSettle();
    expect(find.text('보험료는 1만 원부터 2,000만 원까지 적을 수 있습니다.'), findsOneWidget);
    await tester.enterText(find.byType(TextField), '812000');
    await tester.tap(find.byType(Switch));
    await tester.tap(find.text('저장하기'));
    await tester.pumpAndSettle();
    expect(server.to('PUT $path').single.body,
        {'renewsOn': '2026-12-28', 'navApp': 'NAVER', 'insurer': 'SAMSUNG', 'premiumKrw': 812000, 'guide': true, 'alreadyApplied': true});
    expect(server.to('GET $path').length, greaterThan(1));
  });

  testWidgets('shows how far it is and stops the route on request', (tester) async {
    final server = await open(tester, view({}), more: {'PUT $path': ok(view({}))});
    expect(says('약 188 km를 더 달리면'), findsOneWidget);
    expect(find.text('필요한 500 km 중 약 312 km'), findsOneWidget);
    expect(find.text('최대 128,000원'), findsOneWidget);
    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();
    expect(server.to('PUT $path').single.body, {'renewsOn': '2027-08-10', 'navApp': 'TMAP', 'insurer': 'DB', 'premiumKrw': 800000, 'guide': false});
  });

  testWidgets('sends the numbers of the navigation app', (tester) async {
    final server = await open(tester, view({'phase': 'CHECK', 'km': 505}), more: {'POST $path/check': ok(view({}))});
    await tester.tap(find.text('점수와 거리 적기'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '101');
    await tester.enterText(find.byType(TextField).last, '560');
    await tester.tap(find.text('저장하기'));
    await tester.pumpAndSettle();
    expect(find.text('점수는 0부터 100까지, 거리는 숫자로 적어 주세요.'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, '96');
    await tester.tap(find.text('저장하기'));
    await tester.pumpAndSettle();
    expect(server.to('POST $path/check').single.body, {'score': 96, 'km': 560});
  });

  testWidgets('asks before the discount counts as claimed', (tester) async {
    final server = await open(tester, view({'phase': 'APPLY', 'km': 560}), more: {'POST $path/applied': ok(view({}))});
    expect(find.text(keepWords('지금 할인을 신청하세요')), findsOneWidget);
    await tester.tap(find.text('할인을 신청했습니다'));
    await tester.pumpAndSettle();
    expect(server.to('POST $path/applied'), isEmpty);
    await tester.tap(find.text('할인을 신청했습니다').last);
    await tester.pumpAndSettle();
    expect(server.to('POST $path/applied'), hasLength(1));
  });

  testWidgets('near the renewal it speaks of the next policy, and afterwards it rests', (tester) async {
    await open(tester, view({'phase': 'APPLY', 'midTerm': false, 'daysLeft': 30, 'km': 560}));
    expect(find.text(keepWords('갱신할 때 할인을 넣으세요')), findsOneWidget);
    expect(find.text(keepWords('다음 보험에서 줄일 수 있는 보험료')), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await open(tester, view({'phase': 'REST', 'restUntil': '2027-02-10'}));
    expect(says('2027년 2월 10일부터'), findsOneWidget);
    expect(find.byType(Switch), findsNothing);
  });

  testWidgets('offers to open without a tap only where the phone can', (tester) async {
    final phone = FakePhone(PushPermission.on)..alone = false;
    await open(tester, view({}), phone: phone);
    await tester.tap(find.text('켜기'));
    expect(phone.aloneAsked, 1);
    await tester.pumpWidget(const SizedBox());
    await open(tester, view({}), phone: FakePhone(PushPermission.on));
    expect(find.text('누르지 않아도 열기'), findsNothing);
  });

  testWidgets('says when the car\'s place is not received', (tester) async {
    await open(tester, view({}), more: {'GET /me/location-consent': ok({'status': 'NONE', 'changedAt': null})});
    expect(says('차 위치 기록을 켜야'), findsOneWidget);
  });
}
