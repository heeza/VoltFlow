import 'dart:ui' show FramePhase;

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';

/// Prints how long frames take, two seconds at a time. For measuring on a real phone (`--dart-define=FRAME_LOG=true`).
class FrameLog {
  FrameLog(this.label) {
    SchedulerBinding.instance.addTimingsCallback(_take);
  }

  /// What is on screen now.
  final String Function() label;
  final _frames = <FrameTiming>[];

  void dispose() => SchedulerBinding.instance.removeTimingsCallback(_take);

  void _take(List<FrameTiming> timings) {
    _frames.addAll(timings);
    final span = _frames.last.timestampInMicroseconds(FramePhase.rasterFinish) - _frames.first.timestampInMicroseconds(FramePhase.rasterFinish);
    if (span < 2000000) return;
    String times(Duration Function(FrameTiming) of) {
      final ms = [for (final f in _frames) of(f).inMicroseconds / 1000]..sort();
      final mean = ms.reduce((a, b) => a + b) / ms.length;
      return '${mean.toStringAsFixed(1)}/${ms[(ms.length * .95).floor()].toStringAsFixed(1)}/${ms.last.toStringAsFixed(1)}';
    }

    debugPrint('FRAMES ${label()} fps=${((_frames.length - 1) * 1e6 / span).toStringAsFixed(1)} '
        'ui=${times((f) => f.buildDuration)} raster=${times((f) => f.rasterDuration)} (mean/p95/max ms)');
    _frames.clear();
  }
}
