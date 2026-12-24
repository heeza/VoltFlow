import 'dart:math' as math;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api_client.dart';
import '../../core/format.dart';
import '../../core/messages.dart';
import '../../core/models.dart' hide Page;
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../widgets/common.dart';
import '../location/location_screen.dart';
import '../pro/pro_screen.dart';

/// '오늘 아침 출근', '어제 저녁, 하남까지', '12월 14일 낮 주행'
String driveTitle(Drive drive, List<Place> places, DateTime now) {
  final from = placeAt(places, drive.start), to = placeAt(places, drive.end);
  final when = '${day(drive.startedAt, now)} ${dayPart(kst(drive.startedAt).hour)}';
  if (from?.type == 'HOME' && to?.type == 'WORK') return '$when 출근';
  if (from?.type == 'WORK' && to?.type == 'HOME') return '$when 퇴근';
  return to == null ? '$when 주행' : '$when, ${to.name}까지';
}

class DrivesScreen extends ConsumerStatefulWidget {
  const DrivesScreen({super.key});
  @override
  ConsumerState<DrivesScreen> createState() => _DrivesScreenState();
}

class _DrivesScreenState extends ConsumerState<DrivesScreen> {
  final _scroll = ScrollController();
  String? _shown;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() async {
      if (_scroll.position.extentAfter > 400) return;
      try {
        await ref.read(drivesProvider.notifier).loadMore();
      } on ApiError catch (error) {
        if (mounted) showMessage(context, messageFor(error));
      }
    });
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final page = ref.watch(drivesProvider);
    final places = ref.watch(placesProvider).value ?? const <Place>[];
    final now = ref.watch(clockProvider)();
    return RefreshIndicator(
      color: Garage.green,
      onRefresh: () async {
        ref.invalidate(batteryHealthProvider);
        try {
          ref.invalidate(drivesProvider);
          await ref.read(drivesProvider.future);
        } on Exception {
          // The screen shows the failure itself.
        }
      },
      child: ListView(
        controller: _scroll,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.only(bottom: 32),
        children: [
          if (page.value case final data? when data.items.isNotEmpty)
            ..._drives(context, data.items, data.limitedToDays, places, now)
          else
            SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 22, 24, 0),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  const Text('주행', style: Type.title),
                  Loaded(page, onRetry: () => ref.invalidate(drivesProvider), builder: (data) => Padding(
                        padding: const EdgeInsets.only(top: 20),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(data.limitedToDays == null ? '아직 주행 기록이 없습니다' : '최근 ${data.limitedToDays}일 동안 주행하지 않았습니다', style: Type.section),
                          const SizedBox(height: 6),
                          Prose('차를 타고 다녀오면 경로와 전비가 여기에 나타납니다.', style: Type.body.copyWith(color: context.garage.sub)),
                        ]),
                      )),
                  const SizedBox(height: 28),
                ]),
              ),
            ),
          const _BatteryBlock(),
        ],
      ),
    );
  }

  List<Widget> _drives(BuildContext context, List<Drive> items, int? limitedToDays, List<Place> places, DateTime now) {
    final g = context.garage;
    final shown = items.where((d) => d.id == _shown).firstOrNull ?? items.first;
    final top = MediaQuery.paddingOf(context).top;
    Widget number(String name, String? value, String unit) => Flexible(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, style: Type.small.copyWith(color: g.sub)),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text.rich(TextSpan(children: [
                TextSpan(text: value ?? '--', style: Type.figure),
                TextSpan(text: ' $unit', style: Type.strong),
              ])),
            ),
          ]),
        );
    return [
      Container(
        color: g.floor,
        height: 380 + top,
        child: Stack(children: [
          Positioned.fill(top: top + 72, child: _Route(shown, places)),
          Positioned(left: 24, right: 24, top: top + 22, child: Text(driveTitle(shown, places, now), style: Type.title)),
        ]),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(24, 20, 24, 20),
        child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          number('거리', shown.distanceKm == null ? null : oneDecimal(shown.distanceKm!), 'km'),
          number('시간', shown.durationMin?.round().toString(), '분'),
          number('1 kWh로 달린 거리', shown.kmPerKwh == null ? null : oneDecimal(shown.kmPerKwh!), 'km'),
        ]),
      ),
      for (final drive in items)
        if (drive.id != shown.id)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24),
            child: InfoRow(
              title: driveTitle(drive, places, now),
              detail: drive.outsideTempC == null ? clock(drive.startedAt) : '${clock(drive.startedAt)}, 바깥 ${drive.outsideTempC!.round()}°',
              value: drive.distanceKm == null ? null : '${oneDecimal(drive.distanceKm!)} km',
              valueDetail: drive.kmPerKwh == null ? null : '1 kWh로 ${oneDecimal(drive.kmPerKwh!)} km',
              onTap: () {
                setState(() => _shown = drive.id);
                _scroll.animateTo(0, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
              },
            ),
          ),
      if (limitedToDays != null)
        Padding(
          padding: const EdgeInsets.fromLTRB(24, 12, 24, 0),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Prose(planMessage('driveHistoryDays'), style: Type.body.copyWith(color: g.sub)),
            const ProLink(),
          ]),
        ),
      const SizedBox(height: 24),
    ];
  }
}

