import 'dart:async';
import 'dart:math' as math;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_scene/scene.dart' show SceneView;
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/config.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../car/car_screen.dart';
import '../car/commands.dart';
import '../car/garage_sheet.dart';
import '../controls/controls_screen.dart';
import '../car/sheets.dart';
import 'frame_log.dart';
import 'garage_panes.dart';
import 'garage_scene.dart';

/// The first screen in 3D. The car stands in its bay; the four buttons move the camera to what they are about.
/// A phone that cannot draw it gets the flat [CarScreen].
class GarageScreen extends StatefulWidget {
  const GarageScreen({super.key});
  @override
  State<GarageScreen> createState() => _GarageScreenState();
}

class _GarageScreenState extends State<GarageScreen> {
  late final Future<GarageScene> _garage = GarageScene.load();

  @override
  Widget build(BuildContext context) => FutureBuilder(
        future: _garage,
        builder: (context, loaded) {
          if (loaded.hasError) {
            debugPrint('3D garage: ${loaded.error}\n${loaded.stackTrace}');
            return const CarScreen();
          }
          return ColoredBox(
            color: _night,
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 500),
              child: loaded.hasData ? _Garage(loaded.data!) : const _Opening(),
            ),
          );
        },
      );
}

const _night = Color(0xFF070B0A);

class _Opening extends StatelessWidget {
  const _Opening();
  @override
  Widget build(BuildContext context) => Center(child: Text(tr.garageOpening, style: Type.section));
}

class _Garage extends ConsumerStatefulWidget {
  const _Garage(this.garage);
  final GarageScene garage;
  @override
  ConsumerState<_Garage> createState() => _GarageState();
}

class _GarageState extends ConsumerState<_Garage> {
  static const _sheet = 322.0, _noticeHeight = 64.0, _fade = 44.0;
  static bool _hinted = false;

  GarageScene get _garage => widget.garage;
  FrameLog? _log;
  Timer? _hintTimer;
  bool _hint = !_hinted, _lively = true;
  late GarageView _view = _garage.view;
  int? _day;
  int _target = 80;

  @override
  void initState() {
    super.initState();
    if (AppConfig.frameLog) _log = FrameLog(() => _garage.view.name);
    if (_hint) {
      _hintTimer = Timer(const Duration(seconds: 6), () => setState(() => _hint = false));
      _hinted = true;
    }
  }

  @override
  void dispose() {
    _log?.dispose();
    _hintTimer?.cancel();
    super.dispose();
  }

  void _show(GarageView view) {
    if (view == _view) return;
    setState(() => _view = view);
    _garage.show(view);
  }

