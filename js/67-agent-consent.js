// ============================================================================
// (2026-12-17) AI 에이전트로 보내기 전 동의 — App Store 가이드라인 1.2 / 5.1.1
//
//   보내는 것: 3D 렌더 캡처 한 장(두상 타원 + 머리카락 렌더링). 촬영한 사진 원본은 보내지 않습니다.
//   저장: 서버에 저장하지 않습니다. 결과는 요청한 사용자에게만 돌아갑니다.
//
// 쓰는 법 — 에이전트로 보내는 코드 바로 앞에서:
//     if (!(await window.agentConsent())) return      // 아니요를 누르면 보내지 않음
//     ...캡처 보내기...
//
//   · "다시 묻지 않기"를 켜면 이 기기에 기억합니다(localStorage). 설정에서 끄려면 agentConsent.reset()
//   · 이미 window.sendToAgent(…) 함수가 있으면 자동으로 감싸서 매번 동의를 먼저 받습니다.
//   · 렌더링·3D 엔진·촬영 경로는 건드리지 않습니다.
// ============================================================================
(function () {
  'use strict'
  var KEY = 'stylepeek.agentConsent.v1'

  function en() { try { return typeof uiLang !== 'undefined' && uiLang === 'en' } catch (e) { return false } }
  function T(ko, eng) { return en() ? eng : ko }
  function remembered() { try { return localStorage.getItem(KEY) === 'yes' } catch (e) { return false } }
  function remember() { try { localStorage.setItem(KEY, 'yes') } catch (e) {} }

  var open = null   // 이미 떠 있으면 같은 약속을 돌려줌

  function ask(opts) {
    opts = opts || {}
    if (!opts.force && remembered()) return Promise.resolve(true)
    if (open) return open
    open = new Promise(function (resolve) {
      var wrap = document.createElement('div')
      wrap.setAttribute('role', 'dialog')
      wrap.setAttribute('aria-modal', 'true')
      wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;' +
        'background:rgba(20,18,16,0.45);padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom));font-family:inherit'
      var card = document.createElement('div')
      card.style.cssText = 'width:100%;max-width:420px;background:var(--card,#fff);color:var(--fg,#302D29);border-radius:16px;' +
        'padding:20px;box-shadow:0 10px 40px rgba(0,0,0,0.25);line-height:1.45'

      var h = document.createElement('h2')
      h.style.cssText = 'margin:0 0 10px;font-size:17px;font-weight:700'
      h.textContent = T('AI 에이전트에게 보낼까요?', 'Send to the AI agent?')

      var ul = document.createElement('ul')
      ul.style.cssText = 'margin:0 0 12px;padding-left:18px;font-size:14px'
      ;[
        T('보내는 것: 지금 화면의 3D 미리보기 이미지 1장', 'What is sent: one image of the 3D preview on screen'),
        T('촬영한 사진 원본은 보내지 않아요', 'Your original photos are never sent'),
        T('서버에 저장하지 않아요. 결과는 나에게만 보여요', 'Nothing is stored on our servers. Only you see the result'),
      ].forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.appendChild(li) })

      var lab = document.createElement('label')
      lab.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:14px;cursor:pointer'
      var cb = document.createElement('input'); cb.type = 'checkbox'
      lab.appendChild(cb); lab.appendChild(document.createTextNode(T('다음부터 묻지 않기', "Don't ask again")))

      var row = document.createElement('div')
      row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end'
      function btn(txt, primary) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = txt
        b.style.cssText = 'padding:10px 16px;border-radius:999px;font:600 14px/1.2 inherit;cursor:pointer;' +
          (primary ? 'border:none;background:var(--btn,#302D29);color:var(--on-btn,#fff)' : 'border:1px solid rgba(0,0,0,0.15);background:transparent;color:inherit')
        return b
      }
      var no = btn(T('보내지 않기', "Don't send"), false)
      var yes = btn(T('보내기', 'Send'), true)
      row.appendChild(no); row.appendChild(yes)

      card.appendChild(h); card.appendChild(ul); card.appendChild(lab); card.appendChild(row)
      wrap.appendChild(card)

      function done(ok) {
        if (ok && cb.checked) remember()
        try { wrap.remove() } catch (e) {}
        document.removeEventListener('keydown', onKey)
        open = null
        if (!ok && typeof bodyToast === 'function') bodyToast(T('보내지 않았어요', 'Nothing was sent'))
        resolve(ok)
      }
      function onKey(e) { if (e.key === 'Escape') done(false) }
      no.onclick = function () { done(false) }
      yes.onclick = function () { done(true) }
      wrap.addEventListener('click', function (e) { if (e.target === wrap) done(false) })
      document.addEventListener('keydown', onKey)
      document.body.appendChild(wrap)
      yes.focus()
    })
    return open
  }

  ask.reset = function () { try { localStorage.removeItem(KEY) } catch (e) {} }
  window.agentConsent = ask

  // 이미 있는 보내기 함수가 있으면 감싸 둠(나중에 정의돼도 잡도록 잠깐 기다림)
  function wrapSender() {
    var f = window.sendToAgent
    if (typeof f !== 'function' || f.__consent) return !!f
    var wrapped = async function () {
      if (!(await ask())) return null
      return f.apply(this, arguments)
    }
    wrapped.__consent = true
    window.sendToAgent = wrapped
    return true
  }
  if (!wrapSender()) {
    var n = 0, t = setInterval(function () { if (wrapSender() || ++n > 60) clearInterval(t) }, 500)
  }
})()
