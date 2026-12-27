import 'dart:async';
import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'generated/words.dart';

export 'generated/words.dart' show Words;

/// The languages of the app, each under its own name, in the order of the list in the settings.
const languages = {
  'ko': '한국어',
  'en': 'English',
  'ja': '日本語',
  'zh': '简体中文',
  'zh-Hant': '繁體中文',
  'de': 'Deutsch',
  'fr': 'Français',
  'es': 'Español',
  'it': 'Italiano',
  'nl': 'Nederlands',
};

/// Regions that write Chinese with traditional characters, for phones that name no script.
const _traditional = {'TW', 'HK', 'MO'};

/// The first of the phone's languages that the app speaks, or English.
String languageFor(List<Locale> preferred) {
  for (final locale in preferred) {
    if (locale.languageCode == 'zh') {
      final traditional = locale.scriptCode == null ? _traditional.contains(locale.countryCode) : locale.scriptCode == 'Hant';
      return traditional ? 'zh-Hant' : 'zh';
    }
    if (languages.containsKey(locale.languageCode)) return locale.languageCode;
  }
  return 'en';
}

Locale localeOf(String tag) => tag == 'zh-Hant' ? const Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant') : Locale(tag);

String? _tag;
Words? _words;

/// The language in use, as the server and the city page know it.
String get languageTag => _tag ?? useLanguage(languageFor(PlatformDispatcher.instance.locales));

/// The words of the language in use. Code without a [BuildContext] needs them too, so they are not looked up in the tree;
/// [Retranslate] redraws everything when the language changes.
Words get tr {
  languageTag;
  return _words!;
}

/// The name of the language in the date and number tables.
String get intlLocale => languageTag == 'zh-Hant' ? 'zh_TW' : languageTag;

String useLanguage(String tag) {
  unawaited(initializeDateFormatting());
  _words = lookupWords(localeOf(tag));
  return _tag = tag;
}

final languageProvider = NotifierProvider<LanguageChoice, String>(LanguageChoice.new);

/// The language in use. It follows the phone until one is picked in the settings.
class LanguageChoice extends Notifier<String> with WidgetsBindingObserver {
  static const _storage = FlutterSecureStorage();
  static const _key = 'language';

  /// The language picked on this phone, or null to follow the phone.
  static String? picked;

  /// Before the first frame, so that the app does not start in one language and go on in another.
  static Future<void> load() async {
    try {
      final saved = await _storage.read(key: _key);
      picked = languages.containsKey(saved) ? saved : null;
    } on PlatformException {
      picked = null;
    }
  }

  @override
  String build() {
    WidgetsBinding.instance.addObserver(this);
    ref.onDispose(() => WidgetsBinding.instance.removeObserver(this));
    return _current();
  }

  String _current() => useLanguage(picked ?? languageFor(WidgetsBinding.instance.platformDispatcher.locales));

  @override
  void didChangeLocales(List<Locale>? locales) => state = _current();

  Future<void> pick(String? tag) async {
    picked = tag;
    state = _current();
    try {
      await _storage.write(key: _key, value: tag);
    } on PlatformException {
      // The language still holds until the app closes.
    }
  }
}

/// Redraws every widget below it when the language changes. Most of them are const or take no notice of the locale.
class Retranslate extends StatefulWidget {
  const Retranslate(this.language, {super.key, required this.child});
  final String language;
  final Widget child;

  @override
  State<Retranslate> createState() => _RetranslateState();
}

class _RetranslateState extends State<Retranslate> {
  @override
  void didUpdateWidget(Retranslate old) {
    super.didUpdateWidget(old);
    if (old.language == widget.language) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      void redraw(Element element) {
        element
          ..markNeedsBuild()
          ..visitChildren(redraw);
      }

      (context as Element).visitChildren(redraw);
    });
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
