/*! uranaido-calendar | MIT License */
/*
 * 予定の繰り返しと、iCalendar（.ics, RFC 5545）の書き出し。画面には依存しない。
 *
 * 予定の形： { id: "a1", date: "2027-01-12", text: "資源ごみ", repeat: "nth" }
 *   repeat  none  … その日だけ
 *           week  … 毎週、同じ曜日
 *           nth   … 毎月、同じ「第n曜日」（date が第2火曜なら毎月の第2火曜）
 *           year  … 毎年、同じ月日（2月29日は、平年は2月28日に出す）
 * 繰り返しは date の日から始まる。
 */
var CalendarEvents = (function () {
  'use strict';
  var DAY = 86400000;
  var WEEK = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  var REPEATS = ['none', 'week', 'nth', 'year'];

  function parse(iso) { return new Date(iso + 'T00:00:00Z'); }
  function nth(date) { return Math.ceil(date.getUTCDate() / 7); }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

  /* 予定がその日（"YYYY-MM-DD"）にあたるか */
  function occursOn(event, iso) {
    if (iso < event.date) return false;
    if (iso === event.date) return true;
    var from = parse(event.date), day = parse(iso);
    switch (event.repeat) {
      case 'week': return from.getUTCDay() === day.getUTCDay();
      case 'nth': return from.getUTCDay() === day.getUTCDay() && nth(from) === nth(day);
      case 'year':
        if (event.date.slice(5) === '02-29' && !isLeap(day.getUTCFullYear())) return iso.slice(5) === '02-28';
        return event.date.slice(5) === iso.slice(5);
      default: return false;
    }
  }

  /* 外から読み込んだ値を検査し、使える予定だけを返す */
  function clean(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (e) {
      if (!e || typeof e.text !== 'string' || !e.text.trim()) return false;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || REPEATS.indexOf(e.repeat) < 0) return false;
      var d = parse(e.date);
      return !isNaN(d) && d.toISOString().slice(0, 10) === e.date;
    }).map(function (e) {
      var id = typeof e.id === 'string' && /^[\w-]{1,40}$/.test(e.id) ? e.id : Math.random().toString(36).slice(2, 12);
      return { id: id, date: e.date, text: e.text.trim().slice(0, 40), repeat: e.repeat };
    });
  }

  function rrule(event) {
    var d = parse(event.date);
    switch (event.repeat) {
      case 'week': return 'FREQ=WEEKLY';
      case 'nth': return 'FREQ=MONTHLY;BYDAY=' + nth(d) + WEEK[d.getUTCDay()];
      /* 2月の最終日を指定すると、うるう年は29日、平年は28日になる */
      case 'year': return event.date.slice(5) === '02-29' ? 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1' : 'FREQ=YEARLY';
      default: return '';
    }
  }

  function escapeText(s) {
    return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  /* 1行はUTF-8で75バイトまで。超えたら改行と空白で折り返す（文字の途中では切らない） */
  function fold(line) {
    var out = '', size = 0;
    Array.from(line).forEach(function (ch) {
      var c = ch.codePointAt(0), bytes = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
      if (size + bytes > 75) { out += '\r\n '; size = 1; }
      out += ch; size += bytes;
    });
    return out;
  }

  /* holidays は japaneseHolidays() の戻り値。now は作成日時（省略すると現在） */
  function toICS(events, holidays, now) {
    var stamp = (now || new Date()).toISOString().replace(/[-:]|\.\d+/g, '');
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//uranaido//uranaido-calendar//JA', 'CALSCALE:GREGORIAN'];
    function push(uid, iso, text, rule) {
      var end = new Date(parse(iso).getTime() + DAY).toISOString().slice(0, 10);
      lines.push('BEGIN:VEVENT', 'UID:' + uid + '@uranaido-calendar', 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + iso.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + end.replace(/-/g, ''));
      if (rule) lines.push('RRULE:' + rule);
      lines.push('SUMMARY:' + escapeText(text), 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    Object.keys(holidays || {}).sort().forEach(function (iso) { push('holiday-' + iso, iso, holidays[iso], ''); });
    events.forEach(function (e) { push(e.id, e.date, e.text, rrule(e)); });
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  return { occursOn: occursOn, clean: clean, toICS: toICS, nth: function (iso) { return nth(parse(iso)); } };
})();

if (typeof module !== 'undefined') module.exports = CalendarEvents;
