/* (2026-12-15) 에이전트 결과 — 헤어만 바뀌면 흉상으로 확대
   · 에이전트 링크(?from=agent)에 옷(outfits/product)이 없고 헤어(hair/style)만 있으면,
     63 의 AGENT_RESULT.capture 가 그림·영상을 찍는 동안만 3D 카메라를 상반신(머리~가슴)으로 확대한다.
   · 옷이 있거나 옷+헤어면 손대지 않음(원래처럼 전신).
   · 카메라를 옮기지 않고 setViewOffset 으로 화면 일부만 크게 그림 → 해상도 손실 없음, 회전 조작과 안 부딪힘. 끝나면 원래대로 되돌림.
   · 61 이 주소의 파라미터를 지우기 전에 읽어야 하므로 index.html 에서 61 보다 먼저 불러온다.
   · 끄기: AGENT_BUST.on=false */
var AGENT_BUST = (function () {
  'use strict';
  var cfg = window.AGENT_BUST || {};
  var B = {
    on: cfg.on !== false,
    // 몸 전체 높이(머리카락 꼭대기~발) 중 위쪽 몇 %를 보여 줄지 — 머리·어깨·가슴 위쪽
    bust: typeof cfg.bust === 'number' ? cfg.bust : 0.36,
    // 머리카락 위 여백(흉상 높이 대비)
    top: typeof cfg.top === 'number' ? cfg.top : 0.06,
    hairOnly: false,
    last: null
  };

  var ID = /^[A-Za-z0-9_-]{1,80}$/;
  function list(v) {
    return String(v || '').split(',').map(function (s) { return s.trim(); })
      .filter(function (s) { return ID.test(s); }).slice(0, 3);
  }
  try {
    var q = new URLSearchParams(location.search);
    if (q.get('from') === 'agent') {
      var outfits = list(q.get('outfits') || q.get('product'));
      var hair = list(q.get('hair') || q.get('style'));
      B.hairOnly = !outfits.length && hair.length > 0;
    }
  } catch (e) {}

  // headGroup 안의 보이는 메시만으로 세계 좌표 상자를 만든다(숨은 보조 객체 제외)
  function visibleBox(root) {
    var box = new THREE.Box3(), part = new THREE.Box3(), any = false;
    root.updateMatrixWorld(true);
    root.traverse(function (o) {
      if (!o.isMesh || !o.geometry) return;
      for (var p = o; p; p = p.parent) if (p.visible === false) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      box.union(part); any = true;
    });
    return any ? box : null;
  }

  // 화면(그림 버퍼) 기준으로 흉상 영역을 구한다 — 없으면 null(확대하지 않음)
  function bustRect(m) {
    var cam = m.camera, cv = m.renderer.domElement, W = cv.width, H = cv.height;
    if (!W || !H) return null;
    var box = visibleBox(m.headGroup);
    if (!box || box.isEmpty()) return null;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, v = new THREE.Vector3();
    for (var i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
      var x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    var bodyH = maxY - minY;
    if (!(bodyH > 0)) return null;
    var h = bodyH * B.bust * (1 + B.top);
    if (h >= H * 0.95) return null; // 이미 충분히 크게 보임(머리만 있는 경우 등)
    var w = h * (W / H), cx = (minX + maxX) / 2;
    return { W: W, H: H, x: cx - w / 2, y: minY - bodyH * B.bust * B.top, w: w, h: h };
  }

  function wrap() {
    var R = window.AGENT_RESULT;
    if (!R || typeof R.capture !== 'function' || R.capture.__bust) return;
    var orig = R.capture;
    R.capture = async function (job) {
      var m = null, cam = null, prev = null, zoomed = false;
      try {
        if (B.on && B.hairOnly && typeof THREE !== 'undefined' && typeof model3D !== 'undefined' &&
            model3D && model3D.camera && model3D.renderer && model3D.headGroup) {
          m = model3D; cam = m.camera;
          var r = bustRect(m);
          if (r) {
            prev = cam.view && cam.view.enabled ? Object.assign({}, cam.view) : null;
            cam.setViewOffset(r.W, r.H, r.x, r.y, r.w, r.h);
            zoomed = true;
            B.last = { rect: r };
            console.log('[에이전트 흉상] 헤어만 바뀜 → 상반신으로 확대 ' + Math.round(r.w) + '×' + Math.round(r.h) + ' / ' + r.W + '×' + r.H);
          }
        }
      } catch (e) { console.warn('[에이전트 흉상] 확대 실패 — 전신으로 보냄', e); zoomed = false; }
      try {
        return await orig.apply(this, arguments);
      } finally {
        if (zoomed && cam) {
          try {
            if (prev) cam.setViewOffset(prev.fullWidth, prev.fullHeight, prev.offsetX, prev.offsetY, prev.width, prev.height);
            else cam.clearViewOffset();
            if (typeof GPU_DIET !== 'undefined' && GPU_DIET.markDirty) GPU_DIET.markDirty();
          } catch (e2) {}
        }
      }
    };
    R.capture.__bust = true;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wrap);
  else setTimeout(wrap, 0);

  B._bustRect = bustRect; // 테스트용
  return B;
})();
