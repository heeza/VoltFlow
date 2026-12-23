import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// The colours of an apartment garage: concrete, epoxy green, white lane paint, yellow corner guards.
/// [dark] is the same garage with the lights off.
class Garage extends ThemeExtension<Garage> {
  const Garage({
    required this.floor, required this.wall, required this.panel, required this.ink, required this.sub,
    required this.line, required this.laneLine, required this.track, required this.danger, required this.isDark,
  });

  static const green = Color(0xFF00915F);
  static const yellow = Color(0xFFFFC91F);
  static const onYellow = Color(0xFF10231C);
  static const asphalt = Color(0xFF26322D);

  /// Hours when electricity is cheap.
  static const night = Color(0xFF3B3F9E);

  static const light = Garage(
    floor: Color(0xFFE4E9E7), wall: Color(0xFFF5F7F6), panel: Color(0xFFFFFFFF), ink: Color(0xFF10231C),
    sub: Color(0xFF53665E), line: Color(0xFFCBD4D0), laneLine: Color(0xFFFFFFFF), track: Color(0xFFE2E8E5),
    danger: Color(0xFFB3301F), isDark: false,
  );
  static const dark = Garage(
    floor: Color(0xFF121B18), wall: Color(0xFF182320), panel: Color(0xFF22302B), ink: Color(0xFFE9F0ED),
    sub: Color(0xFF9DB0A8), line: Color(0xFF2C3A35), laneLine: Color(0xFF5B6965), track: Color(0xFF26332E),
    danger: Color(0xFFFF8A78), isDark: true,
  );

  final Color floor, wall, panel, ink, sub, line, laneLine, track, danger;
  final bool isDark;

  @override
  Garage copyWith() => this;

  @override
  Garage lerp(Garage? other, double t) {
    if (other == null) return this;
    Color c(Color a, Color b) => Color.lerp(a, b, t)!;
    return Garage(
      floor: c(floor, other.floor), wall: c(wall, other.wall), panel: c(panel, other.panel), ink: c(ink, other.ink),
      sub: c(sub, other.sub), line: c(line, other.line), laneLine: c(laneLine, other.laneLine),
      track: c(track, other.track), danger: c(danger, other.danger), isDark: t < 0.5 ? isDark : other.isDark,
    );
  }
}

extension GarageContext on BuildContext {
  Garage get garage => Theme.of(this).extension<Garage>()!;
}

const _digits = [FontFeature.tabularFigures()];

/// Text styles take no colour, so they follow the surrounding [DefaultTextStyle].
abstract final class Type {
  static const huge = TextStyle(fontSize: 116, height: 1, fontWeight: FontWeight.w900, letterSpacing: -6.4, fontFeatures: _digits);
  static const won = TextStyle(fontSize: 64, height: 1.05, fontWeight: FontWeight.w900, letterSpacing: -3.4, fontFeatures: _digits);
  static const headline = TextStyle(fontSize: 46, height: 1.16, fontWeight: FontWeight.w900, letterSpacing: -2);
  static const title = TextStyle(fontSize: 28, height: 1.25, fontWeight: FontWeight.w800, letterSpacing: -.8);
  static const figure = TextStyle(fontSize: 28, height: 1.2, fontWeight: FontWeight.w900, letterSpacing: -1, fontFeatures: _digits);
  static const section = TextStyle(fontSize: 19, height: 1.35, fontWeight: FontWeight.w800, letterSpacing: -.4);
  static const strong = TextStyle(fontSize: 16, height: 1.35, fontWeight: FontWeight.w800, fontFeatures: _digits);
  static const body = TextStyle(fontSize: 15, height: 1.45, fontWeight: FontWeight.w600, fontFeatures: _digits);
  static const small = TextStyle(fontSize: 13, height: 1.4, fontWeight: FontWeight.w600, fontFeatures: _digits);
}

ThemeData garageTheme(Garage g) {
  final scheme = ColorScheme(
    brightness: g.isDark ? Brightness.dark : Brightness.light,
    primary: Garage.green, onPrimary: Colors.white, secondary: Garage.yellow, onSecondary: Garage.onYellow,
    error: g.danger, onError: g.isDark ? Garage.onYellow : Colors.white, surface: g.wall, onSurface: g.ink,
    onSurfaceVariant: g.sub, outline: g.line,
  );
  return ThemeData(
    colorScheme: scheme,
    fontFamily: 'Wanted Sans',
    scaffoldBackgroundColor: g.wall,
    extensions: [g],
    dividerTheme: DividerThemeData(color: g.line, space: 1, thickness: 1),
    appBarTheme: AppBarTheme(
      backgroundColor: g.wall, foregroundColor: g.ink, elevation: 0, scrolledUnderElevation: 0, centerTitle: false,
      titleTextStyle: Type.section.copyWith(color: g.ink, fontFamily: 'Wanted Sans'),
      systemOverlayStyle: g.isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: g.wall, surfaceTintColor: Colors.transparent, showDragHandle: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: g.panel, hintStyle: Type.body.copyWith(color: g.sub),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: g.line)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: g.line)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: g.ink, width: 2)),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: Garage.asphalt, behavior: SnackBarBehavior.floating,
      contentTextStyle: Type.body.copyWith(color: Colors.white, fontFamily: 'Wanted Sans'),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: const WidgetStatePropertyAll(Colors.white),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Garage.green : const Color(0xFF9AAAA3)),
      trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
    ),
  );
}
