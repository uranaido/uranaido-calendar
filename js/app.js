/*! uranaido-calendar | MIT License */
/* 画面の処理。祝日は holidays.js、予定は events.js に分けてある。 */

/* 月の日付を週ごとの配列にする。空きマスは 0。start: 0=日曜始まり, 1=月曜始まり */
function monthWeeks(year, month, start) {
  var lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() - start + 7) % 7;
  var days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  var cells = [];
  for (var i = 0; i < lead; i++) cells.push(0);
  for (var d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7) cells.push(0);
  var weeks = [];
  for (var j = 0; j < cells.length; j += 7) weeks.push(cells.slice(j, j + 7));
  return weeks;
}

if (typeof document !== 'undefined' && document.getElementById('out')) (function () {
  'use strict';
  var FIRST = 2022, LAST = 2050, NAMES = ['日', '月', '火', '水', '木', '金', '土'];
  var KEY = 'uranaido-calendar';
  /* 1マスに入る行数（祝日名を含む）。A4に収めるための上限 */
  var LINES = { land: { 4: 5, 5: 5, 6: 4 }, port: { 4: 7, 5: 7, 6: 7 } };

  function $(id) { return document.getElementById(id); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function option(select, value, text) {
    var o = document.createElement('option');
    o.value = value; o.textContent = text; select.appendChild(o);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  /* ---- 保存。使えない環境（プライベートモードなど）でも、保存以外は動くようにする ---- */
  var state = { events: [], start: '0', paper: 'land', hol: true, title: '' };
  function read(data) {
    if (!data || typeof data !== 'object') return;
    state.events = CalendarEvents.clean(data.events);
    if (data.start === '0' || data.start === '1') state.start = data.start;
    if (data.paper === 'land' || data.paper === 'port') state.paper = data.paper;
    if (typeof data.hol === 'boolean') state.hol = data.hol;
    if (typeof data.title === 'string') state.title = data.title.slice(0, 30);
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { say('このブラウザでは保存できません。バックアップを使ってください。'); }
  }
  function say(text) { $('status').textContent = text; }

  /* ---- カレンダー ---- */
  function sheet(year, month, holidays) {
    var start = +state.start, weeks = monthWeeks(year, month, start);
    var limit = LINES[state.paper][weeks.length];
    var box = el('section', 'sheet w' + weeks.length), head = el('div', 'head');
    head.appendChild(el('span', 'm', month + '月'));
    head.appendChild(el('span', 'y', year + '年（令和' + (year - 2018) + '年）'));
    head.appendChild(el('span', 't', state.title));
    box.appendChild(head);
    var table = el('table'), tr = el('tr'), thead = el('thead'), body = el('tbody');
    table.setAttribute('aria-label', year + '年' + month + '月のカレンダー');
    for (var i = 0; i < 7; i++) {
      var w = (i + start) % 7, th = el('th', w === 0 ? 'sun' : w === 6 ? 'sat' : '', NAMES[w]);
      th.scope = 'col'; tr.appendChild(th);
    }
    thead.appendChild(tr); table.appendChild(thead);
    weeks.forEach(function (week) {
      var row = el('tr');
      week.forEach(function (day, i) {
        var td = el('td');
        if (day) {
          var iso = year + '-' + pad(month) + '-' + pad(day), w = (i + start) % 7, name = holidays[iso];
          var kind = name ? 'hol' : w === 0 ? 'sun' : w === 6 ? 'sat' : '';
          td.appendChild(el('span', 'd ' + kind, String(day)));
          if (name) td.appendChild(el('span', 'h', name));
          var memos = state.events.filter(function (e) { return CalendarEvents.occursOn(e, iso); });
          var room = limit - (name ? 1 : 0), shown = memos.length > room ? room - 1 : memos.length;
          memos.slice(0, shown).forEach(function (e) { td.appendChild(el('span', 'e', e.text)); });
          if (memos.length > shown) td.appendChild(el('span', 'more', 'ほか' + (memos.length - shown) + '件'));
        }
        row.appendChild(td);
      });
      body.appendChild(row);
    });
    table.appendChild(body); box.appendChild(table);
    return box;
  }

  function draw() {
    var year = +$('year').value, month = +$('month').value, out = $('out');
    var holidays = state.hol ? japaneseHolidays(year) : {};
    out.className = state.paper;
    $('pagesize').textContent = '@page{size:A4 ' + (state.paper === 'land' ? 'landscape' : 'portrait') + ';margin:12mm}';
    out.textContent = '';
    for (var i = month || 1; i <= (month || 12); i++) out.appendChild(sheet(year, i, holidays));
  }

  /* ---- 予定の一覧 ---- */
  function describe(e) {
    var d = new Date(e.date + 'T00:00:00Z'), w = NAMES[d.getUTCDay()];
    var day = d.getUTCFullYear() + '年' + (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日（' + w + '）';
    if (e.repeat === 'week') return '毎週' + w + '曜日、' + day + 'から';
    if (e.repeat === 'nth') return '毎月 第' + CalendarEvents.nth(e.date) + w + '曜日、' + day + 'から';
    if (e.repeat === 'year') return '毎年' + (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日、' + d.getUTCFullYear() + '年から';
    return day;
  }
  function list() {
    var ul = $('list');
    ul.textContent = '';
    state.events.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    state.events.forEach(function (e) {
      var li = el('li'), b = el('button', 'sub', '削除');
      li.appendChild(el('b', '', e.text));
      li.appendChild(el('span', '', describe(e)));
      b.type = 'button'; b.setAttribute('aria-label', e.text + 'を削除');
      b.addEventListener('click', function () {
        state.events = state.events.filter(function (x) { return x !== e; });
        save(); list(); draw(); say('「' + e.text + '」を削除しました。'); $('text').focus();
      });
      li.appendChild(b); ul.appendChild(li);
    });
    $('empty').hidden = state.events.length > 0;
  }

  function download(name, type, text) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: type }));
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function form() {
    $('start').value = state.start; $('paper').value = state.paper;
    $('hol').checked = state.hol; $('title').value = state.title;
  }

  /* ---- はじめの表示 ---- */
  try { read(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* 壊れた保存データは使わない */ }
  var now = new Date();
  for (var y = FIRST; y <= LAST; y++) option($('year'), y, y + '年（令和' + (y - 2018) + '年）');
  option($('month'), 0, '1月から12月');
  for (var m = 1; m <= 12; m++) option($('month'), m, m + '月');
  $('year').value = Math.min(LAST, Math.max(FIRST, now.getFullYear()));
  $('month').value = now.getMonth() + 1;
  $('date').value = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  form(); list(); draw();

  /* ---- 操作 ---- */
  ['year', 'month'].forEach(function (id) { $(id).addEventListener('change', draw); });
  ['start', 'paper'].forEach(function (id) {
    $(id).addEventListener('change', function () { state[id] = $(id).value; save(); draw(); });
  });
  $('hol').addEventListener('change', function () { state.hol = $('hol').checked; save(); draw(); });
  $('title').addEventListener('input', function () { state.title = $('title').value; save(); draw(); });
  $('print').addEventListener('click', function () { window.print(); });

  $('add').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var made = CalendarEvents.clean([{ date: $('date').value, text: $('text').value, repeat: $('repeat').value }]);
    if (!made.length) { say('日付と内容を入力してください。'); return; }
    state.events.push(made[0]);
    $('text').value = '';
    save(); list(); draw(); say('「' + made[0].text + '」を追加しました。');
  });

  $('ics').addEventListener('click', function () {
    var year = +$('year').value;
    download('calendar-' + year + '.ics', 'text/calendar',
      CalendarEvents.toICS(state.events, state.hol ? japaneseHolidays(year) : {}));
  });
  $('csv').addEventListener('click', function () {
    var year = +$('year').value, h = japaneseHolidays(year);
    download('shukujitsu-' + year + '.csv', 'text/csv', '\uFEFF日付,名称\r\n' +
      Object.keys(h).sort().map(function (k) { return k + ',' + h[k]; }).join('\r\n') + '\r\n');
  });
  $('backup').addEventListener('click', function () {
    download('calendar-backup.json', 'application/json', JSON.stringify(state, null, 2));
  });
  $('restore').addEventListener('change', function () {
    var file = $('restore').files[0];
    if (!file) return;
    file.text().then(function (text) {
      var data = JSON.parse(text);
      if (!data || !Array.isArray(data.events)) throw new Error('format');
      if (state.events.length && !confirm('今の予定' + state.events.length + '件を、読み込む内容に置き換えます。よろしいですか？')) return;
      read(data); save(); form(); list(); draw();
      say('予定を' + state.events.length + '件読み込みました。');
    }).catch(function () { say('このファイルは読み込めません。このツールで保存したバックアップを選んでください。'); });
    $('restore').value = '';
  });
})();

if (typeof module !== 'undefined') module.exports = monthWeeks;
