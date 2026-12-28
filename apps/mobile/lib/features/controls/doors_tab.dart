import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../l10n/l10n.dart';
import '../../widgets/bay.dart';
import '../../widgets/car.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../car/car_screen.dart';
import 'controls.dart';
import 'parts.dart';

/// Whatever opens, blinks or sounds.
class DoorsTab extends ConsumerWidget {
  const DoorsTab(this.controls, {super.key});
  final Controls controls;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final live = ref.watch(vehicleStateProvider).value;
    final asleep = live?.asleepAt(ref.watch(clockProvider)()) ?? true;
    final lights = asleep ? 0.0 : 1.0, spot = live?.location;
    final far = !controls.homelinkNearby || spot == null;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      ClipRRect(
        borderRadius: BorderRadius.circular(18),
        child: SizedBox(
          height: 400,
          child: ParkingBay(
            level: live?.batteryLevel == null ? null : live!.batteryLevel! / 100,
            lights: lights,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Center(
                child: AspectRatio(
                  aspectRatio: CarView.aspectRatio,
                  child: Stack(fit: StackFit.expand, children: [
                    CarView(lights: lights, charging: live?.charging ?? false),
                    CarButtons(locked: live?.locked, dark: asleep),
                  ]),
                ),
              ),
            ),
          ),
        ),
      ),
      const SizedBox(height: 12),
      Panel(children: [
        _pair(context, tr.ctlWindows, {'windows_close': tr.ctlShut, 'windows_vent': tr.ctlVent}, controls.windowsOpen),
        _pair(context, tr.ctlPort, {'charge_port_close': tr.ctlShut, 'charge_port_open': tr.open}, controls.chargePortOpen, first: false),
        if (controls.sunroof) _pair(context, tr.ctlRoof, {'sunroof_close': tr.ctlShut, 'sunroof_vent': tr.ctlVent}, null, first: false),
        if (controls.cybertruck)
          _pair(context, tr.ctlCover, {'tonneau_close': tr.ctlShut, 'tonneau_stop': tr.ctlStop, 'tonneau_open': tr.open}, null, first: false),
      ]),
      Tiles([
        Tile(VfIcon.light, tr.ctlFlash, commands: const {'flash_lights'}, onTap: () => control(context, 'flash_lights', tr.ctlFlash)),
        Tile(VfIcon.horn, tr.ctlHorn, commands: const {'honk'}, onTap: () => control(context, 'honk', tr.ctlHorn)),
        Tile(VfIcon.start, tr.ctlStart, commands: const {'remote_start'}, onTap: () async {
          final sure = await confirm(context, title: tr.ctlStart, body: tr.ctlStartBody, action: tr.turnOn);
          if (sure && context.mounted) await control(context, 'remote_start', tr.ctlStart);
        }),
        if (controls.homelink)
          Tile(VfIcon.garage, tr.ctlGarage,
              state: far ? tr.ctlGarageFar : null,
              commands: const {'homelink'},
              onTap: far ? null : () => control(context, 'homelink', tr.ctlGarage, {'lat': spot.lat, 'lon': spot.lng})),
      ]),
    ]);
  }

  /// [commands] go from closed to open.
  Widget _pair(BuildContext context, String title, Map<String, String> commands, bool? open, {bool first = true}) => Padding(
        padding: EdgeInsets.only(top: first ? 0 : 18),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Expanded(child: Text(title, style: Type.strong)),
            if (open != null) Text(open ? tr.ctlOpen : tr.ctlClosed, style: Type.small.copyWith(color: context.garage.sub)),
          ]),
          const SizedBox(height: 8),
          Segments(commands,
              selected: open == null ? null : (open ? commands.keys.last : commands.keys.first),
              onPick: (command) => control(context, command, '$title, ${commands[command]}')),
        ]),
      );
}
