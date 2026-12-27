import 'dart:convert';

import 'package:material_ui/material_ui.dart' show Color, EdgeInsets;
import 'package:flutter_test/flutter_test.dart';
import 'package:voltflow/features/city/city_screen.dart';

void main() {
  final track = [for (var i = 0; i < 8; i++) [37.5 + i / 1000, 127.0, '2026-12-26T09:0$i:00Z']];

  test('only a drive with enough timed spots can be driven again', () {
    expect(canDriveAgain(track), isTrue);
    expect(canDriveAgain(null), isFalse);
    expect(canDriveAgain(track.take(3).toList()), isFalse);
    expect(canDriveAgain([for (final p in track) [p[0], p[1]]]), isFalse);
    expect(canDriveAgain([for (final p in track) [p[0], p[1], '']]), isFalse);
  });

  test('the page gets the paint as a web colour and survives quotes in a title', () {
    final drive = cityDrive(
      title: '"집"에서 </script> 회사까지', track: track, past: [track],
      paint: const Color(0xFF0C0D0F), padding: const EdgeInsets.only(top: 40, bottom: 24),
    );
    expect(drive['paint'], '#0c0d0f');
    expect((jsonDecode(jsonEncode(drive)) as Map)['title'], '"집"에서 </script> 회사까지');
    expect(drive['inset'], {'safe-top': 40.0, 'safe-bottom': 24.0, 'left': 64});
  });
}
