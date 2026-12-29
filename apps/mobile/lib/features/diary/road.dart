import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';

import '../../core/theme.dart';
import '../../widgets/car.dart';
import 'outing.dart';

/// One band of the page: a stop, or the drive to the next one.
class Band {
  Band(this.sky, {this.right = false, this.stop = false, this.first = false, this.last = false});
  final Sky sky;

  /// The road runs on this side of a stop.
  final bool right;
  final bool stop, first, last;
  final key = GlobalKey();
}

/// The road through all bands. It is measured when the bands are laid out, so words of any length and size fit beside it.
class RoadMap {
  RoadMap(this.bands);
  final List<Band> bands;
  static const edge = 42.0;

  List<Rect> _boxes = const [];
  Path path = Path();
  ui.PathMetric? _way;
  double _top = 0, _bottom = 0;

  bool get ready => _way != null;

  /// Reads where the bands are. Cheap when nothing has moved.
  void measure(RenderObject page) {
    final boxes = <Rect>[];
    for (final b in bands) {
      final box = b.key.currentContext?.findRenderObject();
      if (box is! RenderBox || !box.hasSize) return;
      boxes.add(box.localToGlobal(Offset.zero, ancestor: page) & box.size);
    }
    if (_same(boxes)) return;
    _boxes = boxes;
    final width = boxes.first.width, points = <Offset>[];
    double side(Band b) => b.right ? width - edge : edge;
    for (final (i, b) in bands.indexed) {
      final box = boxes[i];
      if (b.first) points.addAll([Offset(edge, box.bottom - 250), Offset(edge, box.bottom - 40)]);
      if (b.stop) points.addAll([Offset(side(b), box.top - 10), Offset(side(b), b.last ? box.top + 150 : box.bottom)]);
    }
    path = Path()..moveTo(points.first.dx, points.first.dy);
    for (var i = 1; i < points.length; i++) {
      final a = points[i - 1], b = points[i], m = (b.dy - a.dy) * .52;
      a.dx == b.dx ? path.lineTo(b.dx, b.dy) : path.cubicTo(a.dx, a.dy + m, b.dx, b.dy - m, b.dx, b.dy);
    }
    _way = path.computeMetrics().first;
    _top = points.first.dy;
    _bottom = points.last.dy;
  }

  bool _same(List<Rect> boxes) {
    if (boxes.length != _boxes.length) return false;
    for (final (i, b) in boxes.indexed) {
      if (b != _boxes[i]) return false;
    }
    return true;
  }

  /// The spot and the heading where the road crosses the height [y].
  ({Offset at, double turn, bool dark})? car(double y) {
    final way = _way;
    if (way == null) return null;
    final goal = y.clamp(_top + 6, _bottom - 6);
    var low = 0.0, high = way.length;
    for (var i = 0; i < 22; i++) {
      final middle = (low + high) / 2;
      way.getTangentForOffset(middle)!.position.dy < goal ? low = middle : high = middle;
    }
    final spot = way.getTangentForOffset(low)!;
    var dark = bands.last.sky.dark;
    for (final (i, b) in bands.indexed) {
      if (goal < _boxes[i].bottom - (b.stop || b.first ? 0 : _boxes[i].height * .18)) {
        dark = b.sky.dark;
        break;
      }
    }
    // The drawn car points up.
    return (at: spot.position, turn: math.atan2(spot.vector.dx, -spot.vector.dy), dark: dark);
  }
}

/// The ground in the colour of the sky at that hour, and the road on it. The colour changes only between two stops.
class GroundPainter extends CustomPainter {
  GroundPainter(this.map, this.page);
  final RoadMap map;
  final GlobalKey page;

  @override
  void paint(Canvas canvas, Size size) {
    final root = page.currentContext?.findRenderObject();
    if (root == null) return;
    map.measure(root);
    if (!map.ready) return;
    final paint = Paint();
    for (final (i, b) in map.bands.indexed) {
      final box = map._boxes[i], own = Color(b.sky.color);
      if (b.stop || b.first) {
        canvas.drawRect(box.inflate(.5), paint..color = own);
        continue;
      }
      final before = Color(map.bands[i - 1].sky.color), after = Color(map.bands[i + 1].sky.color);
      canvas.drawRect(
        box.inflate(.5),
        Paint()..shader = ui.Gradient.linear(box.topCenter, box.bottomCenter, [before, own, own, after, after], const [0, .13, .64, .94, 1]),
      );
    }
    Paint line(Color color, double width) => Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..strokeCap = StrokeCap.round;
    canvas.drawPath(map.path, line(const Color(0xFF141D1A), 54));
    canvas.drawPath(map.path, line(const Color(0xFFFFFFFF), 48));
    canvas.drawPath(map.path, line(const Color(0xFF2B3833), 43));
    final dashes = Path(), way = map._way!;
    for (var at = 6.0; at < way.length; at += 31) {
      dashes.addPath(way.extractPath(at, math.min(at + 16, way.length)), Offset.zero);
    }
    canvas.drawPath(dashes, line(Garage.yellow, 3)..strokeCap = StrokeCap.butt);
  }

  // The bands may have moved although nothing here changed.
  @override
  bool shouldRepaint(GroundPainter old) => true;
}

/// The car on the road, wherever the page is scrolled to.
class RoadCar extends StatelessWidget {
  const RoadCar(this.map, this.scroll, {super.key});
  final RoadMap map;
  final ScrollController scroll;
  static const _size = Size(46, 46 / CarView.aspectRatio);

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: Flow(delegate: _CarFlow(map, scroll), clipBehavior: Clip.none, children: [
          SizedBox(width: 130, height: 180, child: CustomPaint(painter: _Beams())),
          SizedBox.fromSize(size: _size, child: const CarView()),
        ]),
      );
}

class _CarFlow extends FlowDelegate {
  _CarFlow(this.map, this.scroll) : super(repaint: scroll);
  final RoadMap map;
  final ScrollController scroll;

  @override
  BoxConstraints getConstraintsForChild(int i, BoxConstraints constraints) => const BoxConstraints();

  @override
  void paintChildren(FlowPaintingContext context) {
    if (!scroll.hasClients) return;
    final p = scroll.position, part = p.maxScrollExtent > 0 ? (p.pixels / p.maxScrollExtent).clamp(0.0, 1.0) : 0.0;
    final car = map.car(p.pixels + p.viewportDimension * (.5 - .08 * part));
    if (car == null) return;
    for (final i in [if (car.dark) 0, 1]) {
      final size = context.getChildSize(i)!;
      context.paintChild(
        i,
        transform: Matrix4.translationValues(car.at.dx, car.at.dy, 0)
          ..rotateZ(car.turn)
          // The light begins at the headlights.
          ..translateByDouble(-size.width / 2, i == 0 ? -size.height - RoadCar._size.height * .4 : -size.height / 2, 0, 1),
      );
    }
  }

  @override
  bool shouldRepaint(_CarFlow old) => old.map != map;
}

class _Beams extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final from = Offset(size.width / 2, size.height);
    canvas.drawPath(
      Path()
        ..moveTo(from.dx - 17, size.height)
        ..lineTo(from.dx + 17, size.height)
        ..lineTo(size.width, 0)
        ..lineTo(0, 0)
        ..close(),
      Paint()
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 5)
        ..shader = ui.Gradient.radial(from, size.height, const [Color(0xC8FFF3C8), Color(0x50FFF1C4), Color(0x00FFF1C4)], const [0, .4, .95]),
    );
  }

  @override
  bool shouldRepaint(_Beams old) => false;
}
