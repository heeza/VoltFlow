import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../l10n/l10n.dart';
import '../../widgets/common.dart';
import '../../widgets/icons.dart';
import '../car/commands.dart';

/// Sends [command] and names it as [what] when it worked.
Future<bool> control(BuildContext context, String command, String what, [Json params = const {}]) =>
    runCommand(context, command, action: tr.ctlApply, done: tr.ctlDone(what: what), params: params);

/// A group of controls on its own panel.
class Panel extends StatelessWidget {
  const Panel({super.key, this.title, this.detail, this.trailing, required this.children});
  final String? title;
  final String? detail;
  final Widget? trailing;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
      decoration: BoxDecoration(color: g.panel, borderRadius: BorderRadius.circular(18)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (title != null)
          Row(children: [
            Expanded(child: Text(keepWords(title!), semanticsLabel: title, style: Type.strong.copyWith(fontSize: 17))),
            if (trailing != null) ...[const SizedBox(width: 12), trailing!],
          ]),
        if (detail != null) Padding(padding: const EdgeInsets.only(top: 3), child: Prose(detail!, style: Type.small.copyWith(color: g.sub))),
        if (title != null && children.isNotEmpty) const SizedBox(height: 14),
        ...children,
      ]),
    );
  }
}

/// One choice out of a few. Nothing is chosen while the car's own setting is not known.
class Segments<T> extends ConsumerWidget {
  const Segments(this.options, {super.key, required this.selected, required this.onPick});
  final Map<T, String> options;
  final T? selected;
  final ValueChanged<T> onPick;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage, free = ref.watch(commandProvider) == null;
    return Opacity(
      opacity: free ? 1 : .5,
      child: Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(color: g.track, borderRadius: BorderRadius.circular(13)),
        child: IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final MapEntry(:key, :value) in options.entries)
              Expanded(
                child: Semantics(
                  button: true,
                  selected: key == selected,
                  child: Material(
                    color: key == selected ? Garage.green : Colors.transparent,
                    borderRadius: BorderRadius.circular(10),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(10),
                      onTap: free ? () => onPick(key) : null,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(minHeight: 44),
                        child: Center(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 6),
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text(value, maxLines: 1, style: Type.body.copyWith(fontWeight: FontWeight.w800, color: key == selected ? Colors.white : g.ink)),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ]),
        ),
      ),
    );
  }
}

/// A switch, or two buttons while it is not known whether the thing is on.
class OnOff extends ConsumerWidget {
  const OnOff({super.key, required this.title, this.detail, required this.value, required this.onChanged, this.divider = false});
  final String title;
  final String? detail;
  final bool? value;
  final ValueChanged<bool> onChanged;
  final bool divider;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final free = ref.watch(commandProvider) == null;
    if (value != null) {
      return InfoRow(
        title: title,
        detail: detail,
        divider: divider,
        trailing: Semantics(label: title, child: Switch(value: value!, onChanged: free ? onChanged : null)),
      );
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      InfoRow(title: title, detail: detail, divider: divider),
      Segments<bool>({false: tr.turnOff, true: tr.turnOn}, selected: null, onPick: onChanged),
      const SizedBox(height: 8),
    ]);
  }
}

/// A large button with its state, two to a row.
class Tile extends ConsumerWidget {
  const Tile(this.icon, this.label, {super.key, this.state, this.lit = false, this.commands = const {}, required this.onTap});
  final VfIcon icon;
  final String label;
  final String? state;

  /// Something is open or on.
  final bool lit;
  final Set<String> commands;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage, running = ref.watch(commandProvider);
    final busy = running != null && commands.contains(running.name);
    final note = busy ? running.text : state;
    final front = lit ? Garage.onYellow : g.ink;
    return Semantics(
      button: true,
      enabled: onTap != null && running == null,
      child: Opacity(
        opacity: onTap == null || (running != null && !busy) ? .5 : 1,
        child: Material(
          color: lit ? Garage.yellow : g.panel,
          borderRadius: BorderRadius.circular(18),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: running == null ? onTap : null,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 104),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 15, 14, 13),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                  VfIconView(icon, size: 26, color: front),
                  const SizedBox(height: 12),
                  Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(keepWords(label), semanticsLabel: label, style: Type.strong.copyWith(fontSize: 15, color: front)),
                    if (note != null) Text(keepWords(note), semanticsLabel: note, style: Type.small.copyWith(color: lit ? Garage.onYellow : g.sub)),
                  ]),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Two columns of equal height per row.
class Tiles extends StatelessWidget {
  const Tiles(this.tiles, {super.key});
  final List<Widget> tiles;

  @override
  Widget build(BuildContext context) => Column(children: [
        for (var i = 0; i < tiles.length; i += 2)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: IntrinsicHeight(
              child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 10, children: [
                Expanded(child: tiles[i]),
                Expanded(child: i + 1 < tiles.length ? tiles[i + 1] : const SizedBox()),
              ]),
            ),
          ),
      ]);
}