/// The route drawn as a road: asphalt, white edges, yellow centre line.
class _Route extends ConsumerWidget {
  const _Route(this.drive, this.places);
  final Drive drive;
  final List<Place> places;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final path = ref.watch(drivePathProvider(drive.id));
    final points = path.value;
    final note = Type.body.copyWith(color: context.garage.sub);
    if (points == null) {
      return path.hasError
          ? Center(child: Text(messageFor(path.error!), style: note, textAlign: TextAlign.center))
          : const Center(child: CircularProgressIndicator(color: Garage.green, semanticsLabel: '경로를 불러오는 중'));
    }
    if (points.length < 2) {
      final off = !(ref.watch(locationConsentProvider).value?.agreed ?? true);
      return Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text('이 주행에는 경로 기록이 없습니다', style: note),
            if (off) const SizedBox(height: 14),
            if (off) const LocationOffNote('차 위치를 기록하면 다음 주행부터 달린 길이 여기에 그려집니다.'),
          ]),
        ),
      );
    }
    final names = [placeAt(places, drive.start)?.name, placeAt(places, drive.end)?.name];
    return Semantics(
      label: '주행 경로${names[0] == null ? '' : ', ${names[0]}에서'}${names[1] == null ? '' : ' ${names[1]}까지'}',
      child: RepaintBoundary(
        child: CustomPaint(size: Size.infinite, painter: RoadPainter(points, names[0] ?? '출발', names[1] ?? '도착', context.garage)),
      ),
    );
  }
}

class RoadPainter extends CustomPainter {
  RoadPainter(this.points, this.from, this.to, this.g, {this.margin = const EdgeInsets.fromLTRB(48, 40, 48, 48)});
  final List<GeoPoint> points;
  final String from;
  final String to;
  final Garage g;
  final EdgeInsets margin;

  /// Straight distances on the ground keep their proportions; north stays up.
  static List<Offset> fit(List<GeoPoint> points, Rect area) {
    final lats = points.map((p) => p.lat), lngs = points.map((p) => p.lng);
    final south = lats.reduce(math.min), north = lats.reduce(math.max);
    final west = lngs.reduce(math.min), east = lngs.reduce(math.max);
    final squeeze = math.cos((south + north) / 2 * math.pi / 180);
    final width = (east - west) * squeeze, height = north - south;
    final scale = math.min(area.width / math.max(width, 1e-6), area.height / math.max(height, 1e-6));
    final origin = area.center - Offset(width * scale / 2, height * scale / 2);
    return [for (final p in points) origin + Offset((p.lng - west) * squeeze * scale, (north - p.lat) * scale)];
  }

  /// Drops points closer than the road is wide, then rounds the corners, so GPS jitter does not fray the edges.
  static Path smooth(List<Offset> raw) {
    final kept = [raw.first];
    for (final p in raw.skip(1)) {
      if ((p - kept.last).distance >= 14) kept.add(p);
    }
    if (kept.last != raw.last) {
      if (kept.length > 1 && (raw.last - kept.last).distance < 14) kept.removeLast();
      kept.add(raw.last);
    }
    final path = Path()..moveTo(kept.first.dx, kept.first.dy);
    for (var i = 1; i < kept.length - 1; i++) {
      final middle = Offset.lerp(kept[i], kept[i + 1], .5)!;
      path.quadraticBezierTo(kept[i].dx, kept[i].dy, middle.dx, middle.dy);
    }
    return path..lineTo(kept.last.dx, kept.last.dy);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final spots = fit(points, margin.deflateRect(Offset.zero & size));
    final road = smooth(spots);
    Paint line(Color color, double width) => Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    const asphalt = Color(0xFF26322D), white = Color(0xFFFFFFFF);
    canvas.drawPath(road, line(g.isDark ? const Color(0xFF3A4943) : asphalt, 26));
    canvas.drawPath(road, line(white, 20));
    canvas.drawPath(road, line(g.isDark ? const Color(0xFF33413C) : asphalt, 17));
    for (final metric in road.computeMetrics()) {
      for (var at = 0.0; at < metric.length; at += 21) {
        canvas.drawPath(metric.extractPath(at, at + 11), line(Garage.yellow, 2.4)..strokeCap = StrokeCap.butt);
      }
    }
    final start = Rect.fromCenter(center: spots.first, width: 30, height: 30);
    canvas.drawRRect(RRect.fromRectAndRadius(start, const Radius.circular(6)), Paint()..color = white);
    canvas.drawRRect(RRect.fromRectAndRadius(start.deflate(4), const Radius.circular(3)), Paint()..color = Garage.green);
    canvas.drawCircle(spots.last, 15, Paint()..color = white);
    canvas.drawCircle(spots.last, 11, Paint()..color = Garage.yellow);
    _name(canvas, size, from, spots.first, below: spots.first.dy >= spots.last.dy);
    _name(canvas, size, to, spots.last, below: spots.last.dy > spots.first.dy);
  }

