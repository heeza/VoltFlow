import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../core/providers.dart';
import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../car/commands.dart';
import 'controls.dart';
import 'parts.dart';

String _degrees(double t) => '${t % 1 == 0 ? t.toInt() : t}°';

class ClimateTab extends ConsumerStatefulWidget {
  const ClimateTab(this.controls, {super.key});
  final Controls controls;
  @override
  ConsumerState<ClimateTab> createState() => _ClimateTabState();
}

class _ClimateTabState extends ConsumerState<ClimateTab> {
  static const _coldest = 15.0, _hottest = 28.0;

  /// Chosen here and not yet sent.
  double? _driver, _passenger;

  Controls get _car => widget.controls;

  /// Seats and the wheel heat only while the climate is on.
  Future<bool> _withClimate(String command, String what, Json params) async {
    final container = ProviderScope.containerOf(context, listen: false);
    if (_car.climateOn ?? false) return control(context, command, what, params);
    if (!await runCommandIn(context, container, 'climate_on', action: tr.turnOn, done: null) || !mounted) return false;
    return runCommandIn(context, container, command, action: tr.ctlApply, done: tr.ctlDone(what: what), params: params, justAnswered: true);
  }

  Future<void> _start(double driver, double passenger) async {
    final what = driver == passenger ? _degrees(driver) : '${_degrees(driver)} / ${_degrees(passenger)}';
    final worked = await _withClimate('set_temps', what, {'driver_temp': driver, 'passenger_temp': passenger});
    if (worked && mounted) setState(() => _driver = _passenger = null);
  }

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    // The car takes both at once, so where it has told neither, one chosen side stands for the other too.
    final driver = _driver ?? _car.driverTemp ?? _passenger, passenger = _passenger ?? _car.passengerTemp ?? _driver;
    final busy = ref.watch(commandProvider) != null, on = _car.climateOn;
    Widget stepper(String label, double? value, ValueChanged<double> change) => Expanded(
          child: NumberStepper(
            label: label,
            value: value,
            from: 21,
            min: _coldest,
            max: _hottest,
            step: .5,
            text: _degrees,
            onChanged: (v) => setState(() => change(v)),
          ),
        );
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Panel(
        title: tr.cabinTemp,
        trailing: on == null ? null : Text(on ? tr.on : tr.off, style: Type.strong.copyWith(color: on ? Garage.green : g.sub)),
        children: [
          Row(spacing: 18, children: [
            stepper(tr.ctlDriver, driver, (v) => _driver = v),
            stepper(tr.ctlPassenger, passenger, (v) => _passenger = v),
          ]),
          const SizedBox(height: 16),
          if (driver != null && passenger != null)
            BigButton(tr.climateOnAt, busy: busy, onPressed: () => _start(driver, passenger))
          else
            BigButton(tr.turnOn, busy: busy, onPressed: () => control(context, 'climate_on', '${tr.ctlTabClimate}, ${tr.on}')),
          if (on != false) ...[
            const SizedBox(height: 10),
            BigButton.quiet(context, tr.turnOff, onPressed: busy ? null : () => runCommand(context, 'climate_off', action: tr.turnOff, done: tr.climateOffDone)),
          ],
        ],
      ),
      Panel(
        title: tr.ctlSeatHow,
        detail: on ?? false ? null : tr.ctlSeatNeeds,
        children: [
          SeatMap(_car, sixSeats: ref.watch(vehicleProvider)?.modelCode == 'Y L', onTap: busy ? null : _seat),
          const SizedBox(height: 10),
          OnOff(title: tr.ctlWheel, value: _car.wheel, divider: true, onChanged: (v) {
            v
                ? _withClimate('steering_wheel_heater', '${tr.ctlWheel}, ${tr.on}', {'on': true})
                : control(context, 'steering_wheel_heater', '${tr.ctlWheel}, ${tr.off}', {'on': false});
          }),
        ],
      ),
      Panel(children: [
        OnOff(title: tr.ctlDefrost, detail: tr.ctlDefrostWhat, value: _car.defrost, onChanged: (v) => control(context, v ? 'defrost_on' : 'defrost_off', '${tr.ctlDefrost}, ${v ? tr.on : tr.off}')),
        if (_car.bioweapon != null)
          OnOff(title: tr.ctlBio, value: _car.bioweapon, divider: true, onChanged: (v) => control(context, 'bioweapon', '${tr.ctlBio}, ${v ? tr.on : tr.off}', {'on': v})),
      ]),
      Panel(title: tr.ctlKeeper, detail: tr.ctlKeeperWhat, children: [
        _choices({0: tr.off, 1: tr.ctlKeep, 2: tr.ctlDog, 3: tr.ctlCamp}, _car.keeper, tr.ctlKeeper, (mode) => ('climate_keeper', {'climate_keeper_mode': mode})),
      ]),
      Panel(title: tr.ctlOverheat, children: [
        _choices({'off': tr.off, 'on': tr.on, if (_car.overheatFan) 'fan': tr.ctlFanOnly}, _car.overheat, tr.ctlOverheat,
            (mode) => ('overheat_protection', {'on': mode != 'off', 'fan_only': mode == 'fan'})),
        if (_car.overheat != 'off') ...[
          const SizedBox(height: 14),
          Text(tr.ctlOverheatAt, style: Type.small.copyWith(color: g.sub)),
          const SizedBox(height: 8),
          _choices(const {1: '30°', 2: '35°', 3: '40°'}, _car.overheatTemp, tr.ctlOverheat, (step) => ('overheat_temp', {'cop_temp': step})),
        ],
      ]),
    ]);
  }

  Widget _choices<T>(Map<T, String> options, T? selected, String what, (String, Json) Function(T) commandOf) => Segments<T>(
        options,
        selected: selected,
        onPick: (option) {
          final (command, params) = commandOf(option);
          control(context, command, '$what, ${options[option]}', params);
        },
      );

  Future<void> _seat(int seat) async {
    final picked = await showGarageSheet<_SeatChoice>(context, (_) => _SeatSheet(_car, seat));
    if (picked == null || !mounted) return;
    final what = '${seatName(seat)}, ${picked.what}';
    await (picked.off ? control(context, picked.command, what, picked.params) : _withClimate(picked.command, what, picked.params));
  }
}

