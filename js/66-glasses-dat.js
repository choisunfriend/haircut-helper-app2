/* (2026-12-15) DAT 글래스로 보기 — Meta Ray-Ban Display 화면에 시착 그림을 띄움
   · 네이티브 플러그인(plugins/stylepeek-dat, JS 이름 StylepeekDat)이 있을 때만 동작. 웹에서는 아무것도 안 함.
   · 그림은 폰 → 글래스로 직접(Bluetooth). 서버에 올리지 않음. 영상은 없음(DAT 영상은 https 주소만 받기 때문).
   · 63 의 AGENT_RESULT.frames 로 각도별 그림 4장(정면·45°·옆·뒤, 400×600)을 만들어 보냄.
     헤어만 바뀐 에이전트 링크면 65 가 흉상으로 확대, 아니면 전신을 꽉 차게.
   · 글래스를 탭하면 다음 각도로 넘어감(플러그인이 처리).
   · 3D 화면에 "글래스로 보기" 버튼. 등록이 안 됐으면 먼저 Meta AI 앱으로 보내 등록.
   · 글래스 없이 시험: "글래스로 보기" 버튼을 길게(0.8초) 누르면 가짜 글래스 켜기/끄기(다음 실행에도 유지).
     주소에 ?datmock, 또는 콘솔에서 GLASSES_DAT.mock(true) 도 됨
     → Meta 의 가짜 Display 글래스 + 오른쪽 아래 미리보기(앱 안 주소에는 ?를 붙이기 어려워 localStorage 도 받음)
   · 끄기: GLASSES_DAT.on=false */
