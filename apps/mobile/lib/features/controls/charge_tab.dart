import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../car/commands.dart';
import 'controls.dart';
import 'parts.dart';

class ChargeTab extends ConsumerStatefulWidget {
  const ChargeTab(this.controls, {super.key});
  final Controls controls;
  @override
  ConsumerState<ChargeTab> createState() => _ChargeTabState();
}

class _ChargeTabState extends ConsumerState<ChargeTab> {
  /// Chosen here and not yet sent.
  int? _limit, _amps;

  @override
  Widget build(BuildContext context) {
    final car = widget.controls, g = context.garage;
    final busy = ref.watch(commandProvider) != null;
    final live = ref.watch(vehicleStateProvider).value;
    final charging = car.chargeState == null ? live?.charging : const {'Charging', 'Starting'}.contains(car.chargeState);
    final limit = _limit ?? car.limit, ampsMax = car.ampsMax ?? 32, amps = (_amps ?? car.amps)?.clamp(5, ampsMax < 5 ? 5 : ampsMax);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Panel(
        title: tr.ctlCharging,
        trailing: Text(charging == null ? tr.unknown : (charging ? tr.chargingNow : tr.off), style: Type.strong.copyWith(color: charging ?? false ? Garage.green : g.sub)),
        children: [
          if (charging ?? false)
            BigButton.quiet(context, tr.ctlChargeStop, onPressed: busy ? null : () => control(context, 'charge_stop', tr.ctlChargeStop))
          else
            BigButton(tr.ctlChargeStart, onPressed: busy ? null : () => control(context, 'charge_start', tr.ctlChargeStart)),
        ],
      ),
      Panel(children: [
        Dial(
          title: tr.ctlLimit,
          value: limit,
          from: 80,
          min: 50,
          max: 100,
          text: (v) => '$v%',
          changed: _limit != null && _limit != car.limit,
          onChanged: (v) => setState(() => _limit = v),
          onSend: () async {
            final done = await control(context, 'charge_limit', '${tr.ctlLimit} $limit%', {'percent': limit});
            if (done && mounted) setState(() => _limit = null);
          },
        ),
        const SizedBox(height: 14),
        Dial(
          title: tr.ctlAmps,
          value: amps,
          from: ampsMax,
          min: 5,
          max: ampsMax <= 5 ? 6 : ampsMax,
          text: (v) => '$v A',
          changed: _amps != null && _amps != car.amps,
          onChanged: (v) => setState(() => _amps = v),
          onSend: () async {
            final done = await control(context, 'charge_amps', '${tr.ctlAmps} $amps A', {'charging_amps': amps});
            if (done && mounted) setState(() => _amps = null);
          },
        ),
      ]),
      _plans(tr.ctlChargePlans, null, car.chargePlans, charge: true),
      _plans(tr.ctlWarmPlans, tr.ctlWarmPlansWhat, car.climatePlans, charge: false),
      Panel(children: [
        OnOff(title: tr.ctlLowPower, detail: tr.ctlLowPowerWhat, value: car.lowPower,
            onChanged: (v) => control(context, 'low_power', '${tr.ctlLowPower}, ${v ? tr.on : tr.off}', {'enable': v})),
        OnOff(title: tr.ctlAccessory, value: car.accessoryPower, divider: true,
            onChanged: (v) => control(context, 'accessory_power', '${tr.ctlAccessory}, ${v ? tr.on : tr.off}', {'enable': v})),
      ]),
    ]);
  }

  Widget _plans(String title, String? detail, List<Plan> plans, {required bool charge}) {
    final g = context.garage, busy = ref.watch(commandProvider) != null;
    final kind = charge ? 'charge' : 'precondition';
    return Panel(title: title, detail: detail, children: [
      if (plans.isEmpty && widget.controls.limit != null) Text(tr.ctlNoPlans, style: Type.body.copyWith(color: g.sub)),
      for (final (i, plan) in plans.indexed)
        Opacity(
          opacity: plan.enabled ? 1 : .55,
          child: InfoRow(
            divider: i > 0,
            title: planTitle(plan),
            detail: [if (plan.start != null && plan.end != null) tr.ctlUntil(time: _time(plan.end!)), if (!plan.enabled) tr.off].join(' · ').nullIfEmpty,
            trailing: TextButton(
              onPressed: busy ? null : () => control(context, '${kind}_schedule_remove', '$title, ${tr.delete}', {'schedule_id': plan.id}),
              child: Text(tr.delete, style: Type.body.copyWith(color: g.danger, fontWeight: FontWeight.w800)),
            ),
          ),
        ),
      const SizedBox(height: 14),
      BigButton.quiet(context, tr.ctlAdd, onPressed: busy ? null : () => _add(title, kind, charge: charge)),
    ]);
  }

  Future<void> _add(String title, String kind, {required bool charge}) async {
    final plan = await showGarageSheet<Json>(context, (_) => PlanSheet(title: title, charge: charge));
    if (plan != null && mounted) await control(context, '${kind}_schedule_add', title, plan);
  }
}

extension on String {
  String? get nullIfEmpty => isEmpty ? null : this;
}

String _time(int minutes) => clockOf(minutes ~/ 60 % 24, minutes % 60);

const _week = 127, _workdays = 62, _weekend = 65;

/// '월', 'Mon': 0 is Sunday, as in the car.
String _dayName(int day) => DateFormat.E(intlLocale).format(DateTime.utc(2026, 11, 1 + day));

