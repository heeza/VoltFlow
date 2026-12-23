import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';

import 'svg_path.dart';

/// The car seen from above, nose up, drawn on a 300 x 530 board (the same drawing as the temp-key web page).
/// [lights] is 1 in a lit garage and 0 when the car sleeps. [beams] turns the headlights on.
class CarView extends StatelessWidget {
  const CarView({super.key, this.lights = 1, this.beams = false, this.charging = false});

  static const aspectRatio = 300 / 530;

  final double lights;
  final bool beams;
  final bool charging;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: RepaintBoundary(
          child: AspectRatio(aspectRatio: aspectRatio, child: CustomPaint(painter: _CarPainter(lights, beams, charging))),
        ),
      );
}

/// The right half and its mirror image.
Path _both(String d) {
  final right = svgPath(d);
  final mirror = Matrix4.identity()
    ..setEntry(0, 0, -1)
    ..setEntry(0, 3, 240);
  return Path()
    ..addPath(right, Offset.zero)
    ..addPath(right.transform(mirror.storage), Offset.zero);
}

final _body = svgPath('M120 8C152 8 180 12 195 29C207 43 211 68 212 102L214 180C215.5 250 215.5 320 213 392C211.5 432 208 462 196 477C182 491 152 494 120 494C88 494 58 491 44 477C32 462 28.5 432 27 392C24.5 320 24.5 250 26 180L28 102C29 68 33 43 45 29C60 12 88 8 120 8Z');
final _glass = svgPath('M120 127C146 127 171 133 189 158C193.5 200 193 300 187 358C182.5 392 173 414 160 423C140 430 100 430 80 423C67 414 57.5 392 53 358C47 300 46.5 200 51 158C69 133 94 127 120 127Z');
final _beams = _both('M180 34L206 48L300 -330L128 -330Z');
final _mirrors = _both('M208 160C217 155 229 157 231 165C232 174 226 180 212 179Z');
final _hoodShade = _both('M186 150C184 104 176 60 160 26');
final _shoulder = _both('M202 110C205 220 205 330 202 430');
final _hood = svgPath('M58 146C54 104 60 60 80 33C104 25 136 25 160 33C180 60 186 104 182 146');
final _trunk = svgPath('M62 418C62 440 67 461 77 472C104 479 136 479 163 472C173 461 178 440 178 418');
final _seams = _both('M192 188C200 187 208 187 216 188M192 274C200 273 208 273 216 274M184 362C196 358 206 360 214 372');
final _handles = _both('M208.5 246V262M208 332V348');
final _rails = _both('M184 164C177 178 171 191 168 206C172 260 172 316 166 366C163 388 158 402 152 416');
final _bars = Path()
  ..addPath(svgPath('M71 206C100 199 140 199 169 206M75 368C102 374 138 374 165 368'), Offset.zero)
  ..addPath(_both('M171 276L190 275'), Offset.zero);
final _roof = svgPath('M75 211C102 204 138 204 165 211C169 262 168 314 162 363C137 368 103 368 78 363C72 314 71 262 75 211Z');
final _windshield = svgPath('M70 160C95 144 145 144 170 160L158 192C135 188 105 188 82 192Z');
final _lamps = _both('M181 25C197 32 205 48 208 74C201 62 193 47 176 33Z');
final _tail = svgPath('M44 468C58 485 86 487 120 487C154 487 182 485 196 468');
final _port = svgPath('M29 428C31 440 33 448 36 455');

class _CarPainter extends CustomPainter {
  _CarPainter(this.lights, this.beams, this.charging);
  final double lights;
  final bool beams;
  final bool charging;