  void _name(Canvas canvas, Size size, String text, Offset at, {required bool below}) {
    final painter = TextPainter(
      text: TextSpan(text: text, style: Type.strong.copyWith(color: g.ink, fontFamily: 'Wanted Sans')),
      textDirection: TextDirection.ltr, maxLines: 1, ellipsis: '…',
    )..layout(maxWidth: size.width * .45);
    final x = (at.dx - painter.width / 2).clamp(16.0, size.width - painter.width - 16);
    painter.paint(canvas, Offset(x, below ? at.dy + 20 : at.dy - 20 - painter.height));
    painter.dispose();
  }

  @override
  bool shouldRepaint(RoadPainter old) => old.points != points || old.from != from || old.to != to || old.g != g;
}

class _BatteryBlock extends ConsumerWidget {
  const _BatteryBlock();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage;
    final health = ref.watch(batteryHealthProvider);
    final sub = Type.small.copyWith(color: g.sub);
    final data = health.value;
    final soh = data?.sohPercent;
    return Container(
      color: g.panel,
      padding: const EdgeInsets.fromLTRB(24, 20, 24, 20),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('배터리 용량', style: sub),
        const SizedBox(height: 2),
        if (health.hasError && data == null)
          Problem(health.error!, onRetry: () => ref.invalidate(batteryHealthProvider))
        else if (data == null)
          Text('불러오는 중', style: Type.section)
        else if (soh == null) ...[
          const Text('아직 측정 중입니다', style: Type.section),
          const SizedBox(height: 4),
          Prose('충전을 몇 번 하고 나면 새 차 때와 비교해 드립니다.', style: sub),
        ] else ...[
          Row(children: [
            Expanded(child: Text('새 차 때의\n${oneDecimal(soh)}%', style: Type.section.copyWith(fontSize: 21))),
            if (data.trend.length > 1)
              Expanded(
                child: Column(children: [
                  CustomPaint(size: const Size(double.infinity, 48), painter: _TrendPainter(data.trend.map((p) => p.soh).toList(), g)),
                  const SizedBox(height: 6),
                  Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                    Text('${thousands(data.trend.first.km)} km', style: sub.copyWith(fontSize: 12)),
                    Text('${thousands(data.trend.last.km)} km', style: sub.copyWith(fontSize: 12)),
                  ]),
                ]),
              ),
          ]),
          if (data.percentile case final p?)
            Padding(padding: const EdgeInsets.only(top: 6), child: Text('비슷한 차 100대 중 ${p.round()}대보다 좋은 상태입니다', style: sub)),
        ],
      ]),
    );
  }
}

/// Capacity over distance. The dashed line is a new car.
class _TrendPainter extends CustomPainter {
  _TrendPainter(this.values, this.g);
  final List<double> values;
  final Garage g;

  @override
  void paint(Canvas canvas, Size size) {
    final low = math.min(90.0, values.reduce(math.min) - 1);
    double y(double v) => 5 + (100 - v.clamp(low, 100)) / (100 - low) * (size.height - 12);
    final dash = Paint()
      ..color = g.line
      ..strokeWidth = 2;
    for (var x = 0.0; x < size.width; x += 9) {
      canvas.drawLine(Offset(x, y(100)), Offset(x + 4, y(100)), dash);
    }
    final path = Path();
    late Offset last;
    for (final (i, v) in values.indexed) {
      last = Offset(3 + i / (values.length - 1) * (size.width - 12), y(v));
      i == 0 ? path.moveTo(last.dx, last.dy) : path.lineTo(last.dx, last.dy);
    }
    canvas.drawPath(
        path,
        Paint()
          ..color = Garage.green
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4
          ..strokeJoin = StrokeJoin.round
          ..strokeCap = StrokeCap.round);
    canvas.drawCircle(last, 7, Paint()..color = Garage.green);
    canvas.drawCircle(last, 3.5, Paint()..color = g.panel);
  }

  @override
  bool shouldRepaint(_TrendPainter old) => old.values != values || old.g != g;
}
