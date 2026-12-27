import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../l10n/l10n.dart';
import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';

/// One charge, and the way to correct its price.
class ChargeSheet extends ConsumerStatefulWidget {
  const ChargeSheet(this.charge, {super.key});
  final Charge charge;
  @override
  ConsumerState<ChargeSheet> createState() => _ChargeSheetState();
}

class _ChargeSheetState extends ConsumerState<ChargeSheet> with SheetWork {
  final _price = TextEditingController();
  final _place = TextEditingController();
  bool _editing = false;
  bool _remember = false;

  @override
  void dispose() {
    _price.dispose();
    _place.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final price = double.tryParse(_price.text.trim());
    if (price == null || price < 1 || price > 2000) return setState(() => problem = tr.needPrice);
    final name = _place.text.trim();
    if (_remember && name.isEmpty) return setState(() => problem = tr.needThisPlaceName);
    await work(() async {
      await ref.read(apiProvider).patch('/charges/${widget.charge.id}/tariff', {
        'unitPriceKrw': price,
        if (_remember) 'savePresetForLocation': {'name': name, 'locationType': 'CUSTOM', 'radiusMeters': 150},
      });
      ref.invalidate(chargesProvider);
      if (_remember) ref.invalidate(placesProvider);
      if (mounted) Navigator.pop(context);
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.charge;
    final now = ref.watch(clockProvider)();
    final sub = Type.body.copyWith(color: context.garage.sub);
    return SheetBody(title: c.place, children: [
      Text(c.endedAt == null ? tr.since(from: dayAndClock(c.startedAt, now)) : tr.fromTo(from: dayAndClock(c.startedAt, now), to: clock(c.endedAt!)), style: sub),
      const SizedBox(height: 12),
      InfoRow(title: tr.charged, value: c.energyKwh == null ? tr.unknown : '${oneDecimal(c.energyKwh!)} kWh'),
      InfoRow(title: tr.priceRow, value: c.unitPriceKrw == null ? tr.unknown : tr.won(amount: oneDecimal(c.unitPriceKrw!)), valueDetail: c.manual ? tr.priceTyped : null),
      InfoRow(title: tr.paid, value: c.costKrw == null ? tr.settling : won(c.costKrw!)),
      if (c.needsReview && !_editing)
        Padding(padding: const EdgeInsets.only(top: 6), child: Prose(tr.priceGuessed, style: sub)),
      const SizedBox(height: 16),
      if (!_editing)
        BigButton(tr.priceFix, onPressed: () => setState(() => _editing = true))
      else ...[
        TextField(
          controller: _price,
          autofocus: true,
          style: Type.body,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.]'))],
          decoration: InputDecoration(hintText: tr.priceAsk, suffixText: tr.wonSign),
        ),
        InfoRow(
          divider: false,
          title: tr.priceAlwaysHere,
          trailing: Switch(value: _remember, onChanged: (v) => setState(() => _remember = v)),
        ),
        if (_remember) ...[
          TextField(controller: _place, maxLength: 40, style: Type.body, decoration: InputDecoration(hintText: tr.placeNameHint, counterText: '')),
          const SizedBox(height: 14),
        ],
        SheetProblem(problem),
        BigButton(tr.priceRedo, busy: busy, onPressed: _save),
      ],
    ]);
  }
}
