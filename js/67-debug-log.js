/* (2026-12-16) 임시 — 폰 화면에 콘솔 로그 띄우기. 측정 끝나면 이 파일과 index.html 의 <script> 한 줄을 지우세요.
   · 켜기/끄기: 3D 화면 좌상단 태그(#model3dTag)를 5번 연속 탭 (다음 실행에도 유지) · 또는 주소에 ?dbglog
   · 시간은 앱을 연 뒤 ms(performance.now)
   · [복사] 로그 전체를 클립보드로 · [지우기] · [끄기]
   · 로그를 처음부터 잡으려면 index.html 에서 다른 js 보다 먼저 넣으세요. */
(function () {
  'use strict';
  var KEY = 'dbglog', MAX = 500, SHOW = 40;
  var lines = [], box = null, list = null;
  function enabled() {
    try { if (/[?&]dbglog\b/.test(location.search)) return true; return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  var on = enabled();

  function fmt(a) {
    try {
      if (a instanceof Error) return a.message;
      if (typeof a === 'object' && a !== null) return JSON.stringify(a).slice(0, 300);
    } catch (e) {}
    return String(a);
  }
  function push(level, args) {
    var t = Math.round(performance.now());
    var msg = Array.prototype.map.call(args, fmt).join(' ');
    lines.push((level === 'log' ? '' : level.toUpperCase() + ' ') + t + 'ms ' + msg);
    if (lines.length > MAX) lines.shift();
    render();
  }
  ['log', 'info', 'warn', 'error'].forEach(function (lv) {
    var orig = console[lv];
    console[lv] = function () {
      try { push(lv, arguments); } catch (e) {}
      return orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function (e) { push('error', [e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno]); });
  window.addEventListener('unhandledrejection', function (e) { push('error', ['unhandled: ' + fmt(e.reason)]); });

  function render() {
    if (!on || !list) return;
    list.textContent = lines.slice(-SHOW).join('\n');
    list.scrollTop = list.scrollHeight;
  }
  function btn(label, fn) {
    var b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'border:0;border-radius:6px;padding:4px 8px;margin-left:6px;font:600 11px system-ui;background:#e9d8c3;color:#2a211a';
    b.onclick = function (ev) { ev.stopPropagation(); fn(); };
    return b;
  }
  function copyAll() {
    var text = lines.join('\n');
    var done = function () { push('log', ['[디버그 로그] ' + lines.length + '줄 복사함']); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { alert('복사 실패'); }
      ta.remove();
    }
  }
  function show() {
    if (box || !document.body) return;
    box = document.createElement('div');
    box.id = 'dbgLogBox';
    box.style.cssText = 'position:fixed;left:6px;right:6px;bottom:calc(6px + env(safe-area-inset-bottom));z-index:2147483000;' +
      'background:rgba(0,0,0,.82);color:#d8ffd8;border-radius:10px;padding:6px;font:10px/1.35 ui-monospace,Menlo,monospace';
    var bar = document.createElement('div');
    bar.style.cssText = 'display:flex;justify-content:flex-end;align-items:center;margin-bottom:4px';
    var ttl = document.createElement('span');
    ttl.textContent = 'debug log'; ttl.style.cssText = 'flex:1;color:#999';
    bar.appendChild(ttl);
    bar.appendChild(btn('복사', copyAll));
    bar.appendChild(btn('지우기', function () { lines = []; render(); }));
    bar.appendChild(btn('끄기', function () { setOn(false); }));
    list = document.createElement('pre');
    list.style.cssText = 'margin:0;max-height:34vh;overflow:auto;white-space:pre-wrap;word-break:break-all';
    box.appendChild(bar); box.appendChild(list);
    document.body.appendChild(box);
    render();
  }
  function hide() { if (box) box.remove(); box = null; list = null; }
  function setOn(v) {
    on = v;
    try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) {}
    if (v) show(); else hide();
  }

  // 3D 태그 5번 연속 탭(각 탭 사이 0.6초 안)
  var taps = 0, last = 0;
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('#model3dTag');
    if (!t) return;
    var now = Date.now();
    taps = now - last < 600 ? taps + 1 : 1;
    last = now;
    if (taps >= 5) { taps = 0; setOn(!on); }
  }, true);

  function boot() {
    var tag = document.getElementById('model3dTag');
    if (tag) tag.style.pointerEvents = 'auto'; // 태그가 탭을 받도록
    if (on) show();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  push('log', ['[디버그 로그] 시작 · ' + (on ? '켜짐' : '꺼짐(기록은 함)')]);
})();
