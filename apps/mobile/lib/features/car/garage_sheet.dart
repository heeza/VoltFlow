import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/providers.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../insurance/insurance_screen.dart';
import '../settings/settings_screen.dart';
import '../warranty/warranty_screen.dart';

/// Which car, and the way to its warranty, its insurance and the settings.
class GarageSheet extends ConsumerWidget {
  const GarageSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final current = ref.watch(vehicleProvider);
    return SheetBody(title: tr.myCar, children: [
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
        title: tr.warranty,
        detail: tr.warrantyWhat,
        trailing: const VfIconView(VfIcon.next, size: 20),
        onTap: () {
          final navigator = Navigator.of(context)..pop();
          navigator.push(MaterialPageRoute<void>(builder: (_) => const WarrantyScreen()));
        },
      ),
      InfoRow(
        title: tr.insurance,
        detail: tr.insuranceWhat,
        trailing: const VfIconView(VfIcon.next, size: 20),
        onTap: () {
          final navigator = Navigator.of(context)..pop();
          navigator.push(MaterialPageRoute<void>(builder: (_) => const InsuranceScreen()));
        },
      ),
      InfoRow(
        title: tr.settings,
        detail: tr.settingsWhat,
        trailing: const VfIconView(VfIcon.next, size: 20),
        onTap: () {
          final navigator = Navigator.of(context)..pop();
          navigator.push(MaterialPageRoute<void>(builder: (_) => const SettingsScreen()));
        },
      ),
    ]);
  }
}
