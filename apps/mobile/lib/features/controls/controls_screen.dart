import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import 'charge_tab.dart';
import 'climate_tab.dart';
import 'controls.dart';
import 'doors_tab.dart';
import 'more_tab.dart';
import 'security_tab.dart';

void openControls(BuildContext context) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ControlsScreen()));

/// Everything the car can be told to do.
class ControlsScreen extends ConsumerStatefulWidget {
  const ControlsScreen({super.key});
  @override
  ConsumerState<ControlsScreen> createState() => _ControlsScreenState();
}

class _ControlsScreenState extends ConsumerState<ControlsScreen> {
  int _tab = 0;

  static List<(VfIcon, String)> get _tabs => [
        (VfIcon.car, tr.ctlTabDoors),
        (VfIcon.fan, tr.ctlTabClimate),
        (VfIcon.bolt, tr.ctlTabCharge),
        (VfIcon.shield, tr.ctlTabSecurity),
        (VfIcon.play, tr.ctlTabMore),
      ];

  @override
  Widget build(BuildContext context) {
    final view = ref.watch(controlsProvider);
    final controls = view.value?.controls ?? const Controls({});
    // The doors come from the live state, so they need not wait.
    final waiting = _tab > 0 && view.isLoading && view.value?.controls == null;
    return Scaffold(
      appBar: AppBar(title: Text(tr.ctlAll)),
      body: SafeArea(
        top: false,
        child: Column(children: [
          _switcher(context),
          Expanded(
            child: ListView(
              key: ValueKey(_tab),
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
              children: [
                _Status(view),
                if (waiting)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 56),
                    child: Center(child: CircularProgressIndicator(color: Garage.green, semanticsLabel: tr.loading)),
                  )
                else
                  switch (_tab) {
                    0 => DoorsTab(controls),
                    1 => ClimateTab(controls),
                    2 => ChargeTab(controls),
                    3 => SecurityTab(controls),
                    _ => MoreTab(controls),
                  },
              ],
            ),
          ),
        ]),
      ),
    );
  }

  Widget _switcher(BuildContext context) {
    final g = context.garage;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
      child: Row(children: [
        for (final (i, (icon, label)) in _tabs.indexed)
          Expanded(
            child: Semantics(
              button: true,
              selected: i == _tab,
              child: InkWell(
                borderRadius: BorderRadius.circular(16),
                onTap: () => setState(() => _tab = i),
                child: AnimatedContainer(
                  duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 180),
                  padding: const EdgeInsets.fromLTRB(5, 10, 5, 8),
                  decoration: BoxDecoration(color: i == _tab ? Garage.yellow : Garage.yellow.withValues(alpha: 0), borderRadius: BorderRadius.circular(16)),
                  child: Column(children: [
                    VfIconView(icon, size: 24, color: i == _tab ? Garage.onYellow : g.sub),
                    const SizedBox(height: 4),
                    FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(label, style: Type.small.copyWith(fontWeight: FontWeight.w800, color: i == _tab ? Garage.onYellow : g.sub)),
                    ),
                  ]),
                ),
              ),
            ),
          ),
      ]),
    );
  }
}

/// How old the shown settings are, or why there are none.
class _Status extends ConsumerWidget {
  const _Status(this.view);
  final AsyncValue<ControlsView> view;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage;
    ref.watch(minuteProvider);
    final asleep = ref.watch(vehicleStateProvider).value?.asleepAt(ref.watch(clockProvider)()) ?? false;
    final text = view.isLoading
        ? tr.loading
        : switch (view) {
            AsyncValue(:final error?) => messageFor(error),
            AsyncValue(value: ControlsView(controls: _?, :final at)) => tr.ctlFresh(clock: clock(at)),
            AsyncValue(value: ControlsView(reason: 'vehicle_asleep')) => tr.ctlAsleep,
            AsyncValue(value: ControlsView(:final reason)) => commandFailure(CommandResult.refused(reason)),
            _ => tr.loading,
          };
    final canAsk = !view.isLoading && !(asleep && view.value?.controls == null);
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 48),
      child: Padding(
        padding: const EdgeInsets.only(left: 4),
        child: Row(children: [
          Expanded(child: Prose(text, style: Type.small.copyWith(color: g.sub))),
          if (canAsk)
            TextButton.icon(
              onPressed: () => ref.invalidate(controlsProvider),
              icon: VfIconView(VfIcon.refresh, size: 18, color: g.ink),
              label: Text(tr.ctlRefresh, style: Type.small.copyWith(color: g.ink, fontWeight: FontWeight.w800)),
            ),
        ]),
      ),
    );
  }
}
