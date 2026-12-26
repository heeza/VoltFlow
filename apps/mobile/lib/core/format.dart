/// Every date in the app is Korean time: the server bills and groups months in KST.
DateTime kst(DateTime time) => time.toUtc().add(const Duration(hours: 9));

String thousands(num value) {
  final digits = value.round().abs().toString();
  final out = StringBuffer(value.round() < 0 ? '-' : '');
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) out.write(',');
    out.write(digits[i]);
  }
  return out.toString();
}

String won(num value) => '${thousands(value)}원';
String oneDecimal(double value) => value.toStringAsFixed(1);

/// '39.3 km', and '300 m' under a kilometre
String distance(double km) => km < .95 ? '${(km * 10).round() * 100} m' : '${oneDecimal(km)} km';

/// '35분', '1시간 17분'
String duration(double minutes) {
  final all = minutes.round();
  if (all < 60) return '$all분';
  return all % 60 == 0 ? '${all ~/ 60}시간' : '${all ~/ 60}시간 ${all % 60}분';
}

/// '아침 8:09', '밤 9:00'
String clock(DateTime time) {
  final t = kst(time), hour = t.hour % 12 == 0 ? 12 : t.hour % 12;
  return '${dayPart(t.hour)} $hour:${t.minute.toString().padLeft(2, '0')}';
}

String dayPart(int hour) => switch (hour) {
      < 6 => '새벽',
      < 11 => '아침',
      < 17 => '낮',
      < 21 => '저녁',
      _ => '밤',
    };

int _dayNumber(DateTime korean) => DateTime.utc(korean.year, korean.month, korean.day).millisecondsSinceEpoch ~/ 86400000;

/// '오늘', '내일', '어제', '12월 14일'
String day(DateTime time, DateTime now) {
  final t = kst(time);
  return switch (_dayNumber(kst(now)) - _dayNumber(t)) {
    0 => '오늘',
    -1 => '내일',
    1 => '어제',
    _ => '${t.month}월 ${t.day}일',
  };
}

String dayAndClock(DateTime time, DateTime now) => '${day(time, now)} ${clock(time)}';

/// '방금', '12분 전', '3시간 전', '2일 전'
String ago(DateTime time, DateTime now) {
  final minutes = now.difference(time).inMinutes;
  if (minutes < 2) return '방금';
  if (minutes < 60) return '$minutes분 전';
  if (minutes < 1440) return '${minutes ~/ 60}시간 전';
  return '${minutes ~/ 1440}일 전';
}

String left(DateTime until, DateTime now) {
  final minutes = (until.difference(now).inSeconds / 60).ceil();
  if (minutes < 60) return '$minutes분 남음';
  if (minutes < 1440) return '${minutes ~/ 60}시간 ${minutes % 60 == 0 ? '' : '${minutes % 60}분 '}남음';
  return '${minutes ~/ 1440}일 ${minutes % 1440 ~/ 60 == 0 ? '' : '${minutes % 1440 ~/ 60}시간 '}남음';
}

/// A calendar month in KST, as the server's `YYYY-MM`.
class Month {
  const Month(this.year, this.month);
  Month.of(DateTime time) : this(kst(time).year, kst(time).month);
  final int year, month;

  Month get previous => month == 1 ? Month(year - 1, 12) : Month(year, month - 1);
  Month get next => month == 12 ? Month(year + 1, 1) : Month(year, month + 1);
  String get param => '$year-${month.toString().padLeft(2, '0')}';
  DateTime get start => DateTime.utc(year, month).subtract(const Duration(hours: 9));

  @override
  bool operator ==(Object other) => other is Month && other.year == year && other.month == month;
  @override
  int get hashCode => Object.hash(year, month);
}
