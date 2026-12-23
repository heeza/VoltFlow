import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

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
      PushStatus.ask => ('앱을 닫아도 차에 문제가 생기면 알려 드립니다', '켜기', ref.read(pushProvider.notifier).turnOn),
      PushStatus.off => ('폰 설정에서 VoltFlow 알림이 꺼져 있습니다', '설정 열기', ref.read(pushPlatformProvider).openSettings),
      _ => null,
    };
    if (status == PushStatus.taken) {
      return const InfoRow(divider: false, title: '이 폰으로 알림 받기', detail: '다른 계정이 이 폰으로 알림을 받고 있습니다. 그 계정에서 로그아웃한 뒤 앱을 다시 열어 주세요.');
    }
    if (row == null) return const SizedBox();
    return InfoRow(
      divider: false,
      title: '이 폰으로 알림 받기',
      detail: row.$1,
      trailing: TextButton(onPressed: row.$3, child: Text(row.$2, style: Type.strong.copyWith(color: context.garage.ink))),
    );
  }
}
