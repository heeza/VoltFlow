import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/format.dart';
import '../../core/providers.dart';
import '../../core/theme.dart';
import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../car/commands.dart';
import 'controls.dart';
import 'parts.dart';

/// Music, the car's software and its name.
class MoreTab extends ConsumerWidget {
  const MoreTab(this.controls, {super.key});
  final Controls controls;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage, busy = ref.watch(commandProvider) != null;
    final media = controls.media, playing = media?['playing'] == true;
    final title = media?['title'] as String?;
    final artist = media?['artist'] as String?;
    Widget round(VfIcon icon, String command, String label, {bool main = false}) => Tooltip(
          message: label,
          child: Semantics(
            button: true,
            label: label,
            excludeSemantics: true,
            child: Material(
              color: main ? Garage.yellow : g.track,
              shape: const CircleBorder(),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: busy ? null : () => control(context, command, label),
                child: SizedBox.square(
                  dimension: main ? 72 : 54,
                  child: Center(child: VfIconView(icon, size: main ? 32 : 24, color: main ? Garage.onYellow : g.ink)),
                ),
              ),
            ),
          ),
        );
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Panel(children: [
        Text(title ?? (playing ? '♪' : (media == null ? tr.unknown : tr.ctlNothingPlays)), style: Type.section, maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center),
        if (artist != null) Text(artist, style: Type.body.copyWith(color: g.sub), maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center),
        const SizedBox(height: 18),
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          round(VfIcon.quieter, 'volume_down', tr.ctlQuieter),
          round(VfIcon.rewind, 'media_previous', tr.ctlPrevious),
          round(playing ? VfIcon.pause : VfIcon.play, 'media_toggle', tr.ctlPlay, main: true),
          round(VfIcon.skip, 'media_next', tr.ctlNext),
          round(VfIcon.louder, 'volume_up', tr.ctlLouder),
        ]),
        const SizedBox(height: 20),
        Text(tr.ctlFavourites, style: Type.strong),
        const SizedBox(height: 8),
        Segments<String>({'media_previous_favorite': tr.ctlBefore, 'media_next_favorite': tr.ctlAfter},
            selected: null, onPick: (command) => control(context, command, tr.ctlFavourites)),
        const SizedBox(height: 12),
        Prose(tr.ctlMediaWhat, style: Type.small.copyWith(color: g.sub)),
      ]),
      _software(context, ref, busy),
      Panel(children: [
        InfoRow(
          divider: false,
          title: tr.ctlName,
          detail: controls.name ?? ref.watch(vehicleProvider)?.name,
          trailing: const VfIconView(VfIcon.next, size: 20),
          onTap: busy ? null : () async {
            final name = await showGarageSheet<String>(context, (_) => _NameSheet(controls.name ?? ''));
            if (name != null && context.mounted) await control(context, 'vehicle_name', tr.ctlName, {'vehicle_name': name});
          },
        ),
      ]),
    ]);
  }

  Widget _software(BuildContext context, WidgetRef ref, bool busy) {
    final update = controls.software;
    final status = update?['status'] as String? ?? '', version = update?['version'] as String? ?? '';
    final text = switch (status) {
      'available' => tr.ctlUpdateReady(version: version),
      'scheduled' => tr.ctlUpdatePlanned(version: version),
      'installing' => tr.ctlUpdateRunning(version: version),
      _ when status.startsWith('downloading') => tr.ctlUpdateLoading(version: version),
      _ => tr.ctlNoUpdate,
    };
    return Panel(title: tr.ctlSoftware, detail: controls.name == null && update == null ? null : text.trim(), children: [
      if (status == 'available') ...[
        BigButton(tr.ctlInstall, onPressed: busy ? null : () async {
          final span = duration((update?['minutes'] as num? ?? 30).toDouble());
          final sure = await confirm(context, title: tr.ctlInstallAsk, body: tr.ctlInstallBody(span: span), action: tr.ctlInstall);
          if (sure && context.mounted) await control(context, 'software_install', tr.ctlInstall, {'offset_sec': 0});
        }),
        const SizedBox(height: 10),
        BigButton.quiet(context, tr.ctlInstallNight,
            onPressed: busy ? null : () => control(context, 'software_install', tr.ctlInstallNight, {'offset_sec': secondsToTwo(ref.read(clockProvider)())})),
      ],
      if (status == 'scheduled')
        BigButton.quiet(context, tr.ctlInstallCancel, onPressed: busy ? null : () => control(context, 'software_cancel', tr.ctlInstallCancel)),
    ]);
  }
}

/// Seconds until the next two o'clock at night in Korea.
int secondsToTwo(DateTime now) {
  final korea = kst(now), today = DateTime.utc(korea.year, korea.month, korea.day, 2);
  return (korea.isBefore(today) ? today : today.add(const Duration(days: 1))).difference(korea).inSeconds;
}

class _NameSheet extends StatefulWidget {
  const _NameSheet(this.name);
  final String name;
  @override
  State<_NameSheet> createState() => _NameSheetState();
}

class _NameSheetState extends State<_NameSheet> {
  late final _name = TextEditingController(text: widget.name);

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final name = _name.text.trim();
    return SheetBody(title: tr.ctlName, children: [
      TextField(controller: _name, autofocus: true, maxLength: 32, style: Type.strong, onChanged: (_) => setState(() {})),
      const SizedBox(height: 12),
      BigButton(tr.ctlApply, onPressed: name.isEmpty || name == widget.name ? null : () => Navigator.pop(context, name)),
      const SizedBox(height: 10),
      BigButton.quiet(context, tr.cancel, onPressed: () => Navigator.pop(context)),
    ]);
  }
}
