import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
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
      return SheetBody(title: tr.bayLeft, children: [BigButton(tr.close, onPressed: () => Navigator.pop(context))]);
    }
    final place = (ref.watch(placesProvider).value ?? const <Place>[]).where((p) => p.id == bay.placeId).firstOrNull;
    return SheetBody(title: bay.over(now) ? tr.bayOver : tr.bayMoveBy(time: bay.deadline(now)), children: [
      Prose(bay.fast ? tr.bayRuleFast(n: bay.limitHours) : tr.bayRuleSlow(n: bay.limitHours), style: sub),
      const SizedBox(height: 14),
      InfoRow(divider: false, title: tr.baySince, value: dayAndClock(bay.since, now)),
      if (place != null)
        BayLimitSwitch(place)
      else
        Prose(tr.bayExempt, style: sub),
      const SizedBox(height: 12),
      Prose(tr.bayNote, style: Type.small.copyWith(color: context.garage.sub)),
    ]);
  }
}

/// Only the owner knows whether a place is exempt.
class BayLimitSwitch extends ConsumerWidget {
  const BayLimitSwitch(this.place, {super.key});
  final Place place;

  @override
  Widget build(BuildContext context, WidgetRef ref) => InfoRow(
        title: tr.bayAlertAt(place: place.name),
        detail: tr.bayAlertAtDetail,
        trailing: Semantics(
          label: tr.bayAlertAt(place: place.name),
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