String seatName(int seat) => switch (seat) {
      0 => tr.ctlDriver,
      1 => tr.ctlPassenger,
      2 => tr.ctlSecondLeft,
      4 => tr.ctlSecondMiddle,
      5 => tr.ctlSecondRight,
      7 => tr.ctlThirdLeft,
      _ => tr.ctlThirdRight,
    };

const _warm = Color(0xFFE4572E), _cold = Color(0xFF2E7DD1);

/// The cabin from above. Each seat glows as warm or as cool as it is set.
class SeatMap extends StatelessWidget {
  const SeatMap(this.controls, {super.key, required this.sixSeats, required this.onTap});
  final Controls controls;
  final bool sixSeats;
  final ValueChanged<int>? onTap;

  @override
  Widget build(BuildContext context) {
    final g = context.garage, known = controls.heaters;
    // Before the car has told which seats it can heat, those of its model stand here.
    bool has(int seat) => switch (seat) {
          4 when sixSeats => false,
          _ when known.isNotEmpty => known.containsKey(seat),
          7 || 8 => sixSeats,
          _ => true,
        };
    final rows = [
      for (final row in const [[0, 1], [2, 4, 5], [7, 8]])
        if (row.where(has).toList() case final seats when seats.isNotEmpty) seats,
    ];
    return Center(
      child: Container(
        constraints: const BoxConstraints(maxWidth: 300),
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 18),
        decoration: BoxDecoration(
          color: g.track,
          border: Border.all(color: g.line, width: 2),
          borderRadius: const BorderRadius.vertical(top: Radius.circular(64), bottom: Radius.circular(34)),
        ),
        child: Column(children: [
          for (final (i, row) in rows.indexed)
            Padding(
              padding: EdgeInsets.only(top: i == 0 ? 0 : 14),
              child: Row(mainAxisAlignment: row.length > 2 ? MainAxisAlignment.spaceBetween : MainAxisAlignment.spaceAround, children: [
                for (final seat in row)
                  _Seat(
                    label: seatName(seat),
                    heat: (known[seat] ?? 0).toInt(),
                    cool: (controls.coolers[seat] ?? 0).toInt(),
                    auto: controls.auto[seat] ?? false,
                    known: known.containsKey(seat) || controls.coolers.containsKey(seat) || controls.auto.containsKey(seat),
                    small: row.length > 2,
                    onTap: onTap == null ? null : () => onTap!(seat),
                  ),
              ]),
            ),
        ]),
      ),
    );
  }
}

