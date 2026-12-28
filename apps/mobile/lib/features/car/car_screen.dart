import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../widgets/bay.dart';
import '../../widgets/car.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../pro/pro_screen.dart';
import '../warranty/warranty_screen.dart';
import '../controls/controls_screen.dart';
import 'bay_limit.dart';
import 'commands.dart';
import 'garage_sheet.dart';
import 'sheets.dart';

/// The parked car. Its hood, roof and trunk are the buttons.
class CarScreen extends ConsumerWidget {
  const CarScreen({super.key});

  static const _minHeight = 540.0;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage;
    ref.watch(minuteProvider);
    final now = ref.watch(clockProvider)();
    final vehicle = ref.watch(vehicleProvider)!;
    final live = ref.watch(vehicleStateProvider);
    final state = live.value;
    final asleep = state?.asleepAt(now) ?? false;
    return ColoredBox(
      color: g.floor,
      child: SafeArea(
        bottom: false,
        child: LayoutBuilder(
          builder: (context, box) => SingleChildScrollView(
            physics: box.maxHeight >= _minHeight ? const NeverScrollableScrollPhysics() : null,
            child: SizedBox(
              height: box.maxHeight < _minHeight ? _minHeight : box.maxHeight,
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                _header(context, ref, vehicle, state, now),
                if (state == null && live.hasError)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 24),
                    child: Problem(live.error!, onRetry: () => ref.invalidate(vehicleStateProvider)),
                  ),
                Expanded(child: _Bay(state: state, asleep: asleep, cutOff: ref.watch(subscriptionProvider).value?.cutOff ?? false, now: now)),
                CarNotice(vehicle, now),
                const _Actions(),
              ]),
            ),
          ),
        ),
      ),
    );
  }

  Widget _header(BuildContext context, WidgetRef ref, Vehicle vehicle, VehicleState? state, DateTime now) {
    final g = context.garage;
    final sub = Type.small.copyWith(color: g.sub);
    final range = state?.rangeKm;
    final level = state?.batteryLevel;
    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 4, 24, 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(
            child: Semantics(
              button: true,
              label: tr.carAndSettings(name: vehicle.name),
              excludeSemantics: true,
              child: InkWell(
                onTap: () => showGarageSheet<void>(context, (_) => const GarageSheet()),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 48),
                  child: Row(children: [
                    Flexible(child: Text(vehicle.name, style: Type.section, overflow: TextOverflow.ellipsis)),
                    const SizedBox(width: 4),
                    const VfIconView(VfIcon.down, size: 18),
                  ]),
                ),
              ),
            ),
          ),
          if (state?.lastSeenAt case final seen?) Text(tr.recorded(ago: ago(seen, now)), style: sub),
        ]),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 342),
            child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, crossAxisAlignment: CrossAxisAlignment.end, children: [
              Semantics(
                label: level == null ? tr.levelUnknown : tr.levelSpoken(n: level),
                excludeSemantics: true,
                // Already far larger than any text setting asks for.
                child: MediaQuery.withNoTextScaling(
                  child: Text.rich(TextSpan(children: [
                    TextSpan(text: level?.toString() ?? '--', style: Type.huge),
                    TextSpan(text: ' %', style: Type.huge.copyWith(fontSize: 50, letterSpacing: -4, fontWeight: FontWeight.w800)),
                  ])),
                ),
              ),
              if (range != null)
                Padding(
                  padding: const EdgeInsets.only(left: 12, bottom: 14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(tr.range, style: sub),
                    Text('${range.round()} km', style: Type.figure.copyWith(fontSize: 26, fontWeight: FontWeight.w800)),
                  ]),
                ),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _Bay extends ConsumerWidget {
  const _Bay({required this.state, required this.asleep, required this.cutOff, required this.now});
  final VehicleState? state;
  final bool asleep;
  final bool cutOff;
  final DateTime now;

  static const _column = 108.0;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final still = MediaQuery.disableAnimationsOf(context);
    return TweenAnimationBuilder<double>(
      tween: Tween(end: asleep || cutOff || state == null ? 0 : 1),
      duration: still ? Duration.zero : const Duration(milliseconds: 600),
      builder: (context, lights, _) => Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SizedBox(width: _column, child: _facts(context)),
        Expanded(
          child: ClipRect(
            child: OverflowBox(
              alignment: Alignment.centerLeft,
              maxWidth: MediaQuery.sizeOf(context).width - _column + 8,
              child: ParkingBay(
                level: state?.batteryLevel == null ? null : state!.batteryLevel! / 100,
                lights: lights,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(4, 4, 12, 4),
                  child: Center(
                    child: AspectRatio(
                      aspectRatio: CarView.aspectRatio,
                      child: Stack(fit: StackFit.expand, children: [
                        CarView(lights: lights, charging: state?.charging ?? false),
                        CarButtons(locked: state?.locked, dark: lights < .5),
                      ]),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ]),
    );
  }

  Widget _facts(BuildContext context) {
    final g = context.garage;
    final sub = Type.small.copyWith(color: g.sub);
    Widget fact(String name, String value) => Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            FittedBox(fit: BoxFit.scaleDown, child: Text(name, style: sub)),
            FittedBox(fit: BoxFit.scaleDown, child: Text(value, style: Type.section.copyWith(fontSize: 22))),
          ]),
        );
    final s = state;
    final seen = s?.lastSeenAt;
    return MediaQuery.withClampedTextScaling(
      maxScaleFactor: 1.2,
      child: SingleChildScrollView(
        physics: const NeverScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(24, 24, 4, 0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (s == null) Text(tr.carLoading, style: sub),
          if (s != null && cutOff) ...[
            Text(tr.linkStopped, style: Type.section.copyWith(fontSize: 22)),
            const SizedBox(height: 4),
            Text(seen == null ? tr.noRecordYet : tr.showingLast, style: sub),
          ] else if (s != null && asleep) ...[
            Text(tr.asleep, style: Type.section.copyWith(fontSize: 22)),
            const SizedBox(height: 4),
            Text(seen == null ? tr.asleepNoRecord : tr.asleepShowingLast, style: sub),
          ],
          if (s != null && !asleep && !cutOff) ...[
            if (s.charging) fact(tr.now, tr.chargingNow),
            if (s.driving) fact(tr.now, tr.drivingNow),
            if (s.insideTempC != null) fact(tr.inside, '${s.insideTempC!.round()}°'),
            if (s.outsideTempC != null) fact(tr.outside, '${s.outsideTempC!.round()}°'),
            if (s.sentryMode != null) fact(tr.sentry, s.sentryMode! ? tr.on : tr.off),
          ],
        ]),
      ),
    );
  }
}

