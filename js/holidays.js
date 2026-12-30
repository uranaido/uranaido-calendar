/*! uranaido-calendar | MIT License */
/*
 * 日本の祝日を「国民の祝日に関する法律」のルールから計算する。
 * 対応年：2022年から2050年（現在の法律のルールをそのまま当てはめる）
 *
 *   japaneseHolidays(2027)
 *   // { "2027-01-01": "元日", "2027-01-11": "成人の日", ... }
 */
function japaneseHolidays(year) {
  'use strict';
  var DAY = 86400000;
  var map = {};

  function key(date) { return date.toISOString().slice(0, 10); }
  function utc(month, day) { return new Date(Date.UTC(year, month - 1, day)); }
  function add(month, day, name) { map[key(utc(month, day))] = name; }

  /* その月の n 回目の月曜日 */
  function nthMonday(month, n) {
    var first = utc(month, 1).getUTCDay();
    return 1 + (8 - first) % 7 + (n - 1) * 7;
  }

  /* 春分・秋分の近似式（1980年から2099年で使えるもの） */
  function equinox(base) {
    return Math.floor(base + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  }

  add(1, 1, '元日');
  add(1, nthMonday(1, 2), '成人の日');
  add(2, 11, '建国記念の日');
  add(2, 23, '天皇誕生日');
  add(3, equinox(20.8431), '春分の日');
  add(4, 29, '昭和の日');
  add(5, 3, '憲法記念日');
  add(5, 4, 'みどりの日');
  add(5, 5, 'こどもの日');
  add(7, nthMonday(7, 3), '海の日');
  add(8, 11, '山の日');
  add(9, nthMonday(9, 3), '敬老の日');
  add(9, equinox(23.2488), '秋分の日');
  add(10, nthMonday(10, 2), 'スポーツの日');
  add(11, 3, '文化の日');
  add(11, 23, '勤労感謝の日');

  var named = Object.keys(map).sort();

  /* 第3条第2項：祝日が日曜日のとき、その後の最も近い「祝日でない日」を休日にする */
  named.forEach(function (k) {
    var d = new Date(k + 'T00:00:00Z');
    if (d.getUTCDay() !== 0) return;
    do { d = new Date(d.getTime() + DAY); } while (named.indexOf(key(d)) >= 0);
    map[key(d)] = '振替休日';
  });

  /* 第3条第3項：前日と翌日が祝日の日を休日にする（敬老の日と秋分の日の間など） */
  named.forEach(function (k) {
    var middle = new Date(new Date(k + 'T00:00:00Z').getTime() + DAY);
    var next = key(new Date(middle.getTime() + DAY));
    if (named.indexOf(next) >= 0 && !map[key(middle)] && middle.getUTCDay() !== 0) {
      map[key(middle)] = '国民の休日';
    }
  });

  return map;
}

if (typeof module !== 'undefined') module.exports = japaneseHolidays;
