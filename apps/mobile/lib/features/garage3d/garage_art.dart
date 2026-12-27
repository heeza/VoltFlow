import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart';
import 'package:flutter_scene/gpu.dart' show SamplerAddressMode;
import 'package:flutter_scene/scene.dart';

import '../../l10n/l10n.dart';

/// Everything painted on the garage, drawn here instead of shipped as pictures: lettering, stripes, scuffs, soft light.
class GarageArt {
  GarageArt._(List<Texture2D> t)
      : grain = t[0], sign = t[1], plate = t[2], digits = t[3], comma = t[4], unit = t[5], curb = t[6], guard = t[7],
        glow = t[8], shadow = t[9], beam = t[10], blank = t[11], colon = t[12];

  final Texture2D grain, sign, plate, digits, comma, unit, curb, guard, glow, shadow, beam, blank, colon;

  static const _once = TextureSampling(addressMode: SamplerAddressMode.clampToEdge);

  static Future<GarageArt> draw() async => GarageArt._(await Future.wait([
        _picture(512, 512, _scuffs, content: TextureContent.data, sampling: const TextureSampling()),
        _picture(1024, 256, (canvas) {
          _text(canvas, 'B2', const Offset(180, 128), 190, FontWeight.w900);
          _text(canvas, tr.floorSign, const Offset(640, 134), 92, FontWeight.w800, width: 680);
        }),
        _picture(1040, 220, _plate),
        _picture(170, 256 * 11, _digitStrip),
        _picture(106, 256, (canvas) => _text(canvas, ',', const Offset(53, 118), 250, FontWeight.w900)),
        _picture(208, 256, (canvas) => _text(canvas, tr.wonSign, const Offset(104, 140), 190, FontWeight.w900)),
        _picture(256, 32, (canvas) => _stripes(canvas, 256, 32, 32)),
        _picture(256, 390, (canvas) => _stripes(canvas, 256, 390, 72)),
        Future.value(Texture2D.fromPixels(
            pixels(128, 128, (x, y) {
              final r = math.sqrt(x * x + y * y);
              return r >= 1 ? 0 : math.pow(1 - r, 2) * .35 + math.exp(-r * r * 60) * .75 + math.exp(-r * 9) * .2;
            }),
            128, 128, sampling: _once)),
        Future.value(Texture2D.fromPixels(pixels(96, 192, _contactShadow, white: 0), 96, 192, sampling: _once)),
        Future.value(Texture2D.fromPixels(pixels(64, 128, _beam), 64, 128, sampling: _once)),
        Future.value(Texture2D.fromPixels(Uint8List(16), 2, 2, sampling: _once)),
        _picture(106, 256, (canvas) => _text(canvas, ':', const Offset(53, 112), 230, FontWeight.w900)),
      ]));

  /// One line of lettering, as wide as the floor caption.
  Future<Texture2D> caption(String text) =>
      _picture(1024, 150, (canvas) => _text(canvas, text, const Offset(512, 75), 84, FontWeight.w800, width: 1000));

  static Uint8List pixels(int width, int height, double Function(double x, double y) alpha, {int white = 255}) {
    final data = Uint8List(width * height * 4);
    for (var j = 0; j < height; j++) {
      for (var i = 0; i < width; i++) {
        final at = (j * width + i) * 4;
        data[at] = data[at + 1] = data[at + 2] = white;
        data[at + 3] = (alpha((i + .5) / width * 2 - 1, (j + .5) / height * 2 - 1).clamp(0.0, 1.0) * 255).round();
      }
    }
    return data;
  }

  static Future<Texture2D> _picture(int width, int height, void Function(Canvas) paint,
      {TextureContent content = TextureContent.color, TextureSampling sampling = _once}) async {
    final recorder = ui.PictureRecorder();
    paint(Canvas(recorder));
    final picture = recorder.endRecording();
    final image = await picture.toImage(width, height);
    picture.dispose();
    try {
      return await Texture2D.fromImage(image, content: content, sampling: sampling);
    } finally {
      image.dispose();
    }
  }

  static void _text(Canvas canvas, String text, Offset centre, double size, FontWeight weight, {Color color = const Color(0xFFFFFFFF), double width = double.infinity}) {
    final painter = TextPainter(
      text: TextSpan(text: text, style: TextStyle(fontFamily: 'Wanted Sans', fontSize: size, height: 1, fontWeight: weight, color: color)),
      textDirection: TextDirection.ltr,
    )..layout();
    // Some languages need more letters than the paint has room for.
    final fit = math.min(1.0, width / painter.width);
    canvas
      ..save()
      ..translate(centre.dx, centre.dy)
      ..scale(fit);
    painter.paint(canvas, Offset(-painter.width / 2, -painter.height / 2));
    canvas.restore();
    painter.dispose();
  }