  Color _c(int off, int on) => Color.lerp(Color(0xFF000000 | off), Color(0xFF000000 | on), lights)!;
  double _o(double off, double on) => ui.lerpDouble(off, on, lights)!;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 300, size.height / 530);
    canvas.translate(30, 10);
    const shade = Color(0xFF0C2A20);
    Paint fill(Color color, [double blur = 0]) => Paint()
      ..color = color
      ..maskFilter = blur > 0 ? MaskFilter.blur(BlurStyle.normal, blur) : null;
    Paint stroke(Color color, double width, [double blur = 0]) => fill(color, blur)
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..strokeCap = StrokeCap.round;
    final seam = stroke(shade.withValues(alpha: _o(.55, .32)), 1.3);

    if (beams) {
      canvas.drawPath(
          _beams,
          Paint()
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 9)
            ..shader = ui.Gradient.linear(const Offset(0, 30), const Offset(0, -330),
                const [Color(0xD9FFF6D8), Color(0x52FFF1C4), Color(0x00FFF1C4)], const [0, .35, 1]));
    }
    const under = Color(0xFF04150E);
    canvas.drawPath(_body.shift(const Offset(5, 14)), fill(under.withValues(alpha: _o(.55, .42)), 13));
    canvas.drawPath(_body.shift(const Offset(1, 4)), fill(under.withValues(alpha: .5), 4));
    canvas.drawPath(_mirrors, fill(_c(0x46524C, 0xDFE6E4)));
    canvas.drawPath(_mirrors, stroke(shade.withValues(alpha: .25), .8));

    final paint = ui.Gradient.linear(const Offset(24, 0), const Offset(216, 0), [
      _c(0x39443F, 0xAEB9B6), _c(0x59655F, 0xE3E9E7), _c(0x6B7872, 0xFBFDFC), _c(0x74827B, 0xFFFFFF),
      _c(0x647069, 0xF3F6F5), _c(0x4C5752, 0xD5DDDB), _c(0x2F3935, 0x9CA8A5),
    ], const [0, .07, .2, .5, .8, .93, 1]);
    canvas.drawPath(_body, Paint()..shader = paint);
    canvas.save();
    canvas.clipPath(_body);
    canvas.drawPath(
        _body,
        Paint()
          ..shader = ui.Gradient.linear(const Offset(0, 8), const Offset(0, 494), [
            shade.withValues(alpha: .2), shade.withValues(alpha: 0), shade.withValues(alpha: 0), shade.withValues(alpha: .3),
          ], const [0, .06, .9, 1]));
    canvas.drawPath(_hoodShade, stroke(shade.withValues(alpha: _o(.3, .12)), 9, 4));
    canvas.drawPath(_shoulder, stroke(const Color(0xFFFFFFFF).withValues(alpha: _o(.08, .9)), 3, 4));
    canvas.drawPath(_hood, seam);
    canvas.drawPath(_trunk, seam);
    canvas.drawPath(_seams, seam);
    canvas.drawPath(_handles, stroke(shade.withValues(alpha: .38), 2.2));
    canvas.restore();

    canvas.drawPath(
        _glass,
        Paint()
          ..shader = ui.Gradient.linear(const Offset(50, 130), const Offset(190, 430),
              [_c(0x1A2522, 0x3D504C), _c(0x0F1815, 0x17231F), _c(0x0C1412, 0x0F1916), _c(0x18231F, 0x30423E)], const [0, .3, .62, 1]));
    canvas.drawPath(_rails, stroke(const Color(0xFFFFFFFF), 5)..shader = paint);
    canvas.drawPath(_bars, stroke(_c(0x2A3531, 0x5A6A66), 2.2));
    const white = Color(0xFFFFFFFF);
    canvas.drawPath(
        _roof,
        Paint()
          ..shader = ui.Gradient.linear(const Offset(70, 200), const Offset(180, 380), [
            white.withValues(alpha: _o(.04, .17)), white.withValues(alpha: _o(.01, .03)), white.withValues(alpha: 0), white.withValues(alpha: _o(.02, .06)),
          ], const [0, .45, .46, 1]));
    canvas.drawPath(_windshield, fill(white.withValues(alpha: _o(.03, .09))));
    canvas.drawPath(_lamps, fill(beams ? const Color(0xFFFFF8DF) : _c(0x7D8B85, 0xF4FAF8)));
    canvas.drawPath(_lamps, stroke(shade.withValues(alpha: .5), .9));
    canvas.drawPath(_tail, stroke(_c(0x74251D, 0xC5311F), 4));
    canvas.drawPath(_port, stroke(charging ? const Color(0xFF23E39B) : _c(0x4E5C56, 0x8D9A96), charging ? 6 : 3.5));
  }

  @override
  bool shouldRepaint(_CarPainter old) => old.lights != lights || old.beams != beams || old.charging != charging;
}
