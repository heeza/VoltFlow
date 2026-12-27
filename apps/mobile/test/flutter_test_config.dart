import 'dart:async';

import 'package:voltflow/l10n/l10n.dart';

/// The tests read the Korean screens. test/l10n_test.dart goes through the other languages.
Future<void> testExecutable(FutureOr<void> Function() run) async {
  LanguageChoice.picked = 'ko';
  useLanguage('ko');
  await run();
}