/// A number between two round buttons, for a thumb. While the car's own is not known the first press begins at [from].
class NumberStepper extends StatelessWidget {
  const NumberStepper({super.key, required this.label, required this.value, required this.from, required this.min, required this.max, required this.step, required this.text, required this.onChanged});
  final String label;
  final double? value;
  final double from, min, max, step;
  final String Function(double) text;
  final ValueChanged<double> onChanged;

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    Widget round(String sign, VoidCallback? onTap) => Material(
          color: g.track,
          shape: const CircleBorder(),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: SizedBox.square(
              dimension: 44,
              child: CustomPaint(painter: _SignPainter(plus: sign == '+', color: onTap == null ? g.sub.withValues(alpha: .4) : g.ink)),
            ),
          ),
        );
    final value = this.value, shown = value == null ? tr.unknown : text(value);
    final less = value == null ? from : (value > min ? value - step : null), more = value == null ? from : (value < max ? value + step : null);
    final onLess = less == null ? null : () => onChanged(less), onMore = more == null ? null : () => onChanged(more);
    return Semantics(
      label: label,
      value: shown,
      increasedValue: more == null ? null : text(more),
      decreasedValue: less == null ? null : text(less),
      onIncrease: onMore,
      onDecrease: onLess,
      excludeSemantics: true,
      child: Column(children: [
        FittedBox(fit: BoxFit.scaleDown, child: Text(label, style: Type.small.copyWith(color: g.sub))),
        const SizedBox(height: 6),
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          round('-', onLess),
          Expanded(child: FittedBox(fit: BoxFit.scaleDown, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 6), child: Text(shown, style: value == null ? Type.strong.copyWith(color: g.sub) : Type.figure)))),
          round('+', onMore),
        ]),
      ]),
    );
  }
}

class _SignPainter extends CustomPainter {
  const _SignPainter({required this.plus, required this.color});
  final bool plus;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final pen = Paint()
      ..color = color
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round;
    final c = size.center(Offset.zero);
    canvas.drawLine(c - const Offset(7, 0), c + const Offset(7, 0), pen);
    if (plus) canvas.drawLine(c - const Offset(0, 7), c + const Offset(0, 7), pen);
  }

  @override
  bool shouldRepaint(_SignPainter old) => old.plus != plus || old.color != color;
}

/// A slider whose value goes to the car only with its button. While the car's own is not known it says so and the thumb waits at [from].
class Dial extends ConsumerWidget {
  const Dial({
    super.key, required this.title, required this.value, required this.from, required this.min, required this.max, this.step = 1,
    required this.text, required this.changed, required this.onChanged, this.onSend,
  });
  final String title;
  final int? value;
  final int from, min, max, step;
  final String Function(int) text;

  /// The value is not the car's own.
  final bool changed;
  final ValueChanged<int> onChanged;

  /// Null where another button sends the value.
  final VoidCallback? onSend;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final g = context.garage, free = ref.watch(commandProvider) == null, value = this.value;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Expanded(child: Text(title, style: Type.strong)),
        const SizedBox(width: 12),
        value == null ? Text(tr.unknown, style: Type.strong.copyWith(color: g.sub)) : Text(text(value), style: Type.figure.copyWith(fontSize: 24)),
      ]),
      Slider(
        value: (value ?? from).clamp(min, max).toDouble(),
        min: min.toDouble(),
        max: max.toDouble(),
        divisions: (max - min) ~/ step,
        activeColor: value == null ? g.track : Garage.green,
        thumbColor: value == null ? g.sub : Garage.green,
        inactiveColor: g.track,
        semanticFormatterCallback: (v) => value == null && v.round() == from.clamp(min, max) ? tr.unknown : text(v.round()),
        onChanged: free ? (v) => onChanged(v.round()) : null,
      ),
      if (changed && onSend != null) BigButton(tr.ctlChange, onPressed: free ? onSend : null),
    ]);
  }
}

/// Asks for a four-digit PIN. It goes to the car and is not kept.
Future<String?> askPin(BuildContext context, String title) => showGarageSheet<String>(context, (_) => _PinSheet(title));

class _PinSheet extends StatefulWidget {
  const _PinSheet(this.title);
  final String title;
  @override
  State<_PinSheet> createState() => _PinSheetState();
}

class _PinSheetState extends State<_PinSheet> {
  final _pin = TextEditingController();

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SheetBody(title: widget.title, children: [
        Prose(tr.ctlPinWhat, style: Type.body.copyWith(color: context.garage.sub)),
        const SizedBox(height: 16),
        TextField(
          controller: _pin,
          autofocus: true,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          maxLength: 4,
          textAlign: TextAlign.center,
          style: Type.figure.copyWith(letterSpacing: 14),
          decoration: InputDecoration(labelText: tr.ctlPin, counterText: ''),
          onChanged: (_) => setState(() {}),
        ),
        const SizedBox(height: 20),
        BigButton(tr.ctlApply, onPressed: _pin.text.length == 4 ? () => Navigator.pop(context, _pin.text) : null),
        const SizedBox(height: 10),
        BigButton.quiet(context, tr.cancel, onPressed: () => Navigator.pop(context)),
      ]);
}
