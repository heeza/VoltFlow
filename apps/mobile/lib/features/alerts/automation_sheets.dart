import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../location/location_screen.dart';
import '../pro/pro_screen.dart';

/// When a rule runs, in words. Rules made elsewhere can be more complex than this app writes.
String describeTrigger(AutomationRule rule, List<Place> places) {
  switch (rule.triggerType) {
    case 'SCHEDULE':
      final match = RegExp(r'^(\d+) (\d+) \* \* (\*|1-5|0,6|6,0)$').firstMatch(rule.trigger['cron'] as String? ?? '');
      if (match == null) return tr.atSetTime;
      final time = clockOf(int.parse(match[2]!), int.parse(match[1]!));
      return switch (match[3]) { '*' => tr.everyDay(time: time), '1-5' => tr.weekdays(time: time), _ => tr.weekends(time: time) };
    case 'GEOFENCE_ENTER' || 'GEOFENCE_EXIT':
      final name = places.where((p) => p.id == rule.trigger['location_id']).firstOrNull?.name ?? tr.setPlace;
      return rule.triggerType == 'GEOFENCE_ENTER' ? tr.whenArriving(place: name) : tr.whenLeaving(place: name);
    case 'VEHICLE_EVENT':
      return switch (rule.trigger['event']) {
        'CHARGE_STARTED' => tr.whenChargeStarts,
        'CHARGE_COMPLETED' => tr.whenChargeEnds,
        'DRIVE_STARTED' => tr.whenDriving,
        _ => tr.whenParked,
      };
    default:
      return '';
  }
}

/// Ready-made jobs. Only the time is asked; everything else follows from the job.
enum Job {
  unplugged(hour: 21, minute: 0),
  preheat(hour: 7, minute: 50),
  homeLimit();

  const Job({this.hour, this.minute});
  final int? hour;
  final int? minute;

  String get title => switch (this) {
        Job.unplugged => tr.jobUnplugged,
        Job.preheat => tr.jobPreheat,
        Job.homeLimit => tr.jobHomeLimit,
      };

  String get detail => switch (this) {
        Job.unplugged => tr.jobUnpluggedDetail,
        Job.preheat => tr.jobPreheatDetail,
        Job.homeLimit => tr.jobHomeLimitDetail,
      };

  bool get needsHome => this != Job.preheat;

  Json rule({required TimeOfDay? at, required String? homeId}) => switch (this) {
        Job.unplugged => {
            'name': title,
            'trigger_type': 'SCHEDULE',
            'trigger_config': {'cron': '${at!.minute} ${at.hour} * * *'},
            'conditions': [
              {'field': 'locationType', 'op': '==', 'value': 'HOME'},
              {'field': 'chargeState', 'op': '==', 'value': 'Disconnected'},
              {'field': 'soc', 'op': '<', 'value': 50},
            ],
            'actions': [
              {'type': 'PUSH_NOTIFY', 'message': tr.jobUnpluggedMessage},
            ],
          },
        Job.preheat => {
            'name': title,
            'trigger_type': 'SCHEDULE',
            'trigger_config': {'cron': '${at!.minute} ${at.hour} * * 1-5'},
            'conditions': [
              {'field': 'weatherTempC', 'op': '<', 'value': 5},
            ],
            'actions': [
              {'type': 'TESLA_COMMAND', 'command': 'climate_on', 'params': <String, dynamic>{}},
            ],
          },
        Job.homeLimit => {
            'name': title,
            'trigger_type': 'GEOFENCE_ENTER',
            'trigger_config': {'location_id': homeId!},
            'conditions': <Json>[],
            'actions': [
              {'type': 'TESLA_COMMAND', 'command': 'charge_limit', 'params': {'percent': 80}},
            ],
          },
      };
}

class NewAutomationSheet extends ConsumerStatefulWidget {
  const NewAutomationSheet({super.key});
  @override
  ConsumerState<NewAutomationSheet> createState() => _NewAutomationSheetState();
}

class _NewAutomationSheetState extends ConsumerState<NewAutomationSheet> with SheetWork {
  Future<void> _add(Job job) async {
    if (ref.read(locationConsentProvider).value?.agreed == false) {
      return setState(() => problem = tr.jobNeedsLocation);
    }
    TimeOfDay? at;
    if (job.hour != null) {
      at = await showTimePicker(context: context, initialTime: TimeOfDay(hour: job.hour!, minute: job.minute!), helpText: tr.jobTime);
      if (at == null || !mounted) return;
    }
    await work(() async {
      final places = await ref.read(placesProvider.future);
      final home = places.where((p) => p.type == 'HOME').firstOrNull;
      if (job.needsHome && home == null) {
        problem = tr.jobNeedsHome;
        return;
      }
      await ref.read(apiProvider).post('/vehicles/${ref.read(vehicleProvider)!.id}/automations', body: job.rule(at: at, homeId: home?.id));
      ref.invalidate(automationsProvider);
      if (mounted) Navigator.pop(context);
    });
  }

  @override
  Widget build(BuildContext context) => SheetBody(title: tr.jobAsk, children: [
        SheetProblem(problem),
        PlanLimitLink(problem),
        LocationOffNote(tr.jobWhyLocation),
        for (final job in Job.values) InfoRow(title: job.title, detail: job.detail, onTap: busy ? null : () => _add(job)),
      ]);
}

class AutomationSheet extends ConsumerStatefulWidget {
  const AutomationSheet(this.rule, {super.key});
  final AutomationRule rule;
  @override
  ConsumerState<AutomationSheet> createState() => _AutomationSheetState();
}

class _AutomationSheetState extends ConsumerState<AutomationSheet> with SheetWork {
  Future<void> _delete() => work(() async {
        await ref.read(apiProvider).delete('/vehicles/${ref.read(vehicleProvider)!.id}/automations/${widget.rule.id}');
        ref.invalidate(automationsProvider);
        if (mounted) Navigator.pop(context);
      });

  @override
  Widget build(BuildContext context) => SheetBody(title: widget.rule.name, children: [
        Text(describeTrigger(widget.rule, ref.watch(placesProvider).value ?? const []), style: Type.body.copyWith(color: context.garage.sub)),
        const SizedBox(height: 20),
        SheetProblem(problem),
        BigButton.quiet(context, tr.delete, busy: busy, onPressed: _delete),
      ]);
}
