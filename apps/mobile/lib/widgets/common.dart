import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../l10n/l10n.dart';
import '../core/messages.dart';
import '../core/theme.dart';

void showMessage(BuildContext context, String text) => ScaffoldMessenger.of(context)
  ..hideCurrentSnackBar()
  ..showSnackBar(SnackBar(content: Text(text)));

final _hangulPair = RegExp(r'(?<=[가-힣])(?=[^\s])|(?<=[^\s])(?=[가-힣])');

/// Flutter breaks Korean lines between any two letters. Joining the letters of a word makes lines break only at spaces.
String keepWords(String text) => text.replaceAll(_hangulPair, '\u2060');

/// Running text whose lines break between words; a screen reader still gets the original text.
class Prose extends StatelessWidget {
  const Prose(this.text, {super.key, this.style});
  final String text;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) => Text(keepWords(text), style: style, semanticsLabel: text);
}

/// The one main action of a screen is yellow; everything else is quiet.
class BigButton extends StatelessWidget {
  const BigButton(this.label, {super.key, required this.onPressed, this.busy = false, this.color, this.textColor, this.leading});
  final String label;
  final Widget? leading;
  final VoidCallback? onPressed;
  final bool busy;
  final Color? color;
  final Color? textColor;

  /// For a second action next to a yellow one.
  factory BigButton.quiet(BuildContext context, String label, {VoidCallback? onPressed, bool busy = false}) =>
      BigButton(label, onPressed: onPressed, busy: busy, color: context.garage.track, textColor: context.garage.ink);

  @override
  Widget build(BuildContext context) {
    final foreground = textColor ?? Garage.onYellow;
    return FilledButton(
      onPressed: busy ? null : onPressed,
      style: FilledButton.styleFrom(
        minimumSize: const Size.fromHeight(56),
        backgroundColor: color ?? Garage.yellow,
        foregroundColor: foreground,
        disabledBackgroundColor: (color ?? Garage.yellow).withValues(alpha: .5),
        disabledForegroundColor: foreground.withValues(alpha: .6),
        textStyle: Type.strong.copyWith(fontSize: 17, fontFamily: 'Wanted Sans'),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      child: busy
          ? SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 3, color: foreground, semanticsLabel: tr.working(label: label)))
          : leading == null
              ? Text(label, textAlign: TextAlign.center)
              : Row(mainAxisAlignment: MainAxisAlignment.center, children: [leading!, const SizedBox(width: 10), Flexible(child: Text(label))]),
    );
  }
}

/// Loading, failure and data of one request. A reload keeps the old data on screen.
class Loaded<T> extends StatelessWidget {
  const Loaded(this.value, {super.key, required this.builder, required this.onRetry});
  final AsyncValue<T> value;
  final Widget Function(T data) builder;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    if (value.hasValue) return builder(value.value as T);
    if (value.hasError) return Problem(value.error!, onRetry: onRetry);
    return Padding(
      padding: EdgeInsets.symmetric(vertical: 56),
      child: Center(child: CircularProgressIndicator(color: Garage.green, semanticsLabel: tr.loading)),
    );
  }
}

class Problem extends StatelessWidget {
  const Problem(this.error, {super.key, required this.onRetry});
  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 24),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Prose(messageFor(error), style: Type.body),
          const SizedBox(height: 16),
          BigButton.quiet(context, tr.retry, onPressed: onRetry),
        ]),
      );
}

/// A line in a list: what it is on the left, its number on the right.
class InfoRow extends StatelessWidget {
  const InfoRow({super.key, required this.title, this.detail, this.value, this.valueDetail, this.trailing, this.onTap, this.divider = true});
  final String title;
  final String? detail;
  final String? value;
  final String? valueDetail;
  final Widget? trailing;
  final VoidCallback? onTap;
  final bool divider;

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    final sub = Type.small.copyWith(color: g.sub);
    return InkWell(
      onTap: onTap,
      child: Container(
        constraints: const BoxConstraints(minHeight: 56),
        padding: const EdgeInsets.symmetric(vertical: 13),
        decoration: divider ? BoxDecoration(border: Border(top: BorderSide(color: g.line))) : null,
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: Type.strong),
              if (detail != null) Padding(padding: const EdgeInsets.only(top: 3), child: Prose(detail!, style: sub)),
            ]),
          ),
          if (value != null || valueDetail != null) ...[
            const SizedBox(width: 12),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              if (value != null) Text(value!, style: Type.strong),
              if (valueDetail != null) Padding(padding: const EdgeInsets.only(top: 3), child: Text(valueDetail!, style: sub)),
            ]),
          ],
          if (trailing != null) ...[const SizedBox(width: 12), trailing!],
        ]),
      ),
    );
  }
}

/// A sheet's title, content and keyboard-safe padding.
class SheetBody extends StatelessWidget {
  const SheetBody({super.key, required this.title, required this.children});
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(24, 0, 24, 20 + MediaQuery.viewInsetsOf(context).bottom),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
            Text(title, style: Type.title.copyWith(fontSize: 24)),
            const SizedBox(height: 14),
            ...children,
          ]),
        ),
      );
}

Future<T?> showGarageSheet<T>(BuildContext context, WidgetBuilder builder) =>
    showModalBottomSheet<T>(context: context, isScrollControlled: true, useSafeArea: true, builder: builder);

/// Asks once before something that cannot be undone or costs the car energy.
Future<bool> confirm(BuildContext context, {required String title, required String body, required String action}) async =>
    await showGarageSheet<bool>(
      context,
      (context) => SheetBody(title: title, children: [
        Prose(body, style: Type.body.copyWith(color: context.garage.sub)),
        const SizedBox(height: 20),
        BigButton(action, onPressed: () => Navigator.pop(context, true)),
        const SizedBox(height: 10),
        BigButton.quiet(context, tr.cancel, onPressed: () => Navigator.pop(context, false)),
      ]),
    ) ??
    false;

/// One of several answers that stand next to each other.
class Choice extends StatelessWidget {
  const Choice(this.label, {super.key, required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final g = context.garage;
    return Semantics(
      selected: selected,
      button: true,
      child: Material(
        color: selected ? Garage.green : g.track,
        borderRadius: BorderRadius.circular(10),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
            child: Text(label, style: Type.body.copyWith(color: selected ? Colors.white : g.ink, height: 1.3)),
          ),
        ),
      ),
    );
  }
}

/// Failure text for sheets, where a snack bar would sit behind the sheet.
class SheetProblem extends StatelessWidget {
  const SheetProblem(this.error, {super.key});
  final Object? error;
  @override
  Widget build(BuildContext context) => error == null
      ? const SizedBox()
      : Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Semantics(
            liveRegion: true,
            child: Text(error is String ? error! as String : messageFor(error!), style: Type.body.copyWith(color: context.garage.danger)),
          ),
        );
}

/// Shared busy / failed handling of the sheets below.
mixin SheetWork<W extends ConsumerStatefulWidget> on ConsumerState<W> {
  bool busy = false;
  Object? problem;

  Future<void> work(Future<void> Function() job) async {
    setState(() {
      busy = true;
      problem = null;
    });
    try {
      await job();
    } on Exception catch (error) {
      problem = error;
    }
    if (mounted) setState(() => busy = false);
  }
}
