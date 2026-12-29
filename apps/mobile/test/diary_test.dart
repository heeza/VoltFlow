import 'dart:io';
import 'dart:ui' show ImageByteFormat;

import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:voltflow/app.dart';
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/core/models.dart' hide Page;
import 'package:voltflow/core/providers.dart';
import 'package:voltflow/core/session.dart';
import 'package:voltflow/demo/demo.dart';
import 'package:voltflow/demo/demo_server.dart';
import 'package:voltflow/features/diary/diary.dart';
import 'package:voltflow/features/diary/diary_screen.dart';
import 'package:voltflow/features/diary/outing.dart';
import 'package:voltflow/features/diary/outing_screen.dart';
import 'package:voltflow/features/diary/phone_photos.dart';
import 'package:voltflow/widgets/common.dart';

import 'support.dart';

const _home = (lat: 37.3000, lng: 127.0600), _work = (lat: 37.4020, lng: 127.1080), _sea = (lat: 37.9105, lng: 128.8205), _cafe = (lat: 37.7718, lng: 128.9475);
final _places = [
  Place.fromJson({'id': 'h', 'name': '집', 'locationType': 'HOME', 'lat': _home.lat, 'lng': _home.lng, 'radiusMeters': 150, 'customPriceKrw': null}),
  Place.fromJson({'id': 'w', 'name': '회사', 'locationType': 'WORK', 'lat': _work.lat, 'lng': _work.lng, 'radiusMeters': 150, 'customPriceKrw': null}),
];

/// A time on that day of December in Korea.
DateTime _kst(int day, int hour, [int minute = 0]) => DateTime.utc(2026, 12, day, hour - 9, minute);

Drive _drive(String id, DateTime start, int minutes, ({double lat, double lng})? from, ({double lat, double lng})? to, {double km = 10}) => Drive.fromJson({
      'id': id, 'startedAt': start.toIso8601String(), 'distanceKm': km, 'durationMin': minutes, 'efficiencyWhPerKm': 150, 'socUsed': 2, 'avgOutsideTempC': 3,
      'startLat': from?.lat, 'startLng': from?.lng, 'endLat': to?.lat, 'endLng': to?.lng,
    });

