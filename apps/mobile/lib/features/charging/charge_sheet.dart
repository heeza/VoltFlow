import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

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
    if (price == null || price < 1 || price > 2000) return setState(() => problem = '1 kWh 요금을 1원에서 2,000원 사이로 넣어 주세요.');
    final name = _place.text.trim();
    if (_remember && name.isEmpty) return setState(() => problem = '이 장소의 이름을 넣어 주세요.');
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
      Text('${dayAndClock(c.startedAt, now)}부터${c.endedAt == null ? '' : ' ${clock(c.endedAt!)}까지'}', style: sub),
      const SizedBox(height: 12),
      InfoRow(title: '충전한 양', value: c.energyKwh == null ? '모름' : '${oneDecimal(c.energyKwh!)} kWh'),
      InfoRow(title: '1 kWh 요금', value: c.unitPriceKrw == null ? '모름' : '${oneDecimal(c.unitPriceKrw!)}원', valueDetail: c.manual ? '직접 고친 요금' : null),
      InfoRow(title: '낸 돈', value: c.costKrw == null ? '계산 중' : won(c.costKrw!)),
      if (c.needsReview && !_editing)
        Padding(padding: const EdgeInsets.only(top: 6), child: Prose('충전소 요금을 찾지 못해 평균 요금으로 계산했습니다. 실제 요금을 넣어 주세요.', style: sub)),
      const SizedBox(height: 16),
      if (!_editing)
        BigButton('요금 고치기', onPressed: () => setState(() => _editing = true))
      else ...[
        TextField(
          controller: _price,
          autofocus: true,
          style: Type.body,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[\d.]'))],
          decoration: const InputDecoration(hintText: '1 kWh에 얼마였나요?', suffixText: '원'),
        ),
        InfoRow(
          divider: false,
          title: '이 장소에서는 항상 이 요금으로',
          trailing: Switch(value: _remember, onChanged: (v) => setState(() => _remember = v)),
        ),
        if (_remember) ...[
          TextField(controller: _place, maxLength: 40, style: Type.body, decoration: const InputDecoration(hintText: '장소 이름 (예: 우리 아파트)', counterText: '')),
          const SizedBox(height: 14),
        ],
        SheetProblem(problem),
        BigButton('이 요금으로 다시 계산하기', busy: busy, onPressed: _save),
      ],
    ]);
  }
}