  void _tick(Duration _, double seconds) {
    _garage.tick(seconds);
    if (_garage.lively != _lively) setState(() => _lively = _garage.lively);
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(minuteProvider);
    final vehicle = ref.watch(vehicleProvider)!;
    final state = ref.watch(vehicleStateProvider).value;
    final charges = ref.watch(chargesProvider);
    final health = ref.watch(batteryHealthProvider).value;
    final month = ref.watch(shownMonthProvider), today = kst(ref.watch(clockProvider)());
    final costs = MonthCosts.of(charges.value?.items ?? const [], month, today);
    final day = math.min(_day ?? costs.days, costs.days);
    final spent = costs.until(day);

    // Once the connection is stopped, the last state is only a record.
    final subscription = ref.watch(subscriptionProvider).value, cutOff = subscription?.cutOff ?? false;
    final now = ref.read(clockProvider)(), stay = ref.watch(chargingBayProvider).value;
    final notice = CarNotice.textFor(vehicle, subscription, now, stay, ref.watch(warrantyProvider).value?.pressing) != null;
    final bay = !cutOff && stay != null && stay.shownAt(now) ? stay : null;
    final charging = !cutOff && (state?.charging ?? false);
    final plan = ChargePlan.of(
      target: _target,
      state: state,
      capacityKwh: vehicle.batteryCapacityKwh,
      charges: charges.value?.items ?? const [],
      places: ref.watch(placesProvider).value ?? const [],
    );

    _garage
      ..still = MediaQuery.disableAnimationsOf(context)
      ..fill = (state?.batteryLevel ?? 0) / 100
      ..health = (health?.sohPercent ?? 100) / 100
      ..plugged = charging
      ..dimmed = cutOff
      ..goal = _target / 100;
    if (_view == GarageView.charging && bay != null) {
      _garage
        ..minutes = bay.minutesLeft(now)
        ..urgent = bay.urgentAt(now)
        ..figure = true
        ..caption = bay.over(now) ? tr.bayOver : tr.bayClock;
    } else if (_view == GarageView.charging) {
      _garage
        ..minutes = null
        ..money = plan.cost?.toDouble() ?? 0
        ..figure = plan.cost != null && !plan.reached
        ..caption = tr.costTo(n: _target);
    } else {
      _garage
        ..minutes = null
        ..money = spent.cost.toDouble()
        ..figure = charges.hasValue
        ..caption = costs.charges.isEmpty
            ? costs.emptyText
            : (spent.gasoline > spent.cost ? tr.gasolineWould(price: won(spent.gasoline)) : tr.costUntil(date: monthDay(costs.month.on(day))));
    }

    final whole = MediaQuery.sizeOf(context).height;
    return LayoutBuilder(builder: (context, box) {
      final sheet = math.min(_sheet + (notice ? _noticeHeight : 0), box.maxHeight * .58);
      final visible = box.maxHeight - sheet + _fade;
      return Stack(children: [
        Positioned(
          left: 0,
          right: 0,
          top: 0,
          height: visible,
          child: Semantics(
            label: tr.garageSpoken,
            child: GestureDetector(
              onScaleStart: (_) => _garage.hold(),
              onScaleUpdate: (d) => _garage.drag(d.focalPointDelta.dx, d.focalPointDelta.dy, d.pointerCount > 1 ? _pinch(d.scale) : 1),
              onScaleEnd: (d) {
                _lastScale = 1;
                _garage.release(d.velocity.pixelsPerSecond.dx.clamp(-1500, 1500));
              },
              child: SceneView(
                _garage.scene,
                cameraBuilder: (_) => _garage.camera(width: box.maxWidth, visible: visible, whole: whole),
                onTick: _tick,
                pixelRatio: math.min(MediaQuery.devicePixelRatioOf(context), 2),
                // Every frame while something moves; a calm garage does not need to drain the phone.
                maxFrameRate: _lively ? null : (_view == GarageView.charging && charging ? 60 : 30),
                warmUp: true,
                loadingBuilder: (_, _) => const SizedBox.expand(),
              ),
            ),
          ),
        ),
        Positioned(left: 0, right: 0, top: 0, child: _header(context, vehicle, state, health, cutOff: cutOff, charging: charging)),
        Positioned(
          left: 0,
          right: 0,
          bottom: 0,
          height: sheet,
          child: DecoratedBox(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                  begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x00070B0A), Color(0xD0070B0A), _night], stops: [0, .16, .34]),
            ),
            child: Column(children: [
              _switcher(context),
              Expanded(
                child: AnimatedSwitcher(
                  duration: _garage.still ? Duration.zero : const Duration(milliseconds: 380),
                  switchInCurve: Curves.easeOutCubic,
                  transitionBuilder: (child, animation) => FadeTransition(
                    opacity: animation,
                    child: SlideTransition(position: Tween(begin: const Offset(0, .08), end: Offset.zero).animate(animation), child: child),
                  ),
                  layoutBuilder: (current, previous) => Stack(fit: StackFit.expand, children: [...previous, ?current]),
                  child: SingleChildScrollView(
                    key: ValueKey(_view),
                    padding: const EdgeInsets.fromLTRB(22, 10, 22, 12),
                    child: switch (_view) {
                      GarageView.money => MoneyPane(charges: charges, costs: costs, day: day, onDay: (to) {
                          if (to == day) return;
                          if (costs.until(to).count > spent.count) _garage.pulse();
                          _garage.wake();
                          setState(() => _day = to);
                        }),
                      GarageView.battery => BatteryPane(state: state, costs: costs),
                      GarageView.charging => ChargingPane(
                          plan: plan,
                          bay: bay,
                          now: now,
                          charging: charging,
                          onTarget: (to) {
                            _garage.wake();
                            setState(() => _target = to);
                          },
                          onSend: ref.watch(commandProvider) != null
                              ? null
                              : () => runCommand(context, 'charge_limit',
                                  params: {'percent': _target}, action: tr.limitSet, done: tr.limitDone(n: _target)),
                        ),
                      GarageView.control => ControlPane(garage: _garage, cutOff: cutOff, onChanged: () => setState(() {})),
                    },
                  ),
                ),
              ),
              CarNotice(vehicle, ref.read(clockProvider)()),
            ]),
          ),
        ),
        Positioned(
          left: 0,
          right: 0,
          top: MediaQuery.paddingOf(context).top + 82,
          child: IgnorePointer(
            child: AnimatedOpacity(
              opacity: _hint ? 1 : 0,
              duration: const Duration(milliseconds: 400),
              child: Center(
                child: DecoratedBox(
                  decoration: BoxDecoration(color: Color(0xFFEEF4F1), borderRadius: BorderRadius.all(Radius.circular(12))),
                  child: Padding(
                    padding: EdgeInsets.symmetric(horizontal: 16, vertical: 9),
                    child: Text(tr.garageHint, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: Garage.onYellow)),
                  ),
                ),
              ),
            ),
          ),
        ),
      ]);
    });
  }

  double _lastScale = 1;
  double _pinch(double scale) {
    final step = scale / _lastScale;
    _lastScale = scale;
    return step;
  }

  Widget _header(BuildContext context, Vehicle vehicle, VehicleState? state, BatteryHealth? health, {required bool cutOff, required bool charging}) {
    final sub = Type.small.copyWith(color: context.garage.sub);
    final now = ref.read(clockProvider)();
    final level = state?.batteryLevel, range = state?.rangeKm;
    Widget figure(String number, String unit, String note) => Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text.rich(TextSpan(children: [
            TextSpan(text: number, style: Type.figure.copyWith(fontSize: 34, height: 1.05, letterSpacing: -1.5)),
            TextSpan(text: unit, style: Type.strong.copyWith(fontSize: 19)),
          ])),
          Text(note, style: sub),
        ]);
    return DecoratedBox(
      decoration: const BoxDecoration(
          gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xD8060A09), Color(0x00060A09)])),
      child: SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 6, 22, 40),
          child: MediaQuery.withClampedTextScaling(
            maxScaleFactor: 1.3,
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(
                child: Semantics(
                  button: true,
                  label: tr.carAndSettings(name: vehicle.name),
                  excludeSemantics: true,
                  child: InkWell(
                    onTap: () => showGarageSheet<void>(context, (_) => const GarageSheet()),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 52),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                        Row(children: [
                          Flexible(child: Text(vehicle.name, style: Type.section, overflow: TextOverflow.ellipsis)),
                          const SizedBox(width: 4),
                          const VfIconView(VfIcon.down, size: 18),
                        ]),
                        if (cutOff) Text(tr.linkStopped, style: sub.copyWith(color: Garage.yellow, fontWeight: FontWeight.w800)),
                        if (state?.lastSeenAt case final seen?) Text(tr.recorded(ago: ago(seen, now)), style: sub),
                      ]),
                    ),
                  ),
                ),
              ),
              switch (_view) {
                GarageView.battery when health?.sohPercent != null => figure(oneDecimal(health!.sohPercent!), '%', tr.vsNew),
                GarageView.charging when charging => figure(level?.toString() ?? '--', '%', tr.charging),
                _ => figure(level?.toString() ?? '--', '%', range == null ? '' : tr.aboutKm(km: range.round())),
              },
            ]),
          ),
        ),
      ),
    );
  }

  Widget _switcher(BuildContext context) {
    final names = {GarageView.money: tr.viewMoney, GarageView.battery: tr.viewBattery, GarageView.charging: tr.viewCharging, GarageView.control: tr.viewControl};
    return Padding(
      padding: const EdgeInsets.fromLTRB(18, 20, 18, 0),
      child: MediaQuery.withClampedTextScaling(
        maxScaleFactor: 1.2,
        child: DecoratedBox(
          decoration: BoxDecoration(color: const Color(0xE61B2723), borderRadius: BorderRadius.circular(14)),
          child: LayoutBuilder(
            builder: (context, box) => Stack(children: [
              AnimatedPositioned(
                duration: _garage.still ? Duration.zero : const Duration(milliseconds: 420),
                curve: Curves.easeOutBack,
                left: box.maxWidth / 4 * _view.index,
                top: 0,
                bottom: 0,
                width: box.maxWidth / 4,
                child: const Padding(
                  padding: EdgeInsets.all(4),
                  child: DecoratedBox(decoration: BoxDecoration(color: Garage.yellow, borderRadius: BorderRadius.all(Radius.circular(10)))),
                ),
              ),
              Row(children: [
                for (final MapEntry(key: view, value: name) in names.entries)
                  Expanded(
                    child: Semantics(
                      button: true,
                      selected: view == _view,
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: () => _show(view),
                        child: SizedBox(
                          height: 48,
                          child: Center(
                            child: Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 9),
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Text(name, style: Type.strong.copyWith(fontSize: 15, color: view == _view ? Garage.onYellow : const Color(0xFFC4D1CB))),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              ]),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Buttons for the car, laid out for the thumb.
class ControlPane extends ConsumerWidget {
  const ControlPane({super.key, required this.garage, required this.cutOff, required this.onChanged});
  final GarageScene garage;
  final bool cutOff;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(vehicleStateProvider).value, running = ref.watch(commandProvider);
    final locked = state?.locked, inside = state?.insideTempC;
    Future<void> send(String command, String action, String done, {bool blink = true}) async {
      final worked = await runCommand(context, command, action: action, done: done);
      if (worked && blink) garage.blink();
    }

    const sentry = {'sentry_on', 'sentry_off'};
    Widget button(VfIcon icon, String label, VoidCallback onTap, {Set<String> commands = const {}}) {
      final busy = running != null && commands.contains(running.name);
      return Expanded(
        child: Material(
          color: const Color(0xFF1B2723),
          borderRadius: BorderRadius.circular(14),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: running == null || commands.isEmpty ? onTap : null,
            child: SizedBox(
              height: 62,
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                VfIconView(icon, size: 23),
                const SizedBox(height: 4),
                FittedBox(child: Text(busy ? running.text : label, style: Type.small.copyWith(fontWeight: FontWeight.w700))),
              ]),
            ),
          ),
        ),
      );
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(
          cutOff
              ? tr.controlCutOff
              : locked == null
                  ? tr.controlWaiting
                  : (locked ? tr.doorsLocked : tr.doorsOpen),
          style: Type.title.copyWith(fontSize: 21)),
      const SizedBox(height: 10),
      Row(spacing: 8, children: [
        if (locked ?? false)
          button(VfIcon.unlock, tr.unlock, () => send('unlock', tr.unlock, tr.unlockDone), commands: const {'unlock', 'lock'})
        else
          button(VfIcon.lock, tr.lock, () => send('lock', tr.lock, tr.lockDone), commands: const {'unlock', 'lock'}),
        button(VfIcon.fan, inside != null && inside >= 25 ? tr.cool : tr.heat, () => showGarageSheet<void>(context, (_) => const ClimateSheet()),
            commands: const {'climate_on', 'climate_off', 'set_temps'}),
        button(VfIcon.nav, tr.sendRoute, () => showGarageSheet<void>(context, (_) => const NavSheet())),
        button(VfIcon.key, tr.lendKey, () => showGarageSheet<void>(context, (_) => const TempKeySheet())),
      ]),
      const SizedBox(height: 8),
      Row(spacing: 8, children: [
        button(VfIcon.frunk, tr.frunk, () async {
          if (await openFrunk(context)) garage.blink();
        }, commands: const {'frunk'}),
        button(VfIcon.trunk, tr.keyTrunk, () => send('trunk', tr.trunkMove, tr.trunkDone), commands: const {'trunk'}),
        if (state?.sentryMode ?? false)
          button(VfIcon.shield, tr.sentryOff, () => send('sentry_off', tr.sentryOff, tr.sentryOffDone, blink: false), commands: sentry)
        else
          button(VfIcon.shield, tr.sentry, () => send('sentry_on', tr.turnOn, tr.ctlDone(what: '${tr.sentry}, ${tr.on}'), blink: false), commands: sentry),
        button(VfIcon.grid, tr.ctlAll, () => openControls(context)),
      ]),
      const SizedBox(height: 8),
      Row(children: [
        Expanded(child: Text(tr.carColour, style: Type.body.copyWith(color: context.garage.sub))),
        for (final paint in CarPaint.all)
          Semantics(
            button: true,
            selected: garage.paint == paint,
            label: paint.name,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {
                garage
                  ..paint = paint
                  ..wake();
                CarPaint.save(paint);
                onChanged();
              },
              child: SizedBox.square(
                dimension: 46,
                child: Center(
                  child: Container(
                    width: 32,
                    height: 32,
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                        shape: BoxShape.circle, border: Border.all(width: 2, color: garage.paint == paint ? Garage.yellow : Colors.transparent)),
                    child: DecoratedBox(
                        decoration: BoxDecoration(shape: BoxShape.circle, color: paint.color, border: Border.all(color: const Color(0x40FFFFFF)))),
                  ),
                ),
              ),
            ),
          ),
      ]),
    ]);
  }
}
