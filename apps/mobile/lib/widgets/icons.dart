import 'package:flutter/widgets.dart';

import 'svg_path.dart';

/// VoltFlow's own line icons on a 24 x 24 board.
enum VfIcon {
  lock('M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5z'),
  unlock('M6 11V8a6 6 0 0 1 11.6-2M5 11h14v10H5z'),
  fan('M12 12c0-5 1-8 4-8s3 5-4 8c5 0 8 1 8 4s-5 3-8-4c0 5-1 8-4 8s-3-5 4-8c-5 0-8-1-8-4s5-3 8 4'),
  nav('M21 3 3 10.5l7.5 3L13.5 21z'),
  key('M14.5 9.5a4.5 4.5 0 1 0-2 3.7L15 15.7h2.5v2.5H20V21h2M8.5 8.5h.01'),
  car('M4 16v-4l2.5-6h11L20 12v4zM4 12h16M6 16v3M18 16v3'),
  bolt('M13 2 5 14h6l-1 8 8-12h-6z'),
  road('M8 3 4 21M16 3l4 18M12 4v3M12 11v3M12 18v3'),
  bell('M6 17V10a6 6 0 0 1 12 0v7l2 2H4zM10 22h4'),
  down('m6 9 6 6 6-6'),
  back('m15 6-6 6 6 6'),
  next('m9 6 6 6-6 6'),
  share('M12 15V3M8 7l4-4 4 4M5 12v9h14v-9'),
  check('m5 12.5 4.5 4.5L19 7.5');

  const VfIcon(this.data);
  final String data;
}

class VfIconView extends StatelessWidget {
  const VfIconView(this.icon, {super.key, this.size = 24, this.color, this.fill});
  final VfIcon icon;
  final double size;
  final Color? color;
  final Color? fill;

  @override
  Widget build(BuildContext context) => CustomPaint(
      size: Size.square(size),
      painter: _IconPainter(icon, color ?? DefaultTextStyle.of(context).style.color ?? const Color(0xFF10231C), fill));
}

class _IconPainter extends CustomPainter {
  _IconPainter(this.icon, this.color, this.fill);
  final VfIcon icon;
  final Color color;
  final Color? fill;
  static final _paths = <VfIcon, Path>{};

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24);
    final path = _paths[icon] ??= svgPath(icon.data);
    if (fill != null) canvas.drawPath(path, Paint()..color = fill!);
    canvas.drawPath(
        path,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round);
  }

  @override
  bool shouldRepaint(_IconPainter old) => old.icon != icon || old.color != color || old.fill != fill;
}
