import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/format.dart';
import '../../core/models.dart' hide Page;
import '../../core/theme.dart';
import '../../widgets/common.dart';

/// The month as a picture to share. It names no place and no car.
class ReceiptSheet extends ConsumerStatefulWidget {
  const ReceiptSheet({super.key, required this.month, required this.totals});
  final Month month;
  final ChargeTotals totals;
  @override
  ConsumerState<ReceiptSheet> createState() => _ReceiptSheetState();
}

class _ReceiptSheetState extends ConsumerState<ReceiptSheet> with SheetWork {
  final _picture = GlobalKey();

  Future<void> _share() => work(() async {
        final boundary = _picture.currentContext!.findRenderObject()! as RenderRepaintBoundary;
        final image = await boundary.toImage(pixelRatio: 3);
        final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
        image.dispose();
        await SharePlus.instance.share(ShareParams(
          files: [XFile.fromData(bytes!.buffer.asUint8List(), mimeType: 'image/png')],
          fileNameOverrides: ['voltflow-${widget.month.param}.png'],
        ));
      });

  @override
  Widget build(BuildContext context) {
    final t = widget.totals;
    Widget line(String name, String value) => Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Row(children: [Expanded(child: Text(name, style: Type.body)), Text(value, style: Type.strong)]),
        );
    return SheetBody(title: '정산 공유하기', children: [
      RepaintBoundary(
        key: _picture,
        child: MediaQuery.withNoTextScaling(
          child: Container(
            color: Garage.green,
            padding: const EdgeInsets.fromLTRB(24, 26, 24, 22),
            child: DefaultTextStyle.merge(
              style: const TextStyle(color: Colors.white),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('${widget.month.month}월 전기차 충전비', style: Type.section),
                const SizedBox(height: 4),
                FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(won(t.costKrw), style: Type.won)),
                const SizedBox(height: 14),
                line('충전', '${t.sessions}번, ${oneDecimal(t.energyKwh)} kWh'),
                if (t.savingsKrw > 0) line('휘발유였다면', won(t.gasolineKrw)),
                if (t.savingsKrw > 0) line('아낀 돈', won(t.savingsKrw)),
                const SizedBox(height: 18),
                const Text('VoltFlow', style: Type.strong),
              ]),
            ),
          ),
        ),
      ),
      const SizedBox(height: 20),
      SheetProblem(problem),
      BigButton('이미지로 공유하기', busy: busy, onPressed: _share),
    ]);
  }
}