  static void _digitStrip(Canvas canvas) {
    canvas.saveLayer(null, Paint());
    for (var i = 0; i < 11; i++) {
      _text(canvas, '${i % 10}', Offset(85, 256.0 * i + 128), 250, FontWeight.w900);
    }
    // Paint on concrete wears off in specks.
    final random = math.Random(99), wear = Paint()..blendMode = BlendMode.dstOut;
    for (var i = 0; i < 2600; i++) {
      wear.color = Color.fromRGBO(0, 0, 0, .16 + random.nextDouble() * .3);
      canvas.drawRect(
          Rect.fromLTWH(random.nextDouble() * 170, random.nextDouble() * 2816, 1 + random.nextDouble() * 3, 1 + random.nextDouble() * 2), wear);
    }
    canvas.restore();
  }

  static void _plate(Canvas canvas) {
    final board = RRect.fromRectAndRadius(const Rect.fromLTWH(0, 0, 1040, 220), const Radius.circular(26));
    canvas
      ..drawRRect(board, Paint()..color = const Color(0xFFB0DBEE))
      ..drawRRect(board.deflate(9), Paint()
        ..color = const Color(0xFF23394A)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 7);
    _text(canvas, 'VOLTFLOW', const Offset(520, 112), 158, FontWeight.w800, color: const Color(0xFF122430));
  }

  static void _stripes(Canvas canvas, double width, double height, double step) {
    canvas.drawRect(Rect.fromLTWH(0, 0, width, height), Paint()..color = const Color(0xFFFFC91F));
    final black = Paint()..color = const Color(0xFF161D1A);
    final half = step / 2, lean = math.min(height, 32.0) * .62;
    for (var y = height; y > 0; y -= 32) {
      final up = lean * (height - y) / 32;
      for (var x = -(height / 32).ceil() * step; x < width + step; x += step) {
        canvas.drawPath(
            Path()..addPolygon([Offset(x + up, y), Offset(x + up + half, y), Offset(x + up + half + lean, y - 32), Offset(x + up + lean, y - 32)], true), black);
      }
    }
  }

  /// Scratches and grit, as roughness (green) and metalness (blue, none).
  static void _scuffs(Canvas canvas) {
    Color grey(int v, double a) => Color.fromRGBO(0, v, 0, a);
    canvas.drawRect(const Rect.fromLTWH(0, 0, 512, 512), Paint()..color = const Color(0xFF00B900));
    final random = math.Random(7), paint = Paint();
    double at(double range) => random.nextDouble() * range;
    for (var i = 0; i < 9000; i++) {
      canvas.drawRect(Rect.fromLTWH(at(512), at(512), 1 + at(2), 1 + at(2)), paint..color = grey(random.nextInt(255), .13));
    }
    paint.style = PaintingStyle.stroke;
    for (var i = 0; i < 34; i++) {
      canvas.drawArc(Rect.fromCircle(center: Offset(at(512), at(512)), radius: 40 + at(200)), at(6), 1 + at(4), false,
          paint..color = grey(40, .05 + at(.09))..strokeWidth = 1 + at(7));
    }
  }

  static double _blob(double x, double z, double w, double d, double soft) {
    final a = math.max(x.abs() - w, 0), b = math.max(z.abs() - d, 0);
    return math.exp(-(a * a + b * b) / (soft * soft));
  }

  static double _contactShadow(double x, double y) {
    final px = x * 1.7, pz = y * 3.3;
    var dark = .62 * _blob(px, pz, .62, 1.95, .42) + .30 * _blob(px, pz, .80, 2.2, .14);
    for (final wheel in const [1.588, -1.452]) {
      for (final side in const [-.80, .80]) {
        dark = 1 - (1 - dark) * (1 - .75 * _blob(px - side, pz - wheel, .09, .10, .13));
      }
    }
    return dark * _blob(px, pz, .95, 2.6, .45);
  }

  static double _beam(double x, double y) {
    final far = (y + 1) / 2, spread = x / (.22 + .6 * far), start = math.min(1.0, far * 9);
    return math.pow(1 - far, 1.6) * math.exp(-spread * spread * 2.2) * start * start * (3 - 2 * start);
  }
}
