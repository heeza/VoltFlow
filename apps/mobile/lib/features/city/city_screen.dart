import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../l10n/l10n.dart';
import '../../core/api_client.dart';
import '../../core/messages.dart';
import '../../core/models.dart';
import '../../core/providers.dart';
import '../../widgets/common.dart';
import '../garage3d/garage_scene.dart';

/// Earlier drives whose lights are already on. Each is one request, so not the whole history.
const _earlierDrives = 30;

/// Whether the drive has enough spots with a time to be driven again.
bool canDriveAgain(List<dynamic>? track) =>
    track != null && track.length > 5 && track.every((p) => p is List && p.length > 2 && DateTime.tryParse('${p[2]}') != null);

/// What the page in `assets/city` needs to know about a drive.
Map<String, Object?> cityDrive({
  required String title,
  required List<dynamic> track,
  required List<List<dynamic>> past,
  required Color paint,
  required EdgeInsets padding,
}) =>
    {
      'title': title,
      'points': track,
      'past': past,
      'paint': '#${(paint.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}',
      'inset': {'safe-top': padding.top, 'safe-bottom': padding.bottom, 'left': 64},
    };

/// The drive once more, through a dark 3D city whose windows light up where the car goes.
class CityScreen extends ConsumerStatefulWidget {
  const CityScreen(this.drive, this.title, {super.key});
  final Drive drive;
  final String title;

  @override
  ConsumerState<CityScreen> createState() => _CityScreenState();
}

class _CityScreenState extends ConsumerState<CityScreen> {
  static const _night = Color(0xFF04070A);
  final _page = WebViewController();
  final _film = BytesBuilder(copy: false);

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load() async {
    await _page.setJavaScriptMode(JavaScriptMode.unrestricted);
    await _page.setBackgroundColor(_night);
    await _page.addJavaScriptChannel('CityHost', onMessageReceived: (m) => unawaited(_hear(m.message)));
    // The page is part of the app and has no links; nothing else may open in it.
    await _page.setNavigationDelegate(NavigationDelegate(
      onNavigationRequest: (r) => r.url.startsWith('file:') ? NavigationDecision.navigate : NavigationDecision.prevent,
    ));
    await _page.loadFlutterAsset('assets/city/index.html');
  }

  Future<void> _hear(String text) async {
    final message = jsonDecode(text) as Json;
    if (message['ready'] == true) {
      // Before the drive is loaded: the page waits with words of its own.
      await _page.runJavaScript('city.speak(${jsonEncode(languageTag)})');
      return _open();
    }
    if (message['film'] case final String piece) {
      _film.add(base64Decode(piece));
      if (message['last'] == true) await _share(message['name'] as String);
    }
  }

  Future<void> _open() async {
    try {
      final track = await ref.read(driveTrackProvider(widget.drive.id).future);
      final earlier = [
        for (final d in ref.read(drivesProvider).value?.items ?? const <Drive>[])
          if (d.startedAt.isBefore(widget.drive.startedAt)) d,
      ].take(_earlierDrives);
      final past = await Future.wait([
        // Without one of them the city is only a little darker.
        for (final d in earlier) ref.read(driveTrackProvider(d.id).future).then((t) => canDriveAgain(t) ? t : const <dynamic>[], onError: (_) => const <dynamic>[]),
      ]);
      final paint = await CarPaint.saved();
      if (!mounted) return;
      final drive = cityDrive(
        title: widget.title, track: track, past: [for (final t in past) if (t.isNotEmpty) t],
        paint: paint.color, padding: MediaQuery.viewPaddingOf(context),
      );
      await _page.runJavaScript('city.open(${jsonEncode(drive)})');
    } on Exception catch (error) {
      if (!mounted) return;
      showMessage(context, messageFor(error));
      Navigator.of(context).pop();
    }
  }

  Future<void> _share(String name) async {
    final folder = await Directory.systemTemp.createTemp('city');
    final file = File('${folder.path}/$name');
    await file.writeAsBytes(_film.takeBytes());
    try {
      await SharePlus.instance.share(ShareParams(files: [XFile(file.path, mimeType: name.endsWith('mp4') ? 'video/mp4' : 'video/webm')]));
    } on Exception {
      if (mounted) showMessage(context, tr.filmFailed);
    }
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light,
        child: Scaffold(
          backgroundColor: _night,
          body: Stack(children: [
            Positioned.fill(child: WebViewWidget(controller: _page)),
            Positioned(
              top: MediaQuery.viewPaddingOf(context).top + 6,
              left: 8,
              child: const BackButton(color: Color(0xFFFFFFFF)),
            ),
          ]),
        ),
      );
}
