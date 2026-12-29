import 'dart:io';

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' show ButtonStyleButton, InkWell;
import 'package:voltflow/app.dart';
import 'package:voltflow/core/api_client.dart';
import 'package:voltflow/core/providers.dart';
import 'package:voltflow/core/session.dart';
import 'package:voltflow/demo/demo.dart';
import 'package:voltflow/demo/demo_server.dart';
import 'package:voltflow/features/diary/diary.dart';
import 'package:voltflow/features/diary/diary_screen.dart';
import 'package:voltflow/features/diary/phone_photos.dart';
import 'package:voltflow/features/push/push_platform.dart';
import 'package:voltflow/l10n/l10n.dart';

import 'support.dart';

/// The sample car's screens in every language, on a narrow phone. A text that does not fit throws.
/// `--dart-define=EVERY_LANGUAGE=true` opens every sheet in all of them; do that after changing a translation.
void main() {
  setUpAll(loadAppFont);

  Future<void> settle(WidgetTester tester) async {
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 300));
    }
    // Some screens never come to rest, such as a car that is charging.
    for (var i = 0; i < 20 && tester.binding.hasScheduledFrame; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  final targets = find.byWidgetPredicate((w) =>
      w is GestureDetector && w.onTap != null || w is InkWell && w.onTap != null || w is ButtonStyleButton && w.onPressed != null).hitTestable();

  Future<void> open(WidgetTester tester, {bool signedIn = true, double height = 2400, void Function(DemoServer)? change, bool diary = false}) async {
    final server = DemoServer(clock: () => now);
    change?.call(server);
    tester.view
      ..physicalSize = Size(360, height)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(demoApp(server, (messenger) => VoltFlowApp(messenger: messenger), more: [
      tokenStoreProvider.overrideWithValue(MemoryTokens(signedIn ? const Tokens('demo', 'demo') : null)),
      clockProvider.overrideWithValue(() => now),
      // The row for it stands only on Android phones.
      opensAloneProvider.overrideWith((_) => false),
      phonePhotosProvider.overrideWithValue(FakePhotos(Directory('/nowhere'))),
      if (diary) diaryProvider.overrideWith(KeptDiary.new),
    ]));
    await settle(tester);
  }

  for (final language in languages.keys) {
    final problems = <String>{};
    // Opening everything takes most of a minute per language, so by default only the longest words and a language without spaces do.
    final deep = const bool.fromEnvironment('EVERY_LANGUAGE') || {'de', 'fr', 'ja'}.contains(language);

    void look(WidgetTester tester, String where) {
      for (Object? error = tester.takeException(); error != null; error = tester.takeException()) {
        final text = error.toString();
        // The city is a web page, and tests have none.
        if (text.contains('WebViewPlatform')) continue;
        problems.add('$where: ${RegExp('(overflowed by.*|^.*)').firstMatch(text)?.group(0)}');
      }
      for (final element in find.byType(RichText).evaluate()) {
        final text = element.renderObject! as RenderParagraph;
        final words = text.text.toPlainText();
        // The longest word is wider than its place, so it is broken in the middle. Chinese breaks anywhere.
        if (!language.startsWith('zh') && text.softWrap && text.getMinIntrinsicWidth(double.infinity) > text.size.width + 1 && text.getMaxIntrinsicWidth(double.infinity) > text.size.width + 1) {
          problems.add('$where: broken "$words"');
        }
        if (text.didExceedMaxLines) problems.add('$where: cut "$words"');
      }
      if (language == 'ko') return;
      for (final text in tester.widgetList<RichText>(find.byType(RichText))) {
        // The owner has to say the discount's own name to a Korean insurer.
        final words = text.text.toPlainText().replaceAll('\u2060', '').replaceAll('안전운전 할인 특약', '');
        // The language list names each language in its own words.
        if (RegExp('[가-힣]').hasMatch(words) && words != languages['ko']) problems.add('$where: Korean "$words"');
      }
    }

    Future<void> speak(WidgetTester tester) async {
      LanguageChoice.picked = language;
      useLanguage(language);
      addTearDown(() {
        LanguageChoice.picked = 'ko';
        useLanguage('ko');
      });
      problems.clear();
    }

    testWidgets('$language fits on the sign-in screen', (tester) async {
      await speak(tester);
      await open(tester, signedIn: false, height: 740);
      look(tester, 'sign-in');
      expect(problems, isEmpty);
    });

    for (final (tab, name) in [(() => tr.tabCar), (() => tr.tabCharging), (() => tr.tabDrives), (() => tr.tabAlerts)].indexed) {
      testWidgets('$language fits on tab ${tab + 1}${deep ? ' and everything it opens' : ''}', (tester) async {
        await speak(tester);
        Future<void> start() async {
          await tester.pumpWidget(const SizedBox());
          await open(tester);
          await tester.tap(find.text(name()).last);
          await settle(tester);
        }

        await start();
        look(tester, name());
        if (!deep) return expect(problems, isEmpty);
        final count = targets.evaluate().length;
        for (var i = 0; i < count; i++) {
          if (i > 0) await start();
          if (i >= targets.evaluate().length) break;
          await tester.tapAt(tester.getCenter(targets.at(i)));
          await settle(tester);
          look(tester, '${name()} > $i');
        }
        expect(problems, isEmpty);
      });
    }

    testWidgets('$language fits in the settings${deep ? ' and everything they open' : ''}', (tester) async {
      await speak(tester);
      Future<void> start() async {
        await tester.pumpWidget(const SizedBox());
        await open(tester);
        await tester.tap(find.text(tr.modelName(code: 'Y')).first);
        await settle(tester);
        await tester.tap(find.text(tr.settings).last);
        await settle(tester);
      }

      await start();
      look(tester, 'settings');
      final count = deep ? targets.evaluate().length : 0;
      for (var i = 0; i < count; i++) {
        if (i > 0) await start();
        if (i >= targets.evaluate().length) break;
        await tester.tapAt(tester.getCenter(targets.at(i)));
        await settle(tester);
        look(tester, 'settings > $i');
      }
      expect(problems, isEmpty);
    });

    testWidgets('$language fits in the insurance guard${deep ? ' and everything it opens' : ''}', (tester) async {
      await speak(tester);
      // From the start, as a new owner sees it, and in each phase of a policy.
      final states = <String, void Function(DemoServer)>{
        'collect': (_) {},
        'new': (server) => server.dropPolicy(),
        'check': (server) => server.changePolicy({'checked': null, 'km': 520}),
        'low': (server) => server.changePolicy({'checked': {'at': now.toIso8601String(), 'km': 640, 'score': 40}}),
        'apply': (server) => server.changePolicy({'checked': {'at': now.toIso8601String(), 'km': 640, 'score': 92}}),
        'rest': (server) => server.changePolicy({'applied': true}),
      };
      for (final MapEntry(key: state, value: set) in states.entries) {
        Future<void> start() async {
          await tester.pumpWidget(const SizedBox());
          await open(tester, change: set);
          await tester.tap(find.text(tr.tabAlerts).last);
          await settle(tester);
          await tester.tap(find.text(tr.insurance).last);
          await settle(tester);
        }

        await start();
        look(tester, 'insurance $state');
        final count = deep && state != 'rest' ? targets.evaluate().length : 0;
        for (var i = 0; i < count; i++) {
          if (i > 0) await start();
          if (i >= targets.evaluate().length) break;
          await tester.tapAt(tester.getCenter(targets.at(i)));
          await settle(tester);
          look(tester, 'insurance $state > $i');
        }
      }
      expect(problems, isEmpty);
    });

    testWidgets('$language fits in the drive diary${deep ? ' and everything it opens' : ''}', (tester) async {
      await speak(tester);
      for (final kept in [false, true]) {
        for (final day in [false, true]) {
          Future<void> start() async {
            await tester.pumpWidget(const SizedBox());
            await open(tester, diary: kept);
            await tester.tap(find.text(tr.tabDrives).last);
            await settle(tester);
            await tester.tap(day ? find.byType(OutingCard) : find.text(tr.diaryAll));
            await settle(tester);
          }

          await start();
          final where = 'diary ${kept ? 'kept' : 'empty'}${day ? ' day' : ''}';
          look(tester, where);
          final count = deep ? targets.evaluate().length : 0;
          for (var i = 0; i < count; i++) {
            if (i > 0) await start();
            if (i >= targets.evaluate().length) break;
            await tester.tapAt(tester.getCenter(targets.at(i)));
            await settle(tester);
            look(tester, '$where > $i');
          }
        }
      }
      expect(problems, isEmpty);
    });

    for (final (tab, name) in [(() => tr.ctlTabDoors), (() => tr.ctlTabClimate), (() => tr.ctlTabCharge), (() => tr.ctlTabSecurity), (() => tr.ctlTabMore)].indexed) {
      testWidgets('$language fits on controls tab ${tab + 1}${deep ? ' and everything it opens' : ''}', (tester) async {
        await speak(tester);
        Future<void> start() async {
          await tester.pumpWidget(const SizedBox());
          await open(tester);
          await tester.tap(find.text(tr.ctlAll));
          await settle(tester);
          await tester.tap(find.text(name()).first);
          await settle(tester);
          if (tab != 3) return;
          await tester.tap(find.text(tr.ctlParentalPick));
          await settle(tester);
        }

        await start();
        look(tester, name());
        final count = deep ? targets.evaluate().length : 0;
        for (var i = 0; i < count; i++) {
          if (i > 0) await start();
          if (i >= targets.evaluate().length) break;
          await tester.tapAt(tester.getCenter(targets.at(i)));
          await settle(tester);
          look(tester, '${name()} > $i');
        }
        expect(problems, isEmpty);
      });
    }

    testWidgets('$language fits on the controls of a sleeping car', (tester) async {
      await speak(tester);
      await open(tester, change: (server) => server.showCar(DemoCar.asleep));
      await tester.tap(find.text(tr.ctlAll));
      await settle(tester);
      for (final name in [tr.ctlTabClimate, tr.ctlTabCharge, tr.ctlTabSecurity, tr.ctlTabMore]) {
        await tester.tap(find.text(name).first);
        await settle(tester);
        look(tester, name);
      }
      expect(problems, isEmpty);
    });

    testWidgets('$language fits in the warranty guard${deep ? ' and everything it opens' : ''}', (tester) async {
      await speak(tester);
      Future<void> start({bool fault = false}) async {
        await tester.pumpWidget(const SizedBox());
        await open(tester);
        await tester.tap(find.text(tr.tabAlerts).last);
        await settle(tester);
        await tester.tap(find.text(tr.warranty).last);
        await settle(tester);
        if (!fault) return;
        await tester.tap(find.text(tr.demoFault));
        await settle(tester);
      }

      for (final fault in [false, true]) {
        await start(fault: fault);
        look(tester, 'warranty${fault ? ' fault' : ''}');
        final count = deep ? targets.evaluate().length : 0;
        for (var i = 0; i < count; i++) {
          if (i > 0) await start(fault: fault);
          if (i >= targets.evaluate().length) break;
          await tester.tapAt(tester.getCenter(targets.at(i)));
          await settle(tester);
          look(tester, 'warranty${fault ? ' fault' : ''} > $i');
        }
      }
      expect(problems, isEmpty);
    });
  }
}
