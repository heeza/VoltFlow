import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' show TextField;
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/core/models.dart';
import 'package:voltflow/widgets/common.dart' show keepWords;

import 'support.dart';

/// 보증 지킴이: the deadlines, the story of a fault and the text to send.
void main() {
  setUpAll(loadAppFont);

  Json fault({String step = 'WATCH', List<Json> repairs = const [], String? notifiedOn, String title = '화면이 꺼짐', bool closed = false}) => {
        'id': 'f1', 'title': title, 'alertCode': null, 'serious': false, 'startedOn': '2026-10-01', 'notifiedOn': notifiedOn, 'closed': closed,
        'repairs': repairs, 'step': step, 'repairCount': repairs.length, 'repairDays': 9, 'repairsNeeded': 3, 'applyBy': '2028-05-23',
      };
  Json view({String? deliveredOn = '2026-05-23', List<Json> faults = const [], List<Json> signs = const [], List<Json>? coverages}) => {
        'today': '2026-12-23', 'deliveredOn': deliveredOn, 'odometerKm': 9202, 'kmPerDay': 43, 'signs': signs, 'faults': faults,
        'coverages': coverages ?? [
              {'kind': 'EXCHANGE', 'years': 1, 'limitKm': 20000, 'limitKmAtLeast': false, 'endsOn': '2027-05-23', 'endsBy': 'DATE', 'ended': false},
              {'kind': 'BASIC', 'years': 4, 'limitKm': 80000, 'limitKmAtLeast': false, 'endsOn': '2030-05-23', 'endsBy': 'DATE', 'ended': false},
              {'kind': 'BATTERY', 'years': 8, 'limitKm': 160000, 'limitKmAtLeast': true, 'endsOn': '2034-05-23', 'endsBy': 'DATE', 'ended': false},
            ],
      };
  const path = '/vehicles/car/warranty';
  Finder says(String text) => find.textContaining(keepWords(text), findRichText: true);

  Future<FakeServer> open(WidgetTester tester, Json Function() answer, {Map<String, Answer> more = const {}}) async {
    final server = FakeServer(garage(more: {
      'GET $path': (_) => ok(answer()),
      'GET /vehicles/car/alerts': (_) => ok({'items': <Json>[], 'nextCursor': null}),
      'GET /vehicles/car/automations': (_) => ok(<Json>[]),
      for (final e in more.entries) e.key: (_) => e.value,
    }));
    await pumpApp(tester, server, size: const Size(390, 1800));
    await tester.tap(find.text('알림').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('보증 지킴이'));
    await tester.pumpAndSettle();
    return server;
  }

  Future<void> pickToday(WidgetTester tester) async {
    await tester.tap(find.text('확인'));
    await tester.pumpAndSettle();
  }

  testWidgets('without a delivery day it asks for one and sends it', (tester) async {
    var state = view(deliveredOn: null, coverages: []);
    final server = await open(tester, () => state, more: {'PUT $path': ok(null)});
    expect(says('차를 받은 날을 알려 주세요'), findsOneWidget);
    await tester.tap(find.text('차 받은 날 고르기'));
    await tester.pumpAndSettle();
    state = view();
    await pickToday(tester);
    expect(server.to('PUT $path').single.body, {'deliveredOn': '2026-12-23'});
    expect(find.text('새 차 교환·환불'), findsOneWidget);
    expect(find.text('151일 남음'), findsOneWidget);
    // 160,000 km is only the lowest of the battery limits.
    expect(says('롱레인지·퍼포먼스는'), findsOneWidget);
  });

  testWidgets('it says how each deadline ends', (tester) async {
    Json cover(String kind, String? endsOn, String by, bool ended) =>
        {'kind': kind, 'years': 1, 'limitKm': 20000, 'limitKmAtLeast': false, 'endsOn': endsOn, 'endsBy': by, 'ended': ended};
    await open(tester, () => view(coverages: [cover('EXCHANGE', null, 'KM', true), cover('BASIC', '2026-12-23', 'DATE', false), cover('BATTERY', '2027-01-02', 'KM', false)]));
    expect(find.text('끝남'), findsOneWidget);
    expect(says('20,000 km를 넘어 끝났습니다'), findsOneWidget);
    expect(find.text('오늘까지'), findsOneWidget);
    expect(find.text('10일 남음'), findsOneWidget);
    expect(says('지금처럼 타면 2027년 1월 2일쯤'), findsOneWidget);
  });

  testWidgets('a fault that is back is added to its last repair', (tester) async {
    const repair = {'requestedOn': '2026-10-05', 'finishedOn': '2026-10-14', 'recurredOn': null};
    var state = view(faults: [fault(repairs: [repair])]);
    final server = await open(tester, () => state, more: {'PUT $path/faults/f1': ok(null)});
    await tester.tap(find.text('화면이 꺼짐'));
    await tester.pumpAndSettle();
    expect(find.text('3번 중 1번'), findsOneWidget);
    await tester.tap(find.text('또 나타난 날 적기'));
    await tester.pumpAndSettle();
    final back = {...repair, 'recurredOn': '2026-12-23'};
    state = view(faults: [fault(step: 'NOTIFY', repairs: [back])]);
    await pickToday(tester);
    final sent = server.to('PUT $path/faults/f1').single.body as Json;
    expect(sent['repairs'], [back]);
    // The server works these out itself.
    expect(sent.containsKey('step'), isFalse);
    expect(says('테슬라코리아에 하자재발통보서를 보내세요'), findsWidgets);
    expect(find.text('통보서에 쓸 내용 만들기'), findsOneWidget);
  });

  testWidgets('the last repair entry is taken back one step at a time', (tester) async {
    const first = {'requestedOn': '2026-10-05', 'finishedOn': '2026-10-14', 'recurredOn': '2026-10-20'};
    final server = await open(tester,
        () => view(faults: [fault(step: 'WATCH', repairs: [first, {'requestedOn': '2026-11-01', 'finishedOn': '2026-11-04', 'recurredOn': null}])]),
        more: {'PUT $path/faults/f1': ok(null)});
    await tester.tap(find.text('화면이 꺼짐'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('마지막 수리 기록 지우기'));
    await tester.pumpAndSettle();
    expect((server.to('PUT $path/faults/f1').single.body as Json)['repairs'], [first, {'requestedOn': '2026-11-01', 'finishedOn': null, 'recurredOn': null}]);
  });

  testWidgets('a fault the car sent becomes a record with its code and first day', (tester) async {
    var state = view(signs: [
      {'code': 'DI_a001', 'title': '출력이 줄었습니다', 'titleKo': '출력이 줄었습니다', 'times': 4, 'days': 3, 'firstAt': '2026-11-30T16:00:00Z', 'lastAt': '2026-12-21T02:00:00Z', 'lastOdometerKm': 9000},
    ]);
    final server = await open(tester, () => state, more: {'POST $path/faults': (status: 201, body: {'id': 'f1'})});
    expect(says('4번, 마지막은 12월 21일'), findsOneWidget);
    await tester.tap(find.text('출력이 줄었습니다'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('주행·조향·제동'));
    await tester.pumpAndSettle();
    state = view(faults: [fault(step: 'NEED_REPAIR', title: '출력이 줄었습니다')]);
    await tester.tap(find.text('저장하기'));
    await tester.pumpAndSettle();
    // Half past midnight in Korea is already 1 December.
    expect(server.to('POST $path/faults').single.body, {
      'title': '출력이 줄었습니다', 'alertCode': 'DI_a001', 'serious': true, 'startedOn': '2026-12-01', 'notifiedOn': null, 'closed': false, 'repairs': <Json>[],
    });
    // It goes on to what to do about it.
    expect(find.text('수리 요청 글 만들기'), findsOneWidget);
  });

  testWidgets('a record needs a symptom', (tester) async {
    final server = await open(tester, view);
    await tester.tap(find.text('고장 적기'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), '  ');
    await tester.tap(find.text('저장하기'));
    await tester.pumpAndSettle();
    expect(find.text('증상을 적어 주세요.'), findsOneWidget);
    expect(server.to('POST $path/faults'), isEmpty);
  });

  testWidgets('the text to send is copied as the server wrote it', (tester) async {
    final copied = <Object?>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied.add((call.arguments as Map)['text']);
      return null;
    });
    addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
    final server = await open(tester, () => view(faults: [fault(step: 'CAN_APPLY', notifiedOn: '2026-11-02')]),
        more: {'GET $path/faults/f1/document': ok({'text': '[하자재발통보서에 옮겨 적을 내용]'})});
    await tester.tap(find.text('화면이 꺼짐'));
    await tester.pumpAndSettle();
    expect(says('2028년 5월 23일까지'), findsOneWidget);
    await tester.tap(find.text('통보서에 쓸 내용 만들기'));
    await tester.pumpAndSettle();
    expect(server.to('GET $path/faults/f1/document').single.query, {'kind': 'notice'});
    await tester.tap(find.text('복사하기'));
    await tester.pumpAndSettle();
    expect(copied, ['[하자재발통보서에 옮겨 적을 내용]']);
    expect(find.text('복사했습니다'), findsOneWidget);
  });

  test('a fault with a deadline running comes first, and a solved one never', () {
    Warranty of(List<Json> faults) => Warranty.fromJson(view(faults: faults));
    expect(of([fault(step: 'NOTIFY'), fault(step: 'CAN_APPLY')]).pressing?.step, FaultStep.canApply);
    expect(of([fault(step: 'WATCH'), fault(step: 'CLOSED', closed: true)]).pressing, isNull);
  });
}