/// Buttons laid over the parts of [CarView] they work on.
class CarButtons extends ConsumerWidget {
  const CarButtons({super.key, required this.locked, required this.dark});
  final bool? locked;
  final bool dark;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final running = ref.watch(commandProvider);
    final onBody = dark ? const Color(0xFFE6EEEA) : Garage.onYellow;
    final isLocked = locked ?? false;
    final lock = isLocked ? 'unlock' : 'lock';
    return LayoutBuilder(builder: (context, box) {
      final scale = box.maxWidth / 300;
      // Coordinates of the drawing, whose origin sits 30, 10 inside the board.
      Widget part(Rect at, String command, {required String label, String? hint, VfIcon? icon, required Color color, required VoidCallback onTap}) {
        final busy = running?.name == command;
        return Positioned.fromRect(
          rect: Rect.fromLTRB((at.left + 30) * scale, (at.top + 10) * scale, (at.right + 30) * scale, (at.bottom + 10) * scale),
          child: Semantics(
            button: true,
            enabled: running == null,
            label: hint == null ? label : '$label, $hint',
            excludeSemantics: true,
            child: Material(
              type: MaterialType.transparency,
              child: InkWell(
                borderRadius: BorderRadius.circular(18 * scale),
                onTap: running == null ? onTap : null,
                child: Opacity(
                  opacity: running != null && !busy ? .5 : 1,
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: DefaultTextStyle.merge(
                      style: TextStyle(color: color),
                      textAlign: TextAlign.center,
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        if (icon != null) Padding(padding: const EdgeInsets.only(bottom: 6), child: VfIconView(icon, size: 34, color: color)),
                        Text(busy ? running!.text : label, style: Type.strong.copyWith(fontSize: 15)),
                        if (hint != null && !busy) Text(hint, style: Type.small.copyWith(fontSize: 12, color: color.withValues(alpha: .8))),
                      ]),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
      }

      return MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.2,
        child: Stack(children: [
          part(const Rect.fromLTRB(62, 34, 178, 124), 'frunk', label: tr.frunk, hint: tr.open, color: onBody, onTap: () => openFrunk(context)),
          part(const Rect.fromLTRB(76, 210, 164, 364), lock,
              icon: isLocked ? VfIcon.lock : VfIcon.unlock,
              label: locked == null ? tr.lock : (isLocked ? tr.locked : tr.unlocked),
              hint: locked == null ? null : (isLocked ? tr.tapToUnlock : tr.tapToLock),
              color: const Color(0xFFFFFFFF),
              onTap: () => isLocked
                  ? runCommand(context, 'unlock', action: tr.unlock, done: tr.unlockDone)
                  : runCommand(context, 'lock', action: tr.lock, done: tr.lockDone)),
          part(const Rect.fromLTRB(66, 424, 174, 480), 'trunk',
              label: tr.trunkMove, color: onBody, onTap: () => runCommand(context, 'trunk', action: tr.trunkMove, done: tr.trunkDone)),
        ]),
      );
    });
  }
}

/// Asks first: the car cannot close it again by itself.
Future<bool> openFrunk(BuildContext context) async =>
    await confirm(context, title: tr.frunkAsk, body: tr.frunkBody, action: tr.frunkOpen) &&
    context.mounted &&
    await runCommand(context, 'frunk', action: tr.frunkOpen, done: tr.frunkDone);

/// The one thing to do next, if there is one.
class CarNotice extends ConsumerWidget {
  const CarNotice(this.vehicle, this.now, {super.key});
  final Vehicle vehicle;
  final DateTime now;

  static const _remindAt = 3;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final subscription = ref.watch(subscriptionProvider).value;
    final bay = ref.watch(chargingBayProvider).value;
    final fault = ref.watch(warrantyProvider).value?.pressing;
    final text = textFor(vehicle, subscription, now, bay, fault);
    if (text == null) return const SizedBox();
    if (text == _bayText(bay, now)) return _row(context, text, () => showGarageSheet<void>(context, (_) => const BayLimitSheet()));
    if (text == _faultText(fault)) return _row(context, text, () => openWarranty(context));
    final approve = !vehicle.virtualKeyPaired && !(subscription?.cutOff ?? false);
    return _row(context, text, () => approve ? showGarageSheet<void>(context, (_) => ApprovalSheet(vehicle)) : openPro(context));
  }

  /// Null when there is nothing to do.
  static String? textFor(Vehicle vehicle, Subscription? subscription, DateTime now, [ChargingBay? bay, Fault? fault]) {
    if (subscription != null && subscription.cutOff) return tr.noticeCutOff;
    if (!vehicle.virtualKeyPaired) return tr.noticeApprove;
    if (_bayText(bay, now) case final text?) return text;
    if (_faultText(fault) case final text?) return text;
    if (subscription != null && subscription.trial) {
      final days = subscription.trialDaysLeft(now);
      if (days <= _remindAt) return tr.noticeTrial(n: days);
    }
    return null;
  }

  static String? _faultText(Fault? fault) => switch (fault?.step) {
        FaultStep.canApply => tr.noticeApply,
        FaultStep.notify => tr.noticeNotify,
        _ => null,
      };

  static String? _bayText(ChargingBay? bay, DateTime now) => bay == null || !bay.urgentAt(now)
      ? null
      : bay.over(now)
          ? tr.bayNoticeOver
          : tr.bayNoticeBy(time: bay.deadline(now));

  Widget _row(BuildContext context, String text, VoidCallback onTap) => Material(
        color: context.garage.panel,
        child: InkWell(
          onTap: onTap,
          child: IntrinsicHeight(
            child: Row(children: [
              const HazardStripe(),
              const SizedBox(width: 16),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  child: Prose(text, style: Type.strong),
                ),
              ),
              const VfIconView(VfIcon.next, size: 20),
              const SizedBox(width: 20),
            ]),
          ),
        ),
      );
}

