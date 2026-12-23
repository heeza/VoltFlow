import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/providers.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../settings/settings_screen.dart';

/// Which car, and the way to settings.
class GarageSheet extends ConsumerWidget {
  const GarageSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final current = ref.watch(vehicleProvider);
    return SheetBody(title: '내 차', children: [
      for (final vehicle in ref.watch(vehiclesProvider).value ?? const [])
        InfoRow(
          title: vehicle.name,
          trailing: vehicle.id == current?.id ? const VfIconView(VfIcon.check) : null,
          onTap: () {
            ref.read(selectedVehicleProvider.notifier).select(vehicle.id);
            Navigator.pop(context);
          },
        ),
      InfoRow(
        title: '설정',
        detail: '알림, 장소, 테슬라 연결, 계정',
        trailing: const VfIconView(VfIcon.next, size: 20),
        onTap: () {
          final navigator = Navigator.of(context)..pop();
          navigator.push(MaterialPageRoute<void>(builder: (_) => const SettingsScreen()));
        },
      ),
    ]);
  }
}
