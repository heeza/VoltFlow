import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import 'push.dart';
import 'push_platform.dart';

/// Shown only while this phone does not receive pushes and something can be done about it.
class PushRow extends ConsumerWidget {
  const PushRow({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final status = ref.watch(pushProvider).value;
    final (String detail, String action, Future<void> Function() onTap)? row = switch (status) {
      PushStatus.ask => (tr.pushAsk, tr.turnOn, ref.read(pushProvider.notifier).turnOn),
      PushStatus.off => (tr.pushOff, tr.openSettings, ref.read(pushPlatformProvider).openSettings),
      _ => null,
    };
    if (status == PushStatus.taken) {
      return InfoRow(divider: false, title: tr.pushTitle, detail: tr.pushTaken);
    }
    if (row == null) return const SizedBox();
    return InfoRow(
      divider: false,
      title: tr.pushTitle,
      detail: row.$1,
      trailing: TextButton(onPressed: row.$3, child: Text(row.$2, style: Type.strong.copyWith(color: context.garage.ink))),
    );
  }
}
