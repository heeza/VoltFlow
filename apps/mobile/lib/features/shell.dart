import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../l10n/l10n.dart';
import '../core/config.dart';
import '../core/providers.dart';
import '../core/theme.dart';
import '../demo/tour.dart';
import '../widgets/common.dart';
import '../widgets/icons.dart';
import 'alerts/alerts_screen.dart';
import 'car/car_screen.dart';
import 'car/sheets.dart';
import 'car/share_intent.dart';
import 'charging/charging_screen.dart';
import 'drives/drives_screen.dart';
import 'garage3d/garage_screen.dart';
import 'push/push_platform.dart';

/// The four tabs. On the car tab the lights go out while the car sleeps.
class Shell extends ConsumerStatefulWidget {
  const Shell({super.key});
  @override
  ConsumerState<Shell> createState() => _ShellState();
}

class _ShellState extends ConsumerState<Shell> {
  static List<(VfIcon, String)> get _tabs => [(VfIcon.car, tr.tabCar), (VfIcon.bolt, tr.tabCharging), (VfIcon.road, tr.tabDrives), (VfIcon.bell, tr.tabAlerts)];
  int _tab = 0;
  late final StreamSubscription<String> _opened;
  late final StreamSubscription<void> _received;

  @override
  void initState() {
    super.initState();
    // Text shared from a map app opens the send sheet with that text.
    ShareIntent.listen((text) {
      if (mounted) showGarageSheet<void>(context, (_) => NavSheet(initialText: text));
    });
    final phone = ref.read(pushPlatformProvider);
    _received = phone.received.listen((_) => _reloadAlerts());
    _opened = phone.opened().listen((vehicleId) {
      if (!mounted) return;
      Navigator.of(context).popUntil((route) => route.isFirst);
      ref.read(selectedVehicleProvider.notifier).select(vehicleId);
      _reloadAlerts();
      setState(() => _tab = 3);
    });
  }

  @override
  void dispose() {
    ShareIntent.stop();
    _opened.cancel();
    _received.cancel();
    super.dispose();
  }

  void _reloadAlerts() {
    ref.invalidate(unreadCountProvider);
    ref.invalidate(alertsProvider);
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(minuteProvider);
    final now = ref.watch(clockProvider)();
    final asleep = ref.watch(vehicleStateProvider.select((s) => s.value?.asleepAt(now) ?? false));
    final dark = Theme.of(context).brightness == Brightness.dark || (_tab == 0 && (asleep || AppConfig.garage3d));
    return AnimatedTheme(
      data: garageTheme(dark ? Garage.dark : Garage.light),
      duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 600),
      child: Builder(builder: (context) {
        final g = context.garage;
        return AnnotatedRegion<SystemUiOverlayStyle>(
          value: dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
          child: Scaffold(
            body: switch (_tab) {
              0 => AppConfig.garage3d ? GarageScreen(key: ValueKey(languageTag)) : const CarScreen(),
              1 => const ChargingScreen(),
              2 => const DrivesScreen(),
              _ => const AlertsScreen(),
            },
            bottomNavigationBar: Column(mainAxisSize: MainAxisSize.min, children: [
              const TourBar(),
              Material(
                color: g.wall,
                child: SafeArea(
                  top: false,
                  child: DecoratedBox(
                    decoration: BoxDecoration(border: Border(top: BorderSide(color: g.line))),
                    child: Row(children: [for (final (i, tab) in _tabs.indexed) _item(context, i, tab.$1, tab.$2)]),
                  ),
                ),
              ),
            ]),
          ),
        );
      }),
    );
  }

  Widget _item(BuildContext context, int index, VfIcon icon, String label) {
    final g = context.garage;
    final on = index == _tab;
    final unread = index == 3 ? ref.watch(unreadCountProvider).value ?? 0 : 0;
    return Expanded(
      child: Semantics(
        selected: on,
        button: true,
        label: unread > 0 ? tr.unread(label: label, n: unread) : label,
        excludeSemantics: true,
        child: InkWell(
          onTap: () => setState(() => _tab = index),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(4, 9, 4, 8),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Stack(clipBehavior: Clip.none, children: [
                VfIconView(icon, size: 26, color: on ? g.ink : g.sub, fill: on ? Garage.yellow : null),
                if (unread > 0)
                  Positioned(
                    right: -3,
                    top: -2,
                    child: Container(width: 10, height: 10, decoration: BoxDecoration(color: const Color(0xFFD43D2A), shape: BoxShape.circle, border: Border.all(color: g.wall, width: 2))),
                  ),
              ]),
              const SizedBox(height: 3),
              Text(label, style: Type.small.copyWith(fontSize: 12, color: on ? g.ink : g.sub, fontWeight: on ? FontWeight.w800 : FontWeight.w600)),
            ]),
          ),
        ),
      ),
    );
  }
}