String planTitle(Plan plan) {
  final time = plan.start != null
      ? _time(plan.start!)
      : plan.end != null
          ? tr.ctlUntil(time: _time(plan.end!))
          : '';
  if (plan.once) return tr.twoParts(a: tr.ctlOnce, b: time);
  return switch (plan.days) {
    _week => tr.everyDay(time: time),
    _workdays => tr.weekdays(time: time),
    _weekend => tr.weekends(time: time),
    final days => '${[for (var d = 0; d < 7; d++) if (days & 1 << d != 0) _dayName(d)].join(' ')} $time',
  };
}

/// Asks when and where a new schedule applies. Returns the parameters of the command.
class PlanSheet extends ConsumerStatefulWidget {
  const PlanSheet({super.key, required this.title, required this.charge});
  final String title;
  final bool charge;
  @override
  ConsumerState<PlanSheet> createState() => _PlanSheetState();
}

class _PlanSheetState extends ConsumerState<PlanSheet> {
  static const _names = ['Sun', 'Mon', 'Tues', 'Wed', 'Thurs', 'Fri', 'Sat'];
  late int _start = widget.charge ? 23 * 60 : 7 * 60 + 30;
  int? _end;
  bool _once = false;
  int _days = _workdays;
  int _place = 0;

  Future<int?> _ask(int from, String title) async {
    final time = await showTimePicker(context: context, initialTime: TimeOfDay(hour: from ~/ 60, minute: from % 60), helpText: title);
    return time == null ? null : time.hour * 60 + time.minute;
  }

  /// The day on which a schedule for once comes next.
  int get _nextDay {
    final korea = kst(ref.read(clockProvider)());
    return (korea.weekday + (_start > korea.hour * 60 + korea.minute ? 0 : 1)) % 7;
  }

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    final here = ref.watch(vehicleStateProvider).value?.location;
    final places = [
      if (here != null) (tr.ctlHere, here),
      for (final p in ref.watch(placesProvider).value ?? const <Place>[]) (p.name, p.point),
    ];
    if (places.isEmpty) {
      return SheetBody(title: widget.title, children: [
        Prose(tr.ctlNeedPlace, style: Type.body.copyWith(color: g.sub)),
        const SizedBox(height: 20),
        BigButton(tr.close, onPressed: () => Navigator.pop(context)),
      ]);
    }
    Widget time(String label, int? value, VoidCallback onTap, {bool divider = true}) => InfoRow(
          divider: divider,
          title: label,
          trailing: Text(value == null ? tr.ctlNoEnd : _time(value), style: Type.strong.copyWith(color: value == null ? g.sub : Garage.green)),
          onTap: onTap,
        );
    return SheetBody(title: widget.title, children: [
      time(widget.charge ? tr.ctlFrom : tr.ctlAt, _start, () async {
        final t = await _ask(_start, widget.charge ? tr.ctlFrom : tr.ctlAt);
        if (t != null && mounted) setState(() => _start = t);
      }, divider: false),
      if (widget.charge)
        time(tr.ctlTo, _end, () async {
          if (_end != null) return setState(() => _end = null);
          final t = await _ask(7 * 60, tr.ctlTo);
          if (t != null && mounted) setState(() => _end = t);
        }),
      const SizedBox(height: 12),
      Segments<bool>({false: tr.ctlRepeat, true: tr.ctlOnce}, selected: _once, onPick: (v) => setState(() => _once = v)),
      if (!_once) ...[
        const SizedBox(height: 16),
        Text(tr.ctlDays, style: Type.strong),
        const SizedBox(height: 8),
        Row(spacing: 5, children: [
          for (final day in const [1, 2, 3, 4, 5, 6, 0])
            Expanded(
              child: Semantics(
                button: true,
                selected: _days & 1 << day != 0,
                child: Material(
                  color: _days & 1 << day != 0 ? Garage.green : g.track,
                  borderRadius: BorderRadius.circular(12),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(12),
                    onTap: () => setState(() => _days ^= 1 << day),
                    child: SizedBox(
                      height: 46,
                      child: Center(
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(_dayName(day), style: Type.strong.copyWith(fontSize: 15, color: _days & 1 << day != 0 ? Colors.white : g.ink)),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ]),
      ],
      const SizedBox(height: 16),
      Text(tr.ctlWhere, style: Type.strong),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final (i, (name, _)) in places.indexed) Choice(name, selected: i == _place, onTap: () => setState(() => _place = i)),
      ]),
      const SizedBox(height: 22),
      BigButton(tr.ctlApply, onPressed: !_once && _days == 0 ? null : () {
        final point = places[_place.clamp(0, places.length - 1)].$2;
        Navigator.pop<Json>(context, {
          'lat': point.lat,
          'lon': point.lng,
          'days_of_week': _once ? _names[_nextDay] : [for (var d = 0; d < 7; d++) if (_days & 1 << d != 0) _names[d]].join(','),
          'one_time': _once,
          if (widget.charge) ...{
            'start_enabled': true,
            'start_time': _start,
            'end_enabled': _end != null,
            'end_time': ?_end,
          } else
            'precondition_time': _start,
        });
      }),
      const SizedBox(height: 10),
      BigButton.quiet(context, tr.cancel, onPressed: () => Navigator.pop(context)),
    ]);
  }
}
