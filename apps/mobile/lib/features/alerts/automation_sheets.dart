import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../location/location_screen.dart';
import '../pro/pro_screen.dart';

String _time(int hour, int minute) => '${dayPart(hour)} ${hour % 12 == 0 ? 12 : hour % 12}:${minute.toString().padLeft(2, '0')}';

/// When a rule runs, in words. Rules made elsewhere can be more complex than this app writes.
String describeTrigger(AutomationRule rule, List<Place> places) {
  switch (rule.triggerType) {
    case 'SCHEDULE':
      final match = RegExp(r'^(\d+) (\d+) \* \* (\*|1-5|0,6|6,0)$').firstMatch(rule.trigger['cron'] as String? ?? '');
      if (match == null) return '정해 둔 시간에';
      final days = switch (match[3]) { '*' => '매일', '1-5' => '평일', _ => '주말' };
      return '$days ${_time(int.parse(match[2]!), int.parse(match[1]!))}';
    case 'GEOFENCE_ENTER' || 'GEOFENCE_EXIT':
      final name = places.where((p) => p.id == rule.trigger['location_id']).firstOrNull?.name ?? '정해 둔 장소';
      return rule.triggerType == 'GEOFENCE_ENTER' ? '$name에 도착하면' : '$name에서 나오면';
    case 'VEHICLE_EVENT':
      return switch (rule.trigger['event']) {
        'CHARGE_STARTED' => '충전을 시작하면',
        'CHARGE_COMPLETED' => '충전이 끝나면',
        'DRIVE_STARTED' => '출발하면',
        _ => '주차하면',
      };
    default:
      return '';
  }
}

/// Ready-made jobs. Only the time is asked; everything else follows from the job.
enum Job {
  unplugged('충전기가 빠져 있으면 알림', '집에 있고 배터리가 50% 아래일 때 알려 드립니다.', hour: 21, minute: 0),
  preheat('추운 평일 아침에 히터 켜기', '바깥 기온이 5° 아래일 때만 켭니다. 자는 차를 깨웁니다.', hour: 7, minute: 50),
  homeLimit('집에 오면 80%까지만 충전', '집에 도착하면 충전 한도를 80%로 맞춥니다.');

  const Job(this.title, this.detail, {this.hour, this.minute});
  final String title;
  final String detail;
  final int? hour;
  final int? minute;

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
              {'type': 'PUSH_NOTIFY', 'message': '충전기가 꽂혀 있지 않습니다. 배터리가 50% 아래입니다.'},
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
      return setState(() => problem = '차 위치를 기록해야 쓸 수 있습니다. 아래 버튼에서 켜 주세요.');
    }
    TimeOfDay? at;
    if (job.hour != null) {
      at = await showTimePicker(context: context, initialTime: TimeOfDay(hour: job.hour!, minute: job.minute!), helpText: '몇 시에 할까요?');
      if (at == null || !mounted) return;
    }
    await work(() async {
      final places = await ref.read(placesProvider.future);
      final home = places.where((p) => p.type == 'HOME').firstOrNull;
      if (job.needsHome && home == null) {
        problem = '먼저 설정의 장소에서 집을 등록해 주세요.';
        return;
      }
      await ref.read(apiProvider).post('/vehicles/${ref.read(vehicleProvider)!.id}/automations', body: job.rule(at: at, homeId: home?.id));
      ref.invalidate(automationsProvider);
      if (mounted) Navigator.pop(context);
    });
  }

  @override
  Widget build(BuildContext context) => SheetBody(title: '무엇을 해 둘까요?', children: [
        SheetProblem(problem),
        PlanLimitLink(problem),
        const LocationOffNote('집에 있는지, 바깥이 추운지 알려면 차의 위치가 필요합니다.'),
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
        BigButton.quiet(context, '지우기', busy: busy, onPressed: _delete),
      ]);
}