class _Seat extends StatelessWidget {
  const _Seat({required this.label, required this.heat, required this.cool, required this.auto, required this.known, required this.small, required this.onTap});
  final String label;
  final int heat, cool;
  final bool auto, known, small;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final g = context.garage, width = small ? 74.0 : 92.0;
    final off = known ? tr.off : tr.unknown;
    final level = heat > 0 ? heat : cool, colour = heat > 0 ? _warm : _cold;
    final note = [if (auto) tr.ctlAuto, if (heat > 0) '${tr.ctlHeat} $heat' else if (cool > 0) '${tr.ctlCool} $cool'];
    return Semantics(
      button: true,
      label: [label, if (note.isEmpty) off else ...note].join(', '),
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(22),
        onTap: onTap,
        child: SizedBox(
          width: width,
          height: 96,
          child: CustomPaint(
            painter: _SeatPainter(level == 0 ? null : colour, level, g.panel, g.isDark ? g.laneLine : g.line),
            child: MediaQuery.withClampedTextScaling(
              maxScaleFactor: 1.2,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 34),
                child: Center(
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(auto ? tr.ctlAuto : (level == 0 ? off : '$level'),
                        style: Type.strong.copyWith(fontSize: level > 0 && !auto ? 24 : 14, color: level == 0 ? (auto ? g.ink : g.sub) : Colors.white)),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _SeatPainter extends CustomPainter {
  const _SeatPainter(this.colour, this.level, this.cloth, this.edge);
  final Color? colour;
  final int level;
  final Color cloth, edge;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    final glow = colour;
    if (glow != null) {
      canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(4, 2, w - 8, h - 6), const Radius.circular(24)),
          Paint()
            ..color = glow.withValues(alpha: .16 + .13 * level)
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 9));
    }
    final fill = Paint()..color = glow == null ? cloth : Color.lerp(cloth, glow, .7 + .1 * level)!;
    final line = Paint()
      ..color = glow == null ? edge : Color.lerp(glow, const Color(0xFF000000), .18)!
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.6;
    void part(Rect at, double radius) {
      final shape = RRect.fromRectAndRadius(at, Radius.circular(radius));
      canvas
        ..drawRRect(shape, fill)
        ..drawRRect(shape, line);
    }

    // Cushion, side bolsters, backrest, headrest: the nose of the car is up.
    part(Rect.fromLTRB(w * .15, 4, w * .85, h * .68), 16);
    part(Rect.fromLTRB(w * .05, h * .16, w * .17, h * .74), 6);
    part(Rect.fromLTRB(w * .83, h * .16, w * .95, h * .74), 6);
    part(Rect.fromLTRB(w * .1, h * .64, w * .9, h * .84), 10);
    part(Rect.fromLTRB(w * .3, h * .84, w * .7, h * .97), 6);
  }

  @override
  bool shouldRepaint(_SeatPainter old) => old.colour != colour || old.level != level || old.cloth != cloth || old.edge != edge;
}

typedef _SeatChoice = ({String command, Json params, String what, bool off});

class _SeatSheet extends StatelessWidget {
  const _SeatSheet(this.controls, this.seat);
  final Controls controls;
  final int seat;

  @override
  Widget build(BuildContext context) {
    void pick(String command, Json params, String what, {required bool off}) =>
        Navigator.pop<_SeatChoice>(context, (command: command, params: params, what: what, off: off));
    String level(int n) => n == 0 ? tr.off : '$n';
    final auto = controls.auto[seat];
    return SheetBody(title: seatName(seat), children: [
      Text(tr.ctlHeat, style: Type.strong),
      const SizedBox(height: 8),
      Segments<int>({for (var n = 0; n <= 3; n++) n: level(n)},
          selected: controls.heaters[seat]?.toInt(),
          onPick: (n) => pick('seat_heater', {'seat_position': seat, 'level': n}, '${tr.ctlHeat} ${level(n)}', off: n == 0)),
      if (controls.coolers[seat] case final cool?) ...[
        const SizedBox(height: 18),
        Text(tr.ctlCool, style: Type.strong),
        const SizedBox(height: 8),
        Segments<int>({for (var n = 0; n <= 3; n++) n: level(n)},
            selected: cool.toInt(),
            onPick: (n) => pick('seat_cooler', {'seat_position': seat + 1, 'seat_cooler_level': n + 1}, '${tr.ctlCool} ${level(n)}', off: n == 0)),
      ],
      if (auto != null) ...[
        const SizedBox(height: 18),
        OnOff(title: tr.ctlAuto, value: auto, divider: true, onChanged: (v) =>
            pick('seat_auto', {'auto_seat_position': seat + 1, 'auto_climate_on': v}, '${tr.ctlAuto} ${v ? tr.on : tr.off}', off: !v)),
      ],
      const SizedBox(height: 18),
      BigButton.quiet(context, tr.close, onPressed: () => Navigator.pop(context)),
    ]);
  }
}
