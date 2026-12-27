import 'package:intl/intl.dart';

import '../l10n/l10n.dart';

/// Every date in the app is Korean time: the server bills and groups months in KST.
DateTime kst(DateTime time) => time.toUtc().add(const Duration(hours: 9));

String thousands(num value) => NumberFormat.decimalPattern(intlLocale).format(value.round());

/// '12,300원', '₩12,300'
String won(num value) => tr.won(amount: thousands(value));
String oneDecimal(double value) => NumberFormat('0.0', intlLocale).format(value);

/// A text cut into its numbers and what stands around them, for showing the digits larger.
List<({String text, bool number})> amountParts(String text) => [
      for (final part in RegExp(r'\d(?:[\d.,\u202f\u00a0]*\d)?|\D+').allMatches(text)) (text: part[0]!, number: part[0]!.startsWith(RegExp(r'\d'))),
    ];

/// Starts a line with a capital letter where the language has them: 'today, 8:09' stands inside sentences too.
String sentence(String text) => text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);

/// '39.3 km', and '300 m' under a kilometre
String distance(double km) => km < .95 ? '${(km * 10).round() * 100} m' : '${oneDecimal(km)} km';

/// '35분', '1시간 17분'
String duration(double minutes) {
  final all = minutes.round();
  if (all < 60) return tr.minutes(n: all);
  return _two(tr.hours(n: all ~/ 60), all % 60 == 0 ? null : tr.minutes(n: all % 60));
}

String _two(String large, String? small) => small == null ? large : tr.twoParts(a: large, b: small);

/// '아침 8:09', '밤 9:00'
String clock(DateTime time) {
  final t = kst(time);
  return clockOf(t.hour, t.minute);
}

String clockOf(int hour, int minute) {
  if (languageTag != 'ko') return DateFormat.jm(intlLocale).format(DateTime.utc(2000, 1, 1, hour, minute));
  return '${_dayPart(hour)} ${hour % 12 == 0 ? 12 : hour % 12}:${minute.toString().padLeft(2, '0')}';
}

/// Korean says the part of the day instead of AM and PM.
String _dayPart(int hour) => switch (hour) {
      < 6 => '새벽',
      < 11 => '아침',
      < 17 => '낮',
      < 21 => '저녁',
      _ => '밤',
    };

/// '12월 14일', '2026년 12월 14일', '14일', '12월', '2026년 12월'
String monthDay(DateTime time) => DateFormat.MMMMd(intlLocale).format(kst(time));
String fullDate(DateTime time) => DateFormat.yMMMMd(intlLocale).format(kst(time));
String dayOfMonth(DateTime time) => DateFormat.d(intlLocale).format(kst(time));
String monthName(Month month) => DateFormat('LLLL', intlLocale).format(kst(month.start));
String monthAndYear(Month month) => DateFormat.yMMMM(intlLocale).format(kst(month.start));

/// '14일' where a day has a word of its own; a bare '14' would say nothing in a sentence.
String dayInMonth(DateTime time) => const {'ko', 'ja', 'zh', 'zh-Hant'}.contains(languageTag) ? dayOfMonth(time) : monthDay(time);

int _dayNumber(DateTime korean) => DateTime.utc(korean.year, korean.month, korean.day).millisecondsSinceEpoch ~/ 86400000;

/// '오늘', '내일', '어제', '12월 14일'
String day(DateTime time, DateTime now) => switch (_dayNumber(kst(now)) - _dayNumber(kst(time))) {
      0 => tr.today,
      -1 => tr.tomorrow,
      1 => tr.yesterday,
      _ => monthDay(time),
    };

String dayAndClock(DateTime time, DateTime now) => tr.dayClock(day: day(time, now), clock: clock(time));

/// '방금', '12분 전', '3시간 전', '2일 전'
String ago(DateTime time, DateTime now) {
  final minutes = now.difference(time).inMinutes;
  if (minutes < 2) return tr.justNow;
  if (minutes < 60) return tr.minutesAgo(n: minutes);
  if (minutes < 1440) return tr.hoursAgo(n: minutes ~/ 60);
  return tr.daysAgo(n: minutes ~/ 1440);
}

/// '2일 3시간'
String remaining(DateTime until, DateTime now) {
  final minutes = (until.difference(now).inSeconds / 60).ceil();
  if (minutes < 1440) return duration(minutes.toDouble());
  final hours = minutes % 1440 ~/ 60;
  return _two(tr.days(n: minutes ~/ 1440), hours == 0 ? null : tr.hours(n: hours));
}

String left(DateTime until, DateTime now) => tr.timeLeft(span: remaining(until, now));

/// The server's `YYYY-MM-DD`, as midnight in Korea, and back.
DateTime calendarDay(String day) => DateTime.parse('${day}T00:00:00+09:00').toUtc();
String dayParam(DateTime day) => kst(day).toIso8601String().substring(0, 10);

/// A calendar month in KST, as the server's `YYYY-MM`.
class Month {
  const Month(this.year, this.month);
  Month.of(DateTime time) : this(kst(time).year, kst(time).month);
  final int year, month;

  Month get previous => month == 1 ? Month(year - 1, 12) : Month(year, month - 1);
  Month get next => month == 12 ? Month(year + 1, 1) : Month(year, month + 1);
  String get param => '$year-${month.toString().padLeft(2, '0')}';
  /// Midnight in Korea on [day].
  DateTime on(int day) => start.add(Duration(days: day - 1));
  DateTime get start => DateTime.utc(year, month).subtract(const Duration(hours: 9));

  @override
  bool operator ==(Object other) => other is Month && other.year == year && other.month == month;
  @override
  int get hashCode => Object.hash(year, month);
}