void main() {
  setUpAll(loadAppFont);
  late Directory root;
  setUp(() => root = Directory.systemTemp.createTempSync('diary-test'));
  tearDown(() => root.deleteSync(recursive: true));

  group('outings', () {
    test('one day is one outing, and coming home ends it', () {
      final all = outingsOf([
        _drive('c', _kst(19, 15), 160, _cafe, _home), _drive('a', _kst(19, 5), 150, _home, _sea), _drive('b', _kst(19, 9), 25, _sea, _cafe),
        _drive('d', _kst(21, 8), 20, _home, _work), _drive('e', _kst(21, 19), 20, _work, _home),
      ], _places);
      expect(all.map((o) => o.id), ['d', 'a']);
      expect((all[0].routine, all[0].trip), (true, false));
      expect((all[1].routine, all[1].trip, all[1].cameHome, all[1].days), (false, true, true, 1));
      expect(all[1].visits.map((s) => s.id), ['a', 'b']);
      expect(all[1].km, 30);
    });

    test('a short wait joins two drives, unless something is kept there', () {
      final drives = [_drive('a', _kst(19, 9), 60, _home, _work), _drive('b', _kst(19, 11), 30, _work, _cafe), _drive('c', _kst(19, 11, 36), 30, _cafe, _sea)];
      expect(outingsOf(drives, _places).single.stops.map((s) => s.id), ['a', 'c']);
      expect(outingsOf(drives, _places).single.stops.last.leg.minutes, 60);
      expect(outingsOf(drives, _places, kept: (id) => id == 'b').single.stops.map((s) => s.id), ['a', 'b', 'c']);
    });

    test('a night away keeps the trip together; a night at home does not', () {
      final away = [_drive('a', _kst(18, 18), 150, _home, _sea), _drive('b', _kst(19, 10), 25, _sea, _cafe), _drive('c', _kst(20, 14), 160, _cafe, _home)];
      final trip = outingsOf(away, _places).single;
      expect((trip.days, trip.cameHome, trip.visits.length), (3, true, 2));
      expect(outingsOf([_drive('a', _kst(18, 18), 20, _work, _home), _drive('b', _kst(19, 10), 20, _home, _work)], _places).length, 2);
      // Back after midnight from somewhere near.
      final late = [_drive('a', _kst(18, 20), 20, _home, _work), _drive('b', _kst(19, 0, 30), 20, _work, _home)];
      expect(outingsOf(late, _places).length, 1);
    });

    test('without a saved home, the way back to the start ends it', () {
      final outing = outingsOf([_drive('a', _kst(19, 9), 60, _home, _sea), _drive('b', _kst(19, 15), 60, _sea, _home)], const []).single;
      expect((outing.cameHome, outing.visits.length, outing.trip), (true, 1, true));
    });

    test('without a location the calendar decides', () {
      final all = outingsOf([_drive('a', _kst(18, 9), 20, null, null), _drive('b', _kst(18, 19), 20, null, null), _drive('c', _kst(19, 9), 20, null, null)], _places);
      expect(all.map((o) => o.stops.length), [1, 2]);
      expect(all.every((o) => !o.trip && !o.routine), isTrue);
    });

    test('a photo goes to the stop that its time says', () {
      final outing = outingsOf([_drive('a', _kst(19, 5), 120, _home, _sea), _drive('b', _kst(19, 9), 60, _sea, _cafe), _drive('c', _kst(19, 15), 120, _cafe, _home)], _places).single;
      String? at(int hour, [int minute = 0]) => stopAt(outing, _kst(19, hour, minute), now)?.id;
      expect(at(4, 59), isNull);
      expect(at(6), 'a');
      expect(at(8), 'a');
      expect(at(9, 4), 'a', reason: 'walking back to the car');
      expect(at(9, 20), 'a');
      expect(at(9, 45), 'b');
      expect(at(12), 'b');
      expect(at(16), 'b', reason: 'on the way home');
      expect(at(17, 30), isNull);
    });

    test('the ground has the light of the hour', () {
      final point = (lat: 37.5, lng: 127.0);
      expect([for (final h in [3, 7, 8, 10, 12, 16, 18, 21]) Sky.at(_kst(21, h), GeoPoint(point.lat, point.lng))],
          [Sky.night, Sky.before, Sky.sunrise, Sky.morning, Sky.noon, Sky.after, Sky.night, Sky.night]);
      // The highest the sun gets on the longest day, 90 - 37.5 + 23.4.
      expect(sunHeight(DateTime.utc(2026, 6, 21, 3, 34), 37.5, 127), closeTo(75.9, .5));
    });
  });

  group('what is kept', () {
    late FakePhotos phone;
    late ProviderContainer container;
    final outing = outingsOf([_drive('a', _kst(19, 5), 120, _home, _sea), _drive('b', _kst(19, 15), 160, _sea, _home)], _places).single;

    Future<DiaryBook> open() async {
      container = ProviderContainer(overrides: [
        phonePhotosProvider.overrideWithValue(phone),
        clockProvider.overrideWithValue(() => now),
        vehicleProvider.overrideWithValue(Vehicle.fromJson({'id': 'car', 'displayName': '차', 'virtualKeyPaired': true, 'telemetryEnabled': true})),
      ]);
      addTearDown(container.dispose);
      container.listen(diaryProvider, (_, _) {});
      await container.read(diaryProvider.future);
      return container.read(diaryProvider.notifier);
    }

    Diary diary() => container.read(diaryProvider).value!;
    setUp(() => phone = FakePhotos(root));

    test('photos and words are there after a restart, and the same photo is taken once', () async {
      var book = await open();
      final picked = [(ref: '1', taken: _kst(19, 8)), (ref: '2', taken: _kst(20, 8)), (ref: '3', taken: null)];
      final first = await book.add(outing, picked);
      expect((first.added.length, first.left), (1, 2));
      await book.add(outing, picked);
      await book.write(outing, 'a', '파도가 높았다.');
      await book.retitle(outing, '  바다 ');
      expect(diary().photos.length, 1);

      book = await open();
      expect(diary().lines, {'a': '파도가 높았다.'});
      expect(outingTitle(outing, diary()), '바다');
      expect(diary().placed(outing, now).keys, ['a']);
      expect(File(book.pathOf(diary().photos.single)).existsSync(), isTrue);
      // The outing opens without the server too.
      expect(outingsOf(diary().drives.values.map((d) => Drive.fromJson(d as Json)), _places).single.id, 'a');

      final photo = diary().photos.single;
      await book.remove(photo);
      expect(File(book.pathOf(photo)).existsSync(), isFalse);
    });

    test('a photo without a time can be put at a stop by hand', () async {
      final book = await open();
      await book.add(outing, [(ref: '3', taken: null)], stop: 'a');
      expect(diary().placed(outing, now)['a']!.length, 1);
    });

    test('a broken file falls back to the state before it', () async {
      final book = await open();
      await book.write(outing, 'a', '하나');
      await book.write(outing, 'a', '둘');
      File('${root.path}/diary/car/diary.json').writeAsStringSync('{"photos": [');
      await open();
      expect(diary().lines['a'], '하나');
    });

    test('a backup brings everything to another phone and never replaces what is there', () async {
      final book = await open();
      await book.add(outing, [(ref: '1', taken: _kst(19, 8))]);
      await book.write(outing, 'a', '옛 글');
      final file = await book.pack();

      phone = FakePhotos(Directory('${root.path}/other')..createSync());
      final other = await open();
      expect(await other.unpack(file.path), 1);
      expect(diary().lines['a'], '옛 글');
      expect(File(other.pathOf(diary().photos.single)).readAsStringSync(), 'photo 1');
      await other.write(outing, 'a', '새 글');
      expect(await other.unpack(file.path), 0);
      expect(diary().lines['a'], '새 글');

      final junk = File('${root.path}/junk')..writeAsStringSync('not a zip');
      await expectLater(other.unpack(junk.path), throwsA(isA<NotADiary>()));
      file.parent.deleteSync(recursive: true);
    });

    test('taking back the consent to the location leaves no place behind', () async {
      final book = await open();
      await book.write(outing, 'a', '글');
      await book.findNames(outing);
      expect(diary().found['a'], {'city': '강릉시', 'spot': '주문진읍'});
      await DiaryBook.forgetPlaces(Directory('${root.path}/diary'));
      final text = File('${root.path}/diary/car/diary.json').readAsStringSync();
      expect(text, isNot(contains('37.9')));
      expect(text, isNot(contains('강릉')));
      await open();
      expect(diary().lines['a'], '글');
      expect(outingsOf(diary().drives.values.map((d) => Drive.fromJson(d as Json)), _places).single.km, 20);
    });
  });

  testWidgets('from the drives to a day with photos', (tester) async {
    final phone = FakePhotos(root);
    // Without pictures from outside, a plain file does: the screen then shows an empty bay.
    phone.picture = _shots == '' ? null : (ref) => '$_shots/p/$ref.jpg';
    phone.photos = [
      for (final (ref, hour, minute) in [('sea1', 7, 38), ('sea2', 7, 52), ('sea3', 8, 4), ('tofu', 9, 12), ('cafe1', 10, 24), ('cafe2', 10, 25), ('hill2', 14, 49), ('hill1', 15, 1), ('kiwi', 23, 40)])
        (ref: ref, taken: _kst(19, hour, minute)),
    ];
    const size = Size(412, 915);
    tester.view
      ..physicalSize = _shots == '' ? size : size * 2
      ..devicePixelRatio = _shots == '' ? 1 : 2;
    addTearDown(tester.view.reset);
    final server = DemoServer(clock: () => now), boundary = GlobalKey();

    /// Files and pictures need the real clock.
    Future<void> settle([int rounds = 6]) async {
      for (var i = 0; i < rounds; i++) {
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 60)));
        await tester.pump(const Duration(milliseconds: 250));
      }
    }

    Future<void> shoot(String name) async {
      if (_shots == '') return;
      await settle(3);
      await tester.runAsync(() async {
        final image = await (boundary.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
        File('$_shots/$name.png').writeAsBytesSync((await image.toByteData(format: ImageByteFormat.png))!.buffer.asUint8List());
      });
    }

    await tester.pumpWidget(RepaintBoundary(
      key: boundary,
      child: demoApp(server, (messenger) => VoltFlowApp(messenger: messenger), more: [
        tokenStoreProvider.overrideWithValue(MemoryTokens(const Tokens('demo', 'demo'))),
        clockProvider.overrideWithValue(() => now),
        phonePhotosProvider.overrideWithValue(phone),
      ]),
    ));
    await settle();
    await tester.tap(find.text('주행').last);
    await settle();
    await tester.drag(find.byType(Scrollable).first, const Offset(0, -330));
    await settle();
    await shoot('1-drives');
    expect(find.text('주행 일기'), findsOneWidget);
    await tester.tap(find.text('사진 넣기'));
    await settle();
    await shoot('2-empty');
    expect(find.text(keepWords('강릉에 다녀온 날')), findsWidgets);

    await tester.tap(find.widgetWithText(BigButton, '사진 넣기'));
    final page = find.byType(Scrollable).first, scroll = tester.state<ScrollableState>(page).position;
    for (var i = 0; i < 60 && scroll.pixels < 900; i++) {
      await settle(1);
    }
    await shoot('3-tour');
    final said = find.text(keepWords('사진 8장을 제자리에 넣었습니다. 1장은 이 주행과 시각이 맞지 않아 넣지 않았습니다.'));
    for (var i = 0; i < 60 && said.evaluate().isEmpty; i++) {
      await settle(1);
    }
    expect(said, findsOneWidget);
    await settle(24);
    final container = ProviderScope.containerOf(tester.element(find.byType(OutingScreen)));
    expect(container.read(diaryProvider).value!.placed(container.read(outingsProvider).firstWhere((o) => o.trip), now).map((k, v) => MapEntry(k, v.length)),
        {'sea0': 3, 'sea1': 1, 'sea2': 2, 'sea3': 2});

    scroll.jumpTo(620);
    await settle();
    await tester.enterText(find.byType(TextField).first, '구름 때문에 못 볼 줄 알았는데 딱 5분 열렸다.');
    tester.testTextInput.hide();
    FocusManager.instance.primaryFocus?.unfocus();
    await settle();
    expect(container.read(diaryProvider).value!.lines['sea0'], startsWith('구름'));
    for (final (i, at) in [0.0, 640.0, 1330.0, 1980.0, 2700.0, 9999.0].indexed) {
      scroll.jumpTo(at.clamp(0, scroll.maxScrollExtent));
      await settle();
      await shoot('4-day-$i');
    }
    expect(find.text(keepWords('우리 아파트에 도착')), findsOneWidget);

    // A photo on its own, and out of the diary again.
    scroll.jumpTo(700);
    await settle();
    await tester.tapAt(tester.getCenter(find.byType(Image).first));
    await settle();
    await shoot('5-photo');
    await tester.tap(find.text('일기에서 빼기'));
    await settle();
    await tester.tap(find.widgetWithText(BigButton, '일기에서 빼기'));
    await settle();
    expect(container.read(diaryProvider).value!.photos.length, 7);

    await tester.tapAt(const Offset(33, 31));
    await settle();
    await shoot('6-back');
    await tester.tap(find.text('모두 보기'));
    await settle();
    await shoot('6-list');
    await tester.tap(find.text('일상'));
    await settle();
    expect(find.text(keepWords('강릉에 다녀온 날')).hitTestable(), findsNothing);
    await tester.tap(find.text('여행'));
    await settle();
    expect(find.text(keepWords('출퇴근과 짧은 외출')).hitTestable(), findsNothing);
    await tester.pumpWidget(const SizedBox());
    await settle(3);
  });

  for (final (size, scale, kept) in const [(Size(320, 568), 1.0, true), (Size(360, 640), 1.3, false), (Size(390, 844), 2.0, true), (Size(820, 1180), 1.0, true)]) {
    testWidgets('a day fits on ${size.width.toInt()}x${size.height.toInt()} with text at ${scale}x', (tester) async {
      tester.view
        ..physicalSize = size
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await tester.pumpWidget(demoApp(DemoServer(clock: () => now), (messenger) => VoltFlowApp(messenger: messenger), more: [
        tokenStoreProvider.overrideWithValue(MemoryTokens(const Tokens('demo', 'demo'))),
        clockProvider.overrideWithValue(() => now),
        phonePhotosProvider.overrideWithValue(FakePhotos(root)),
        if (kept) diaryProvider.overrideWith(KeptDiary.new),
      ]));
      Future<void> settle() async {
        for (var i = 0; i < 8; i++) {
          await tester.pump(const Duration(milliseconds: 200));
        }
      }

      await settle();
      await tester.tap(find.text('주행').last);
      await settle();
      await tester.scrollUntilVisible(find.text('모두 보기'), 150, scrollable: find.byType(Scrollable).first);
      await tester.ensureVisible(find.text('모두 보기'));
      await tester.pump();
      await tester.tap(find.text('모두 보기'));
      await settle();
      final title = find.descendant(of: find.byType(DiaryScreen), matching: find.byType(OutingCard));
      await tester.scrollUntilVisible(title, 100, scrollable: find.descendant(of: find.byType(DiaryScreen), matching: find.byType(Scrollable)).first);
      await tester.ensureVisible(title);
      await tester.pump();
      await tester.tap(title);
      await settle();
      final page = tester.state<ScrollableState>(find.descendant(of: find.byType(OutingScreen), matching: find.byType(Scrollable)).first).position;
      page.jumpTo(page.maxScrollExtent);
      await settle();
      expect(find.text(keepWords('우리 아파트에 도착')).hitTestable(), findsOneWidget);
    });
  }
}

/// `--dart-define=SHOTS=<folder>` writes pictures of the screens there, with the photos from its folder p.
const _shots = String.fromEnvironment('SHOTS');
