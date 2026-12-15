/* (2026-12-15 diet) 넘어갈 때 과정 표시 — 미용실에서 스타일을 입힐 때처럼
   사진 분석 → 스타일 적용 → 화면 준비 단계를 체크리스트로 보여 준다.
   · navTo('style'|'adjust'|'model3d') 동안 #aiOverlay 안에 단계 목록·진행 막대·경과 시간을 띄움
   · 기존 showAI() 문구(머리카락 추출 1/4 등)는 지금 단계의 설명줄로 들어감
   · 무거운 동기 작업 앞에서 한 프레임 양보해 단계가 실제로 화면에 그려지게 함
   · 끄기: NAV_PROGRESS.on=false */
var NAV_PROGRESS = (function () {
  'use strict';
  var W = window;
  var P = Object.assign({ on: true, minShowMs: 350, settleMs: 250, maxMs: 90000 }, W.NAV_PROGRESS || {});
  var ko = (document.documentElement.lang || navigator.language || 'ko').toLowerCase().indexOf('ko') === 0;
  function L(k, e) { return ko ? k : e; }

  var PLANS = {
    style: [
      ['photo', L('사진 확인', 'Checking photos')],
      ['model', L('분석 모델 준비', 'Loading models')],
      ['hair', L('머리카락 추출', 'Extracting hair')],
      ['screen', L('스타일 목록 준비', 'Preparing styles')]
    ],
    adjust: [
      ['photo', L('사진 확인', 'Checking photos')],
      ['screen', L('조정 화면 준비', 'Preparing adjust view')],
      ['apply', L('스타일 입히기', 'Applying style')],
      ['render', L('결과 그리기', 'Rendering')]
    ],
    model3d: [
      ['photo', L('사진 확인', 'Checking photos')],
      ['head', L('3D 두상 만들기', 'Building 3D head')],
      ['apply', L('스타일 입히기', 'Applying style')],
      ['render', L('결과 그리기', 'Rendering')]
    ]
  };

  var cur = null; // {plan, idx, t0, inflight, timer, lastAct, done}
  var box = null;

  function css() {
    if (document.getElementById('navProgCss')) return;
    var s = document.createElement('style');
    s.id = 'navProgCss';
    s.textContent =
      '.np-box{width:min(300px,82vw);display:flex;flex-direction:column;gap:10px}' +
      '.np-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}' +
      '.np-item{display:flex;align-items:center;gap:10px;font-size:14px;color:var(--text-muted);transition:color .2s}' +
      '.np-dot{flex:0 0 20px;height:20px;border-radius:50%;border:2px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:11px;box-sizing:border-box}' +
      '.np-item.now{color:var(--text,#f3eadf);font-weight:600}' +
      '.np-item.now .np-dot{border-color:var(--line);border-top-color:var(--accent);animation:spin .9s linear infinite}' +
      '.np-item.ok .np-dot{background:var(--accent);border-color:var(--accent);color:#fff}' +
      '.np-item.ok{color:var(--accent-soft)}' +
      '.np-bar{height:4px;border-radius:2px;background:var(--line);overflow:hidden}' +
      '.np-bar>i{display:block;height:100%;width:0;background:var(--accent);transition:width .3s}' +
      '.np-foot{display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted)}' +
      '#aiOverlay.np-on .ai-spinner,#aiOverlay.np-on #aiOverlayText{display:none}';
    document.head.appendChild(s);
  }

  function build() {
    var ov = document.getElementById('aiOverlay');
    if (!ov) return null;
    css();
    if (!box) {
      box = document.createElement('div');
      box.className = 'np-box';
      box.innerHTML = '<ul class="np-list"></ul><div class="np-bar"><i></i></div><div class="np-foot"><span class="np-sub"></span><span class="np-time">0s</span></div>';
      ov.insertBefore(box, ov.firstChild);
    }
    return ov;
  }

  function render() {
    if (!cur || !box) return;
    var ul = box.querySelector('.np-list');
    ul.innerHTML = '';
    cur.plan.forEach(function (st, i) {
      var li = document.createElement('li');
      li.className = 'np-item' + (i < cur.idx ? ' ok' : i === cur.idx ? ' now' : '');
      li.innerHTML = '<span class="np-dot">' + (i < cur.idx ? '✓' : '') + '</span><span></span>';
      li.lastChild.textContent = st[1];
      ul.appendChild(li);
    });
    var pct = Math.round(100 * (cur.idx + (cur.done ? 1 : 0.35)) / cur.plan.length);
    box.querySelector('.np-bar>i').style.width = Math.min(100, pct) + '%';
    box.querySelector('.np-sub').textContent = cur.sub || '';
  }

  function tick() {
    if (!cur || !box) return;
    box.querySelector('.np-time').textContent = ((performance.now() - cur.t0) / 1000).toFixed(0) + 's';
  }

  function yieldPaint() {
    return new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); });
  }

  function begin(target) {
    if (!P.on || !PLANS[target]) return false;
    var ov = build();
    if (!ov) return false;
    if (cur) end(true);
    cur = { target: target, plan: PLANS[target], idx: 0, t0: performance.now(), inflight: 0, lastAct: performance.now(), sub: '' };
    cur.timer = setInterval(function () {
      tick();
      if (cur && performance.now() - cur.t0 > P.maxMs) end(true);
    }, 500);
    var sub = document.getElementById('aiOverlaySub');
    if (sub) sub.style.display = 'none';
    ov.classList.add('np-on');
    ov.classList.remove('hidden');
    render(); tick();
    return true;
  }

  function step(key, sub) {
    if (!cur) return;
    var i = cur.plan.findIndex(function (s) { return s[0] === key; });
    if (i > cur.idx) cur.idx = i;
    if (sub !== undefined) cur.sub = sub;
    cur.lastAct = performance.now();
    render();
  }

  function end(force) {
    if (!cur) return;
    var c = cur;
    function close() {
      if (cur !== c) return;
      clearInterval(c.timer);
      cur = null;
      var ov = document.getElementById('aiOverlay');
      if (ov) { ov.classList.remove('np-on'); ov.classList.add('hidden'); }
      var sub = document.getElementById('aiOverlaySub');
      if (sub) sub.style.display = '';
    }
    if (force) return close();
    c.done = true; c.idx = c.plan.length - 1; c.sub = L('완료', 'Done');
    render();
    setTimeout(close, Math.max(150, P.minShowMs - (performance.now() - c.t0)));
  }

  // 남은 예약 작업(setTimeout으로 미뤄진 3D·스펙 적용)이 끝나고 잠잠해지면 닫음
  function settle() {
    if (!cur) return;
    var c = cur;
    (function wait() {
      if (cur !== c) return;
      if (c.inflight > 0 || performance.now() - c.lastAct < P.settleMs) return setTimeout(wait, 80);
      end(false);
    })();
  }

  // ── 기존 함수 감싸기 ──
  var _showAI = W.showAI, _hideAI = W.hideAI;
  if (typeof _showAI === 'function') W.showAI = function (t, s) {
    if (!cur) return _showAI.apply(this, arguments);
    var txt = String(t || '');
    if (/모델|model/i.test(txt)) step('model', txt);
    else if (/머리카락|hair/i.test(txt)) step('hair', txt + (s ? ' · ' + s : ''));
    else { cur.sub = txt; cur.lastAct = performance.now(); render(); }
  };
  if (typeof _hideAI === 'function') W.hideAI = function () {
    if (!cur) return _hideAI.apply(this, arguments);
  };

  function wrapDeferred(name, key) {
    var orig = W[name];
    if (typeof orig !== 'function') return;
    W[name] = function () {
      if (!cur) return orig.apply(this, arguments);
      var self = this, args = arguments, c = cur;
      step(key);
      c.inflight++;
      // 한 프레임 양보 → 단계가 그려진 뒤 무거운 작업 시작
      return yieldPaint().then(function () { return orig.apply(self, args); })
        .finally(function () { c.inflight--; c.lastAct = performance.now(); if (cur === c && key === 'apply') step('render'); });
    };
  }

  var _run = W.runStyleAnalysisPipeline;
  if (typeof _run === 'function') W.runStyleAnalysisPipeline = function () {
    if (!cur) return _run.apply(this, arguments);
    var c = cur, self = this, args = arguments;
    c.inflight++;
    step('model');
    return yieldPaint().then(function () { return _run.apply(self, args); })
      .finally(function () { c.inflight--; if (cur === c) step('screen'); });
  };

  wrapDeferred('setupModel3DScreen', 'head');
  wrapDeferred('applyStyleSpecAndRender', 'apply');

  var _nav = W.navTo;
  if (typeof _nav === 'function') W.navTo = async function (target) {
    var t = target === 'result' ? 'model3d' : target;
    var mine = !cur && t !== (typeof currentScreen !== 'undefined' ? currentScreen : null) && begin(t);
    if (!mine) return _nav.apply(this, arguments);
    await yieldPaint();
    try {
      var r = await _nav.apply(this, arguments);
      if (cur) step(t === 'style' ? 'screen' : t === 'adjust' ? 'screen' : 'head');
      settle();
      return r;
    } catch (e) { end(true); throw e; }
  };

  P.begin = begin; P.step = step; P.end = end;
  console.log('[넘어가기 과정] 설치 — 사진 분석·스타일 적용 단계를 표시합니다 · 끄기 NAV_PROGRESS.on=false');
  return P;
})();
