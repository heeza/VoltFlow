import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

/// How long the car may still stand in its charging bay, and the way out when the limit does not apply here.
class BayLimitSheet extends ConsumerWidget {
  const BayLimitSheet({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(minuteProvider);
    final bay = ref.watch(chargingBayProvider).value, now = ref.watch(clockProvider)();
    final sub = Type.body.copyWith(color: context.garage.sub);
    if (bay == null) {
      return SheetBody(title: '차가 충전 구역을 떠났습니다', children: [BigButton('닫기', onPressed: () => Navigator.pop(context))]);
    }
    final place = (ref.watch(placesProvider).value ?? const <Place>[]).where((p) => p.id == bay.placeId).firstOrNull;
    return SheetBody(title: bay.over(now) ? '옮길 시간이 지났습니다' : '${bay.deadline(now)}까지 옮기세요', children: [
      Prose('${bay.kindName} 충전 구역에 전기차가 ${bay.limitHours}시간 넘게 서 있으면 과태료 10만 원이 나올 수 있습니다. 충전이 끝났어도 시간은 계속 갑니다.', style: sub),
      const SizedBox(height: 14),
      InfoRow(divider: false, title: '시간을 세기 시작한 때', value: dayAndClock(bay.since, now)),
      if (place != null)
        BayLimitSwitch(place)
      else
        Prose('단독주택이나 100세대가 안 되는 아파트의 완속 충전기는 과태료 대상이 아닙니다. 설정에서 이 장소를 등록하면 알림을 끌 수 있습니다.', style: sub),
      const SizedBox(height: 12),
      Prose('주차한 때와 충전기를 꽂은 때 중 빠른 쪽부터 셉니다. 실제 단속 기준은 지역마다 다를 수 있습니다.', style: Type.small.copyWith(color: context.garage.sub)),
    ]);
  }
}

/// Only the owner knows whether a place is exempt.
class BayLimitSwitch extends ConsumerWidget {
  const BayLimitSwitch(this.place, {super.key});
  final Place place;

  @override
  Widget build(BuildContext context, WidgetRef ref) => InfoRow(
        title: '${place.name}에서 과태료 알림 받기',
        detail: '단독주택이나 100세대가 안 되는 아파트라면 끄세요',
        trailing: Semantics(
          label: '${place.name}에서 과태료 알림 받기',
          child: Switch(
            value: place.bayLimitApplies,
            onChanged: (on) async {
              try {
                await ref.read(apiProvider).patch('/locations/${place.id}', {'chargingLimitApplies': on});
              } on ApiError catch (error) {
                if (context.mounted) showMessage(context, messageFor(error));
              }
              ref
                ..invalidate(placesProvider)
                ..invalidate(chargingBayProvider);
            },
          ),
        ),
      );
}
