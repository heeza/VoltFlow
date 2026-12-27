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
import '../city/city_screen.dart';
import '../location/location_screen.dart';

/// Where the drive went: '출근', '집에서 회사까지', '집에서 나갔다 돌아옴', '집에서 출발', '집에 도착'
String driveTitle(Drive drive, List<Place> places) {
  final from = placeAt(places, drive.start), to = placeAt(places, drive.end);
  if (from?.type == 'HOME' && to?.type == 'WORK') return '출근';
  if (from?.type == 'WORK' && to?.type == 'HOME') return '퇴근';
  return switch ((from, to)) {
    (final a?, final b?) => identical(a, b) ? '${a.name}에서 나갔다 돌아옴' : '${a.name}에서 ${b.name}까지',
    (final a?, null) => '${a.name}에서 출발',
    (null, final b?) => '${b.name}에 도착',
    _ => _returned(drive) ? '나갔다 돌아옴' : '${dayPart(kst(drive.startedAt).hour)} 주행',
  };
}

/// It ended where it began, give or take a parking bay.
bool _returned(Drive drive) => drive.start != null && drive.end != null && drive.start!.metersTo(drive.end!) < 200;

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
            ..._drives(context, data.items, places, now)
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
                          const Text('아직 주행 기록이 없습니다', style: Type.section),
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

  List<Widget> _drives(BuildContext context, List<Drive> items, List<Place> places, DateTime now) {
    final g = context.garage;
    final shown = items.where((d) => d.id == _shown).firstOrNull ?? items.first;
    final top = MediaQuery.paddingOf(context).top;
    final sub = Type.small.copyWith(color: g.sub);
    // '1시간 17분': the digits are large, their units small.
    Widget number(String name, String value) => Flexible(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, style: sub),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text.rich(TextSpan(children: [
                for (final part in RegExp(r'[\d.]+|[^\d.]+').allMatches(value))
                  TextSpan(text: part[0], style: RegExp(r'\d').hasMatch(part[0]!) ? Type.figure : Type.strong),
              ])),
            ),
          ]),
        );
    final used = shown.percentUsed;
    final about = [
      if (shown.kmPerKwh case final km?) '전기 1 kWh로 약 ${oneDecimal(km)} km를 달렸습니다.',
      if (shown.outsideTempC case final t?) '바깥 온도는 ${t.round()}°였습니다.',
    ].join('\n');
    return [
      Container(
        color: g.floor,
        height: 410 + top,
        child: Stack(children: [
          Positioned.fill(top: top + 92, child: _Route(shown, places)),
          Positioned(
            left: 24, right: 24, top: top + 22,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              FittedBox(fit: BoxFit.scaleDown, child: Text(driveTitle(shown, places), style: Type.title)),
              const SizedBox(height: 2),
              Text('${dayAndClock(shown.startedAt, now)} 출발', style: Type.body.copyWith(color: g.sub)),
            ]),
          ),
        ]),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(24, 20, 24, 24),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            if (shown.distanceKm case final km?) number('달린 거리', distance(km)),
            if (shown.durationMin case final minutes?) number('걸린 시간', duration(minutes)),
            if (used != null && used >= 0) number('쓴 배터리', used == 0 ? '1% 미만' : '$used%'),
          ]),
          if (about.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Prose(about, style: sub)),
          if (canDriveAgain(ref.watch(driveTrackProvider(shown.id)).value))
            Padding(
              padding: const EdgeInsets.only(top: 20),
              child: BigButton('이 길에 불 켜기', onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(builder: (_) => CityScreen(shown, driveTitle(shown, places))),
                  )),
            ),
        ]),
      ),
      const Padding(padding: EdgeInsets.fromLTRB(24, 8, 24, 2), child: Text('주행 기록', style: Type.section)),
      Padding(padding: const EdgeInsets.symmetric(horizontal: 24), child: Prose('누르면 달린 길이 위에 나타납니다.', style: sub)),
      for (final (i, drive) in items.indexed) ...[
        if (i == 0 || day(drive.startedAt, now) != day(items[i - 1].startedAt, now))
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 18, 24, 6),
            child: Text(day(drive.startedAt, now), style: Type.body.copyWith(color: g.sub)),
          ),
        Semantics(
          selected: drive.id == shown.id,
          child: Container(
            color: drive.id == shown.id ? g.track : null,
            padding: const EdgeInsets.symmetric(horizontal: 24),
            child: InfoRow(
              title: driveTitle(drive, places),
              detail: switch (drive.durationMin) {
                final minutes? => '${clock(drive.startedAt)}부터 ${duration(minutes)}',
                null => clock(drive.startedAt),
              },
              value: drive.distanceKm == null ? null : distance(drive.distanceKm!),
              valueDetail: (drive.percentUsed ?? 0) > 0 ? '배터리 ${drive.percentUsed}%' : null,
              onTap: () {
                setState(() => _shown = drive.id);
                _scroll.animateTo(0, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
              },
            ),
          ),
        ),
      ],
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
        child: CustomPaint(size: Size.infinite, painter: RoadPainter(points, names[0], names[1], context.garage)),
      ),
    );
  }
}

class RoadPainter extends CustomPainter {
  RoadPainter(this.points, this.from, this.to, this.g, {this.margin = const EdgeInsets.fromLTRB(48, 40, 48, 48)});
  final List<GeoPoint> points;

  /// Names of the places at both ends, where the owner has saved them.
  final String? from;
  final String? to;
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
    void dot(Offset at, Color color) {
      canvas.drawCircle(at, 15, Paint()..color = white);
      canvas.drawCircle(at, 11, Paint()..color = color);
    }

    // Both ends on one spot get one mark, and the farthest point then tells where the drive went.
    if ((spots.first - spots.last).distance < 40) {
      final far = spots.reduce((a, b) => (b - spots.first).distance > (a - spots.first).distance ? b : a);
      dot(far, Garage.yellow);
      dot(spots.last, Garage.green);
      _name(canvas, size, '가장 먼 곳', far, below: far.dy >= spots.last.dy);
      _name(canvas, size, from != null && from == to ? '$from (출발·도착)' : '출발·도착', spots.last, below: spots.last.dy > far.dy);
      return;
    }
    dot(spots.first, Garage.green);
    dot(spots.last, Garage.yellow);
    _name(canvas, size, from == null ? '출발' : '출발: $from', spots.first, below: spots.first.dy >= spots.last.dy);
    _name(canvas, size, to == null ? '도착' : '도착: $to', spots.last, below: spots.last.dy > spots.first.dy);
  }

  /// On a plate of its own, so the road never runs through the letters.
  void _name(Canvas canvas, Size size, String text, Offset at, {required bool below}) {
    final painter = TextPainter(
      text: TextSpan(text: text, style: Type.body.copyWith(color: g.ink, fontFamily: 'Wanted Sans')),
      textDirection: TextDirection.ltr, maxLines: 1, ellipsis: '…',
    )..layout(maxWidth: size.width * .6);
    final width = painter.width + 20, height = painter.height + 8;
    final x = (at.dx - width / 2).clamp(12.0, size.width - width - 12);
    final plate = Rect.fromLTWH(x, below ? at.dy + 20 : at.dy - 20 - height, width, height);
    canvas.drawRRect(RRect.fromRectAndRadius(plate, const Radius.circular(8)), Paint()..color = g.panel);
    painter.paint(canvas, plate.topLeft + const Offset(10, 4));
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