class _Actions extends ConsumerWidget {
  const _Actions();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage;
    final inside = ref.watch(vehicleStateProvider.select((s) => s.value?.insideTempC));
    final busy = ref.watch(commandProvider);
    final climateBusy = busy != null && const {'climate_on', 'climate_off', 'set_temps'}.contains(busy.name);
    Widget action(VfIcon icon, String label, VoidCallback onTap) => Expanded(
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 18, horizontal: 2),
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                VfIconView(icon, size: 28, color: g.ink),
                const SizedBox(height: 7),
                Text(label, style: Type.strong.copyWith(fontSize: 13, letterSpacing: -.3, fontWeight: FontWeight.w700), textAlign: TextAlign.center),
              ]),
            ),
          ),
        );
    return Material(
      color: g.wall,
      child: Row(children: [
        action(VfIcon.fan, climateBusy ? busy.text : (inside != null && inside >= 25 ? tr.coolOn : tr.heatOn), () => showGarageSheet<void>(context, (_) => const ClimateSheet())),
        action(VfIcon.nav, tr.sendRoute, () => showGarageSheet<void>(context, (_) => const NavSheet())),
        action(VfIcon.key, tr.lendKey, () => showGarageSheet<void>(context, (_) => const TempKeySheet())),
        action(VfIcon.grid, tr.ctlAll, () => openControls(context)),
      ]),
    );
  }
}
