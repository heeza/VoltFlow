import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';

/// The language of the app. The English word stays beside the title, for someone who cannot read the current language.
class LanguageRow extends ConsumerWidget {
  const LanguageRow({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => InfoRow(
        title: languageTag == 'en' ? tr.language : '${tr.language} (Language)',
        value: languages[ref.watch(languageProvider)],
        trailing: const VfIconView(VfIcon.next, size: 20),
        onTap: () => showGarageSheet<void>(context, (_) => const LanguageSheet()),
      );
}

class LanguageSheet extends ConsumerWidget {
  const LanguageSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(languageProvider);
    Widget row(String? tag, String name) => InfoRow(
          divider: tag != null,
          title: name,
          trailing: LanguageChoice.picked == tag ? const VfIconView(VfIcon.check) : null,
          onTap: () {
            ref.read(languageProvider.notifier).pick(tag);
            Navigator.pop(context);
          },
        );
    return SheetBody(title: tr.language, children: [
      row(null, tr.languageSystem),
      for (final MapEntry(key: tag, value: name) in languages.entries) row(tag, name),
    ]);
  }
}
