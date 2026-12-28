import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/providers.dart';
import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../car/commands.dart';
import 'controls.dart';
import 'parts.dart';

class SecurityTab extends ConsumerStatefulWidget {
  const SecurityTab(this.controls, {super.key});
  final Controls controls;
  @override
  ConsumerState<SecurityTab> createState() => _SecurityTabState();
}

class _SecurityTabState extends ConsumerState<SecurityTab> {
  /// km/h, chosen here and not yet sent.
  int? _speed;

  /// The car does not tell this one.
  int? _childSpeed;
  bool _picking = false;

  Map<String, String> get _limits => {
        'SpeedLimit': tr.ctlParentalSpeed,
        'Acceleration': tr.ctlParentalPower,
        'SafetyFeatures': tr.ctlParentalSafety,
        'Curfew': tr.ctlParentalCurfew,
        'BrowserBlocked': tr.ctlParentalBrowser,
        'TheaterBlocked': tr.ctlParentalTheater,
        'ArcadeBlocked': tr.ctlParentalArcade,
      };

  String _state(String what, bool on) => '$what, ${on ? tr.on : tr.off}';

  Future<void> _withPin(String command, String title, String what, {String key = 'pin'}) async {
    final pin = await askPin(context, title);
    if (pin != null && mounted) await control(context, command, what, {key: pin});
  }

  Future<void> _clear(String command, String title, {bool needsPin = false}) async {
    final sure = await confirm(context, title: tr.ctlClearAsk, body: tr.ctlClearBody, action: tr.ctlPinClear);
    if (!sure || !mounted) return;
    needsPin ? await _withPin(command, title, tr.ctlPinClear) : await control(context, command, tr.ctlPinClear);
  }

  @override
  Widget build(BuildContext context) {
    final car = widget.controls, busy = ref.watch(commandProvider) != null;
    final sentry = ref.watch(vehicleStateProvider.select((s) => s.value?.sentryMode)) ?? car.sentry;
    final limit = car.speedLimit, parental = car.parental;
    final min = _step(limit?['minMph'] as num? ?? 50, up: true), max = _step(limit?['maxMph'] as num? ?? 120, up: false);
    final set = switch (limit?['mph']) { final num mph => kmhOf(mph), _ => null };
    final speed = (_speed ?? set)?.clamp(min, max);
    final parentalOn = parental?['active'] == true;
    Widget quiet(String label, VoidCallback onTap) => Padding(padding: const EdgeInsets.only(top: 10), child: BigButton.quiet(context, label, onPressed: busy ? null : onTap));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Panel(children: [
        OnOff(title: tr.sentry, value: sentry, onChanged: (v) => control(context, v ? 'sentry_on' : 'sentry_off', _state(tr.sentry, v))),
      ]),
      Panel(children: [
        OnOff(title: tr.ctlValet, detail: tr.ctlValetWhat, value: car.valet, onChanged: (v) {
          if (v && car.valetNeedsPin) {
            _withPin('valet_on', tr.ctlValet, _state(tr.ctlValet, true), key: 'password');
          } else {
            control(context, v ? 'valet_on' : 'valet_off', _state(tr.ctlValet, v));
          }
        }),
        if (car.valet == false && !car.valetNeedsPin) quiet(tr.ctlValetReset, () => _clear('valet_pin_reset', tr.ctlValet)),
      ]),
      Panel(children: [
        OnOff(title: tr.ctlSpeed, value: limit?['active'] as bool?, onChanged: (v) => _withPin(v ? 'speed_limit_on' : 'speed_limit_off', tr.ctlSpeed, _state(tr.ctlSpeed, v))),
        const SizedBox(height: 6),
        Dial(
          title: tr.ctlSpeedSet,
          value: speed,
          from: 110,
          min: min,
          max: max,
          step: 5,
          text: (v) => '$v km/h',
          changed: _speed != null && _speed != set,
          onChanged: (v) => setState(() => _speed = v),
          onSend: () async {
            final done = await control(context, 'speed_limit_set', '${tr.ctlSpeedSet} $speed km/h', {'limit_mph': _mph(speed!)});
            if (done && mounted) setState(() => _speed = null);
          },
        ),
        if (limit?['pinSet'] == true && limit?['active'] != true) quiet(tr.ctlPinClear, () => _clear('speed_limit_pin_clear', tr.ctlSpeed, needsPin: true)),
      ]),
      Panel(children: [
        OnOff(title: tr.ctlPinDrive, detail: tr.ctlPinDriveWhat, value: car.pinToDrive, onChanged: (v) => v
            ? _withPin('pin_to_drive_on', tr.ctlPinDrive, _state(tr.ctlPinDrive, true), key: 'password')
            : control(context, 'pin_to_drive_off', _state(tr.ctlPinDrive, false))),
      ]),
      Panel(children: [
        OnOff(title: tr.ctlParental, detail: tr.ctlParentalWhat, value: parental?['active'] as bool?,
            onChanged: (v) => _withPin(v ? 'parental_on' : 'parental_off', tr.ctlParental, _state(tr.ctlParental, v))),
        if (!parentalOn) ...[
          if (!_picking) quiet(tr.ctlParentalPick, () => setState(() => _picking = true)),
          if (_picking) ...[
            for (final MapEntry(key: setting, value: name) in _limits.entries) ...[
              OnOff(title: name, value: car.parentalLimit(setting), divider: true, onChanged: (v) => _limit(setting, name, v)),
              if (setting == 'SpeedLimit')
                Dial(
                  title: tr.ctlSpeedSet, value: _childSpeed, from: 110, min: 85, max: 190, step: 5, text: (v) => '$v km/h',
                  changed: _childSpeed != null && (car.parentalLimit(setting) ?? false),
                  onChanged: (v) => setState(() => _childSpeed = v),
                  onSend: () => control(context, 'parental_speed', '${tr.ctlSpeedSet} $_childSpeed km/h', {'limit_mph': _mph(_childSpeed!)}),
                ),
            ],
          ],
          if (parental?['pinSet'] == true) quiet(tr.ctlPinClear, () => _clear('parental_pin_clear', tr.ctlParental)),
        ],
      ]),
    ]);
  }

  Future<void> _limit(String setting, String name, bool on) => control(context, 'parental_setting', _state(name, on), {'setting': setting, 'enable': on});

  /// The nearest step of 5 km/h inside the car's own range.
  static int _step(num mph, {required bool up}) => (up ? (mph * 1.609344 / 5).ceil() : (mph * 1.609344 / 5).floor()) * 5;
  static double _mph(int kmh) => double.parse(mphOf(kmh).toStringAsFixed(2));
}