var GLASSES_DAT = (function () {
  'use strict';
  var cfg = window.GLASSES_DAT || {};
  var G = {
    on: cfg.on !== false,
    angles: cfg.angles || [0, Math.PI / 4, Math.PI / 2, Math.PI],
    available: false,
    status: null,
    busy: false,
    mockOn: false,
    last: null
  };

  function plugin() {
    try {
      var C = window.Capacitor;
      if (C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.StylepeekDat) return C.Plugins.StylepeekDat;
    } catch (e) {}
    return null;
  }
  function en() { try { return typeof uiLang !== 'undefined' && uiLang === 'en'; } catch (e) { return false; } }
  function L(ko, e) { return en() ? e : ko; }
  function toast(t) {
    try { if (typeof bodyToast === 'function') return bodyToast(t); if (typeof showToast === 'function') return showToast(t); } catch (e) {}
  }
  function toB64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { rej(r.error); };
      r.readAsDataURL(blob);
    });
  }
  function on3D() { try { return typeof currentScreen !== 'undefined' && currentScreen === 'model3d'; } catch (e) { return false; } }

  // 3D 화면에서 각도별 그림을 만들어 글래스로
  G.send = async function () {
    var P = plugin();
    if (!G.on || !P) return null;
    if (G.busy) return null;
    if (!on3D()) { toast(L('3D 화면에서 보낼 수 있어요', 'Open the 3D view first')); return null; }
    var R = window.AGENT_RESULT;
    if (!R || typeof R.frames !== 'function') { console.warn('[DAT 글래스] AGENT_RESULT.frames 가 없음'); return null; }
    G.busy = true; paint();
    var t0 = performance.now(), out = { sent: false };
    try {
      var st = await P.getStatus();
      G.status = st;
      if (st.registration !== 'registered') {
        toast(L('Meta AI 앱에서 Stylepeek 연결을 허용해 주세요', 'Allow Stylepeek in the Meta AI app'));
        await P.register();
        out.why = 'registration';
        return (G.last = out);
      }
      toast(L('글래스로 보내는 중…', 'Sending to your glasses…'));
      var fr = await R.frames('glasses', G.angles);
      if (!fr || !fr.blobs || !fr.blobs.length) throw new Error('그림을 만들지 못함');
      var imgs = [];
      for (var i = 0; i < fr.blobs.length; i++) if (fr.blobs[i]) imgs.push(await toB64(fr.blobs[i]));
      out.size = { w: fr.w, h: fr.h };
      out.count = imgs.length;
      out.kb = Math.round(imgs.reduce(function (a, s) { return a + s.length * 0.75; }, 0) / 1024);
      G.status = await P.show({ images: imgs, index: 0 });
      out.sent = true;
      out.ms = Math.round(performance.now() - t0);
      toast(L('글래스에 띄웠어요 — 탭하면 다른 각도', 'On your glasses — tap for other angles'));
      console.log('[DAT 글래스] 그림 ' + out.count + '장 · ' + out.size.w + '×' + out.size.h + ' · ' + out.kb + 'KB · ' + out.ms + 'ms (서버 거치지 않음)');
    } catch (e) {
      out.error = String((e && e.message) || e);
      console.warn('[DAT 글래스] 실패', e);
      toast(L('글래스로 보내지 못했어요', "Couldn't send to your glasses"));
    } finally {
      G.busy = false; paint();
    }
    return (G.last = out);
  };

  // ---- 3D 화면 버튼 ----
  var btn = null;
  function paint() {
    if (!btn) return;
    btn.style.display = G.on && G.available && on3D() ? 'block' : 'none';
    btn.disabled = G.busy;
    btn.style.opacity = G.busy ? '.6' : '1';
    btn.textContent = G.busy ? L('보내는 중…', 'Sending…') : L('👓 글래스로 보기', '👓 View on glasses');
  }
  function makeButton() {
    if (btn) return;
    btn = document.createElement('button');
    btn.id = 'glassesDatBtn';
    btn.type = 'button';
    btn.style.cssText = 'position:fixed;left:12px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:9000;display:none;' +
      'border:0;border-radius:22px;padding:10px 16px;font:600 13px system-ui,sans-serif;' +
      'background:rgba(34,28,22,.92);color:#f3eadf;box-shadow:0 6px 18px rgba(0,0,0,.25)';
    // 짧게 누르면 보내기, 길게(0.8초) 누르면 가짜 글래스(Mock Device Kit) 켜기/끄기 — 폰에서 콘솔 없이 시험용
    var timer = 0, longFired = false;
    function down() {
      longFired = false;
      clearTimeout(timer);
      timer = setTimeout(async function () {
        longFired = true;
        var turnOn = !G.mockOn;
        try {
          await G.mock(turnOn);
          toast(turnOn ? L('시험용 가짜 글래스를 켰어요 — 오른쪽 아래가 글래스 화면', 'Test glasses on — bottom right shows the glasses view')
                       : L('시험용 가짜 글래스를 껐어요', 'Test glasses off'));
        } catch (e) { toast(L('가짜 글래스를 바꾸지 못했어요', "Couldn't switch test glasses")); }
      }, 800);
    }
    function up() { clearTimeout(timer); }
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    btn.style.webkitUserSelect = btn.style.userSelect = 'none';
    btn.style.webkitTouchCallout = 'none';
    btn.onclick = function () { if (longFired) { longFired = false; return; } G.send(); };
    document.body.appendChild(btn);
    setInterval(paint, 1000); // 화면 바뀜 따라 보이기/숨기기
    paint();
  }

  async function boot() {
    var P = plugin();
    if (!P) return; // 웹·플러그인 없음
    G.available = true;
    try {
      P.addListener('statusChange', function (s) { G.status = s; });
      var mock = /[?&]datmock\b/.test(location.search);
      try { mock = mock || localStorage.getItem('datmock') === '1'; } catch (e) {}
      if (mock) {
        await P.enableMock({ preview: true });
        G.mockOn = true;
        console.log('[DAT 글래스] 가짜 Meta Ray-Ban Display 사용(?datmock)');
      }
      G.status = await P.getStatus();
    } catch (e) { console.warn('[DAT 글래스] 상태 확인 실패', e); }
    makeButton();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);

  // 가짜 글래스 켜기/끄기(다음 실행부터 유지). 켤 때는 바로 적용
  G.mock = async function (onOff) {
    try { localStorage.setItem('datmock', onOff ? '1' : '0'); } catch (e) {}
    var P = plugin(); if (!P) return null;
    G.status = onOff ? await P.enableMock({ preview: true }) : await P.disableMock();
    G.mockOn = !!onOff;
    return G.status;
  };

  G._plugin = plugin; // 테스트용
  return G;
})();
