/* =====================================================================
   TEI WORKSPACE LAYER  v1.0  (2026-12-03)
   기존 기능을 변경하지 않고 "감싸기(wrap)" 방식으로만 확장합니다.
   - 탭 전환 진행바 + 콘텐츠 등장 모션 (switchTab / loadHTML / switchAdminTab 래핑)
   - Ctrl/⌘+K 커맨드 팔레트 (기존 메뉴 버튼을 그대로 click() 호출)
   - Alt+1~9 메뉴 단축키, Firebase 실시간 연결 상태, 자카르타 시계
   - 넘치는 표 자동 가로 스크롤 래핑, 모바일 FAB(검색/맨 위로)
   - 글자 크기 조절(접근성), 전체화면, 연결 끊김/복구 토스트
   중복 로드(프래그먼트 내 재실행) 시 자동으로 무시됩니다.
   ===================================================================== */
(function () {
  'use strict';
  if (window.__TEI_WS__) return;
  window.__TEI_WS__ = { version: '1.0.1' };

  var d = document, w = window;
  var reduceMotion = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  /* ---------- fonts (non-blocking) ---------- */
  function loadFonts() {
    if (d.getElementById('ws-fonts')) return;
    var pc = d.createElement('link'); pc.rel = 'preconnect'; pc.href = 'https://fonts.gstatic.com'; pc.crossOrigin = '';
    var l = d.createElement('link'); l.id = 'ws-fonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap';
    d.head.appendChild(pc); d.head.appendChild(l);
  }

  /* ---------- helpers ---------- */
  function el(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function splitIcon(text) {
    var t = clean(text);
    var m = t.match(/^((?:\p{Extended_Pictographic}|️|‍)+)\s*(.*)$/u);
    return m ? { icon: m[1], label: m[2] || t } : { icon: '•', label: t };
  }
  function jktNow() {
    try { if (typeof w.getJakartaDate === 'function') { var g = w.getJakartaDate(); if (g instanceof Date && !isNaN(g)) return g; } } catch (e) {}
    var n = new Date(); return new Date(n.getTime() + n.getTimezoneOffset() * 60000 + 7 * 3600000);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- stylesheet guard ----------
     CSS 로드가 실패/지연(캐시된 404, 배포 직후 등)되면 바·버튼이 스타일 없이
     텍스트로 노출되던 문제 방지: CSS 적용이 확인될 때까지 숨기고, 늦으면 재요청 */
  var CSS_V = '1.0.1', uiEls = [];
  function cssOk() { try { return getComputedStyle(d.documentElement).getPropertyValue('--ws-loaded').trim() === '1'; } catch (e) { return false; } }
  function hideUntilCss(e) { if (!cssOk()) { e.style.display = 'none'; uiEls.push(e); } return e; }
  function revealUi() { uiEls.forEach(function (e) { e.style.display = ''; }); uiEls = []; }
  function ensureCss() {
    if (cssOk()) return revealUi();
    var tries = 0, injected = false;
    var t = setInterval(function () {
      tries++;
      if (cssOk()) { clearInterval(t); revealUi(); return; }
      if (!injected && tries >= 5) {
        injected = true;
        var base = (d.querySelector('script[src*="tei-workspace.js"]') || {}).src || 'tei-workspace.js';
        var l = d.createElement('link'); l.rel = 'stylesheet'; l.id = 'ws-css-retry';
        l.href = base.replace(/tei-workspace\.js.*$/, 'tei-workspace.css') + '?v=' + CSS_V + '&r=' + Date.now();
        d.head.appendChild(l);
      }
      if (tries > 60) clearInterval(t); // ~18s 후 포기 (UI는 숨긴 채 유지, 기존 기능은 영향 없음)
    }, 300);
  }

  /* ---------- page mode ---------- */
  var mode = 'standalone', frame = null, scroller = null;
  function detect() {
    if (d.getElementById('contentFrame')) { mode = 'staff'; frame = d.getElementById('contentFrame'); scroller = frame.closest('main'); }
    else if (d.getElementById('adminContent')) { mode = 'admin'; frame = d.getElementById('adminContent'); scroller = d.getElementById('mainArea'); }
    else { mode = 'standalone'; frame = d.body; scroller = null; }
    d.body.classList.add('ws-' + mode);
    if (/user_guide/i.test(location.pathname) || d.querySelector('.page .header')) d.body.classList.add('ws-guide');
    w.__TEI_WS__.mode = mode;
  }

  /* ---------- toast ---------- */
  var toastBox;
  function toast(msg, kind, ms) {
    if (!toastBox) { toastBox = hideUntilCss(el('div', 'ws-toasts')); toastBox.setAttribute('role', 'status'); toastBox.setAttribute('aria-live', 'polite'); d.body.appendChild(toastBox); }
    var t = el('div', 'ws-toast', msg); if (kind) t.dataset.kind = kind;
    toastBox.appendChild(t);
    setTimeout(function () { t.classList.add('ws-out'); setTimeout(function () { t.remove(); }, 320); }, ms || 2600);
  }
  w.wsToast = toast;

  /* ---------- progress bar ---------- */
  var bar, barTimer, barVal = 0;
  function progressStart() {
    if (!bar) { bar = hideUntilCss(el('div')); bar.id = 'ws-progress'; d.body.appendChild(bar); }
    clearInterval(barTimer); barVal = .08;
    bar.classList.add('ws-on'); bar.style.transform = 'scaleX(' + barVal + ')';
    barTimer = setInterval(function () { barVal += (0.9 - barVal) * 0.12; bar.style.transform = 'scaleX(' + barVal.toFixed(3) + ')'; }, 180);
  }
  function progressDone() {
    if (!bar) return;
    clearInterval(barTimer); bar.style.transform = 'scaleX(1)';
    setTimeout(function () { bar.classList.remove('ws-on'); setTimeout(function () { if (!bar.classList.contains('ws-on')) bar.style.transform = 'scaleX(0)'; }, 320); }, 220);
  }

  /* ---------- content enter motion (WAAPI, leaves no inline styles) ---------- */
  function animateIn() {
    if (reduceMotion || !frame || !frame.animate) return;
    var kids = Array.prototype.slice.call(frame.children, 0, 14), i = 0;
    kids.forEach(function (k) {
      if (k.tagName === 'SCRIPT' || k.tagName === 'STYLE' || k.tagName === 'LINK') return;
      var cs = getComputedStyle(k);
      if (cs.position === 'fixed' || cs.position === 'absolute' || cs.display === 'none') return;
      k.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
        { duration: 460, delay: Math.min(i++, 8) * 45, easing: 'cubic-bezier(.22,1,.36,1)' });
    });
  }

  /* ---------- nav model (from existing buttons) ---------- */
  var navItems = [];
  function buildNav() {
    navItems = [];
    var btns = [];
    if (mode === 'staff') btns = d.querySelectorAll('#sbNav button[onclick]');
    else if (mode === 'admin') {
      btns = d.querySelectorAll('#mainAside button.tab-btn[onclick]');
      if (!btns.length) btns = Array.prototype.filter.call(d.querySelectorAll('button[onclick*="switchAdminTab"]'), function (b) { return !b.closest('.mobile-nav'); });
    }
    Array.prototype.forEach.call(btns, function (b) {
      var oc = b.getAttribute('onclick') || '';
      var key = (oc.match(/switch(?:Admin)?Tab\(\s*['"]([^'"]+)['"]/) || [])[1] || null;
      var icon, label;
      var ic = b.querySelector('.nk-icon'), tx = b.querySelector('.nk-text');
      if (ic || tx) { icon = clean(ic && ic.textContent) || '•'; label = clean(tx ? tx.textContent : b.textContent); }
      else { var s = splitIcon(b.textContent); icon = s.icon; label = s.label; }
      if (!label) return;
      navItems.push({ key: key, icon: icon, label: label, btn: b, external: !key });
    });
  }
  function navLabel(key) {
    for (var i = 0; i < navItems.length; i++) if (navItems[i].key === key) return navItems[i];
    return null;
  }

  /* ---------- command bar ---------- */
  var crumbTitle, crumbIco, netChips = [], clockEl, dateEl;
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  function buildBar() {
    if (mode === 'standalone' || !frame) return;
    var host = frame.parentElement; if (!host) return;
    var b = hideUntilCss(el('div', 'ws-bar'));
    b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Workspace');
    b.innerHTML =
      '<div class="ws-crumb" title="맨 위로">' +
        '<span class="ws-crumb-ico">🏠</span>' +
        '<span class="ws-crumb-txt"><span class="ws-crumb-path">TEI WORKSPACE · <b>' + (mode === 'admin' ? 'ADMIN' : 'STAFF') + '</b></span>' +
        '<span class="ws-crumb-title">Dashboard</span></span>' +
      '</div>' +
      '<button type="button" class="ws-search" aria-label="메뉴·기능 검색"><span>🔍</span><span>메뉴·기능 검색…</span><span class="ws-kbd">' + (isMac ? '⌘' : 'Ctrl') + ' K</span></button>' +
      '<div class="ws-meta">' +
        '<span class="ws-chip ws-net" data-state="wait" title="실시간 DB 연결 상태"><span class="ws-dot"></span><span class="ws-net-txt">SYNC</span></span>' +
        '<span class="ws-chip ws-date"><small>DATE</small><span class="ws-date-v">--</span></span>' +
        '<span class="ws-chip"><small>JKT</small><span class="ws-clock">--:--:--</span></span>' +
        '<button type="button" class="ws-icon-btn ws-fs" title="전체화면 (F11)" aria-label="전체화면">⛶</button>' +
      '</div>';
    host.insertBefore(b, frame);
    crumbTitle = b.querySelector('.ws-crumb-title'); crumbIco = b.querySelector('.ws-crumb-ico');
    clockEl = b.querySelector('.ws-clock'); dateEl = b.querySelector('.ws-date-v');
    netChips.push(b.querySelector('.ws-net'));
    b.querySelector('.ws-search').addEventListener('click', openPalette);
    b.querySelector('.ws-crumb').addEventListener('click', scrollTop);
    b.querySelector('.ws-fs').addEventListener('click', toggleFullscreen);
  }
  function setCrumb(key) {
    if (!crumbTitle) return;
    var n = navLabel(key);
    var label = n ? n.label : (key === 'all' ? 'All Attendance' : (key || 'Dashboard'));
    crumbTitle.textContent = label.replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    if (crumbIco) crumbIco.textContent = n ? n.icon : '📄';
    try { d.title = d.title.replace(/\s+·\s+.*$/, '') + ' · ' + label; } catch (e) {}
  }

  /* ---------- clock (1s, paused when hidden) ---------- */
  var DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  function tick() {
    if (d.hidden || !clockEl) return;
    var t = jktNow();
    clockEl.textContent = pad(t.getHours()) + ':' + pad(t.getMinutes()) + ':' + pad(t.getSeconds());
    if (dateEl) dateEl.textContent = t.getFullYear() + '.' + pad(t.getMonth() + 1) + '.' + pad(t.getDate()) + ' ' + DOW[t.getDay()];
  }

  /* ---------- network / firebase connection ---------- */
  var lastNet = null;
  function setNet(state) {
    netChips.forEach(function (c) {
      if (!c) return; c.dataset.state = state;
      var t = c.querySelector('.ws-net-txt'); if (t) t.textContent = state === 'on' ? 'LIVE' : state === 'off' ? 'OFFLINE' : 'SYNC';
      c.title = state === 'on' ? '실시간 DB 연결됨' : state === 'off' ? '연결 끊김 — 변경사항은 재연결 시 동기화됩니다' : '연결 확인 중';
    });
    if (lastNet && lastNet !== state) {
      if (state === 'off') toast('⚠️ 실시간 연결이 끊어졌습니다. 재연결을 시도합니다…', 'bad', 3600);
      else if (state === 'on' && lastNet === 'off') toast('✅ 실시간 연결이 복구되었습니다.', 'ok');
    }
    lastNet = state;
  }
  function watchNet() {
    var fbOk = false;
    try {
      if (w.firebase && firebase.apps && firebase.apps.length && firebase.database) {
        var first = true;
        firebase.database().ref('.info/connected').on('value', function (s) {
          var on = !!s.val();
          if (first && !on) { first = false; setTimeout(function () { if (lastNet !== 'on') setNet('wait'); }, 0); return; }
          first = false; setNet(on ? 'on' : 'off');
        });
        fbOk = true;
      }
    } catch (e) { fbOk = false; }
    if (!fbOk) setNet(navigator.onLine ? 'on' : 'off');
    w.addEventListener('offline', function () { setNet('off'); });
    w.addEventListener('online', function () { if (!fbOk) setNet('on'); });
  }

  /* ---------- wrap existing navigation functions ---------- */
  function wrapNav() {
    if (mode === 'staff') {
      if (typeof w.switchTab === 'function' && !w.switchTab.__ws) {
        var oSwitch = w.switchTab;
        w.switchTab = function (t) { try { setCrumb(t); } catch (e) {} return oSwitch.apply(this, arguments); };
        w.switchTab.__ws = true;
      }
      if (typeof w.loadHTML === 'function' && !w.loadHTML.__ws) {
        var oLoad = w.loadHTML;
        w.loadHTML = function () {
          progressStart();
          var r;
          try { r = oLoad.apply(this, arguments); } catch (e) { progressDone(); throw e; }
          Promise.resolve(r).then(function () { setTimeout(function () { progressDone(); animateIn(); afterContent(); }, 90); }, function () { progressDone(); });
          return r;
        };
        w.loadHTML.__ws = true;
      }
      var cur = d.body.dataset.activeTab; if (cur) setCrumb(cur);
    } else if (mode === 'admin') {
      if (typeof w.switchAdminTab === 'function' && !w.switchAdminTab.__ws) {
        var oAdm = w.switchAdminTab;
        w.switchAdminTab = function (tab) {
          try { setCrumb(tab); } catch (e) {}
          progressStart();
          var r;
          try { r = oAdm.apply(this, arguments); } catch (e) { progressDone(); throw e; }
          Promise.resolve(r).then(function () { setTimeout(function () { progressDone(); animateIn(); afterContent(); }, 60); }, function () { progressDone(); });
          return r;
        };
        w.switchAdminTab.__ws = true;
      }
      var act = d.querySelector('#mainAside .tab-btn.tab-active') || d.querySelector('.tab-btn.tab-active[id^="btn-"]');
      if (act && act.id) setCrumb(act.id.replace(/^btn-/, ''));
    }
  }

  /* ---------- responsive tables ---------- */
  function fitTables() {
    if (!frame) return;
    var tables = frame.querySelectorAll('table');
    Array.prototype.forEach.call(tables, function (t) {
      var p = t.parentElement;
      if (!p || p.classList.contains('ws-scroll-x') || t.closest('.ws-scroll-x')) return;
      if (t.offsetParent === null) return; // hidden
      var pcs = getComputedStyle(p);
      if (pcs.overflowX !== 'visible' || pcs.display === 'contents') return;
      if (t.offsetWidth <= p.clientWidth + 4) return;
      var wrap = el('div', 'ws-scroll-x');
      p.insertBefore(wrap, t); wrap.appendChild(t);
      edgeState(wrap);
      wrap.addEventListener('scroll', function () { edgeState(wrap); }, { passive: true });
    });
  }
  function edgeState(wrap) {
    var max = wrap.scrollWidth - wrap.clientWidth;
    wrap.classList.toggle('ws-at-start', wrap.scrollLeft <= 2);
    wrap.classList.toggle('ws-at-end', wrap.scrollLeft >= max - 2);
  }
  var fitT;
  function afterContent() { clearTimeout(fitT); fitT = setTimeout(fitTables, 250); }

  function observeContent() {
    if (!frame || !w.MutationObserver) return;
    var mo = new MutationObserver(function () { afterContent(); });
    mo.observe(frame, { childList: true, subtree: true });
    w.addEventListener('resize', afterContent, { passive: true });
  }

  /* ---------- scroll / fab ---------- */
  var fab;
  function scrollEl() { return scroller || d.scrollingElement || d.documentElement; }
  function scrollTop() { var s = scrollEl(); try { s.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) { s.scrollTop = 0; } }
  function buildFab() {
    fab = hideUntilCss(el('div', 'ws-fab'));
    fab.innerHTML =
      '<button type="button" class="ws-top" aria-label="맨 위로">⬆️</button>' +
      '<button type="button" class="ws-find" aria-label="메뉴·기능 검색">🔍' + (mode !== 'standalone' ? '<span class="ws-dot"></span>' : '') + '</button>';
    d.body.appendChild(fab);
    fab.querySelector('.ws-top').addEventListener('click', scrollTop);
    fab.querySelector('.ws-find').addEventListener('click', openPalette);
    if (mode !== 'standalone') { var f = fab.querySelector('.ws-find'); f.classList.add('ws-net'); netChips.push(f); }
    var target = scroller || w, ticking = false;
    target.addEventListener('scroll', function () {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var s = scrollEl(), y = s.scrollTop;
        fab.classList.toggle('ws-scrolled', y > 400);
        if (mode === 'standalone' && bar) {
          var max = s.scrollHeight - s.clientHeight;
          if (max > 200) { bar.classList.add('ws-read'); bar.style.transform = 'scaleX(' + Math.min(1, y / max).toFixed(4) + ')'; }
        }
      });
    }, { passive: true });
    if (mode === 'standalone' && !bar) { bar = hideUntilCss(el('div')); bar.id = 'ws-progress'; d.body.appendChild(bar); }
  }

  /* ---------- fullscreen / font scale ---------- */
  function toggleFullscreen() {
    try {
      if (!d.fullscreenElement) (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen).call(d.documentElement);
      else (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    } catch (e) { toast('이 브라우저는 전체화면을 지원하지 않습니다.'); }
  }
  var SCALES = [100, 106.25, 112.5, 118.75];
  function applyScale(i) {
    i = Math.max(0, Math.min(SCALES.length - 1, i | 0));
    d.documentElement.style.fontSize = SCALES[i] === 100 ? '' : SCALES[i] + '%';
    LS.set('tei-ws-scale', String(i)); return i;
  }
  function curScale() { return parseInt(LS.get('tei-ws-scale') || '0', 10) || 0; }

  /* ---------- command palette ---------- */
  var pal, palInput, palList, palItems = [], palSel = 0, lastFocus = null;
  function actions() {
    var a = [];
    navItems.forEach(function (n, i) {
      a.push({ group: '메뉴 이동', icon: n.icon, label: n.label, sub: i < 9 ? 'Alt+' + (i + 1) : '', run: function () { n.btn.click(); } });
    });
    if (mode === 'staff') {
      a.push({ group: '메뉴 이동', icon: '👥', label: 'All Attendance', sub: '전체 출근 현황', run: function () { w.switchTab('all'); } });
    }
    if (mode === 'standalone') {
      Array.prototype.forEach.call(d.querySelectorAll('h1, h2, h3, .section-title, .item-title'), function (h) {
        var t = clean(h.textContent); if (!t || t.length > 80 || h.closest('.ws-palette-backdrop')) return;
        a.push({ group: '이 페이지', icon: h.tagName === 'H1' ? '📘' : '📑', label: t, run: function () { h.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); } });
      });
      if (d.body.classList.contains('ws-guide')) a.push({ group: '작업', icon: '🖨️', label: '인쇄 / PDF 저장', sub: 'Ctrl+P', run: function () { w.print(); } });
    }
    a.push({ group: '작업', icon: '⬆️', label: '맨 위로 이동', run: scrollTop });
    if (mode !== 'standalone') a.push({ group: '작업', icon: '🔄', label: '현재 화면 새로고침', sub: '데이터 다시 불러오기', run: reloadCurrent });
    a.push({ group: '작업', icon: '⛶', label: '전체화면 전환', run: toggleFullscreen });
    var collapse = d.getElementById('sidebarCollapseBtn') || d.getElementById('sidebarToggleTab');
    if (collapse) a.push({ group: '작업', icon: '📐', label: '사이드바 접기 / 펼치기', run: function () { collapse.click(); } });
    a.push({ group: '보기', icon: '🔠', label: '글자 크게', sub: 'Ctrl+Alt+=', run: function () { var i = applyScale(curScale() + 1); toast('글자 크기 ' + SCALES[i] + '%'); } });
    a.push({ group: '보기', icon: '🔡', label: '글자 작게', sub: 'Ctrl+Alt+-', run: function () { var i = applyScale(curScale() - 1); toast('글자 크기 ' + SCALES[i] + '%'); } });
    a.push({ group: '보기', icon: '↺', label: '글자 크기 기본값', run: function () { applyScale(0); toast('글자 크기 100%'); } });
    if (mode === 'staff' && typeof w.logout === 'function') a.push({ group: '계정', icon: '🚪', label: '로그아웃', run: function () { w.logout(); } });
    if (mode === 'admin' && typeof w.adminLogout === 'function') a.push({ group: '계정', icon: '🚪', label: '로그아웃', run: function () { w.adminLogout(); } });
    return a;
  }
  function reloadCurrent() {
    if (mode === 'staff') { w.switchTab(d.body.dataset.activeTab || 'dash'); }
    else if (mode === 'admin') {
      var act = d.querySelector('#mainAside .tab-btn.tab-active') || d.querySelector('.tab-btn.tab-active[id^="btn-"]');
      w.switchAdminTab(act && act.id ? act.id.replace(/^btn-/, '') : 'dashboard');
    }
  }
  function buildPalette() {
    pal = el('div', 'ws-palette-backdrop');
    pal.innerHTML =
      '<div class="ws-palette" role="dialog" aria-modal="true" aria-label="커맨드 팔레트">' +
        '<div class="ws-palette-head"><span class="ws-crumb-ico">⌘</span>' +
          '<input class="ws-palette-input" type="text" placeholder="메뉴, 기능, 섹션 검색…" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="ws-pal-list">' +
          '<span class="ws-kbd">ESC</span></div>' +
        '<div class="ws-palette-list" id="ws-pal-list" role="listbox"></div>' +
        '<div class="ws-palette-foot"><span><span class="ws-kbd">↑</span><span class="ws-kbd">↓</span> 이동</span><span><span class="ws-kbd">Enter</span> 실행</span><span><span class="ws-kbd">Alt</span>+<span class="ws-kbd">1~9</span> 메뉴 바로가기</span></div>' +
      '</div>';
    d.body.appendChild(pal);
    palInput = pal.querySelector('.ws-palette-input'); palList = pal.querySelector('.ws-palette-list');
    pal.addEventListener('mousedown', function (e) { if (e.target === pal) closePalette(); });
    palInput.addEventListener('input', renderPalette);
    palInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); select(palSel + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); select(palSel - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); runSel(); }
      else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
      else if (e.key === 'Tab') { e.preventDefault(); select(palSel + (e.shiftKey ? -1 : 1)); }
    });
    palList.addEventListener('click', function (e) { var b = e.target.closest('.ws-palette-item'); if (b) { palSel = +b.dataset.i; runSel(); } });
    palList.addEventListener('mousemove', function (e) { var b = e.target.closest('.ws-palette-item'); if (b && +b.dataset.i !== palSel) select(+b.dataset.i, true); });
  }
  function score(label, q) {
    if (!q) return 1;
    var L = label.toLowerCase(), i = L.indexOf(q);
    if (i === 0) return 100; if (i > 0) return 60 - i * .1;
    var j = 0, k; for (k = 0; k < L.length && j < q.length; k++) if (L[k] === q[j]) j++;
    return j === q.length ? 20 : 0;
  }
  function hl(label, q) {
    if (!q) return esc(label);
    var i = label.toLowerCase().indexOf(q);
    if (i < 0) return esc(label);
    return esc(label.slice(0, i)) + '<mark>' + esc(label.slice(i, i + q.length)) + '</mark>' + esc(label.slice(i + q.length));
  }
  function renderPalette() {
    var q = clean(palInput.value).toLowerCase();
    var all = actions();
    palItems = all.map(function (a) { return { a: a, s: Math.max(score(a.label, q), score((a.sub || '') + ' ' + a.group, q) * .5) }; })
      .filter(function (x) { return x.s > 0; });
    if (q) palItems.sort(function (x, y) { return y.s - x.s; });
    var html = '', g = null;
    palItems.forEach(function (x, i) {
      if (!q && x.a.group !== g) { g = x.a.group; html += '<div class="ws-palette-group">' + esc(g) + '</div>'; }
      html += '<button type="button" class="ws-palette-item" role="option" id="ws-pi-' + i + '" data-i="' + i + '" aria-selected="false">' +
        '<span class="ws-pi-ico">' + esc(x.a.icon) + '</span><span class="ws-pi-label">' + hl(x.a.label, q) +
        (x.a.sub ? '<span class="ws-pi-sub">' + esc(x.a.sub) + '</span>' : '') + '</span>' +
        (q ? '<span class="ws-kbd">' + esc(x.a.group) + '</span>' : '') + '</button>';
    });
    palList.innerHTML = html || '<div class="ws-palette-empty">"' + esc(palInput.value) + '" 와 일치하는 항목이 없습니다</div>';
    select(0);
  }
  function select(i, noScroll) {
    if (!palItems.length) return;
    palSel = (i + palItems.length) % palItems.length;
    Array.prototype.forEach.call(palList.querySelectorAll('.ws-palette-item'), function (b) {
      var on = +b.dataset.i === palSel; b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) { palInput.setAttribute('aria-activedescendant', b.id); if (!noScroll) b.scrollIntoView({ block: 'nearest' }); }
    });
  }
  function runSel() {
    var x = palItems[palSel]; if (!x) return;
    closePalette();
    setTimeout(function () { try { x.a.run(); } catch (e) { console.error('[TEI-WS] action failed', e); } }, 30);
  }
  function openPalette() {
    if (!cssOk()) return;
    if (!pal) buildPalette();
    if (navItems.length === 0) buildNav();
    lastFocus = d.activeElement;
    palInput.value = ''; renderPalette();
    pal.classList.add('ws-open');
    setTimeout(function () { palInput.focus(); }, 20);
  }
  function closePalette() {
    if (!pal || !pal.classList.contains('ws-open')) return;
    pal.classList.remove('ws-open');
    if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }
  w.wsOpenPalette = openPalette;

  /* ---------- keyboard ---------- */
  function isTyping(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  function onKey(e) {
    var k = e.key;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (k === 'k' || k === 'K')) {
      e.preventDefault();
      if (pal && pal.classList.contains('ws-open')) closePalette(); else openPalette();
      return;
    }
    if (pal && pal.classList.contains('ws-open')) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(k) && mode !== 'standalone') {
      var n = navItems[+k - 1]; if (n) { e.preventDefault(); n.btn.click(); }
      return;
    }
    if (e.ctrlKey && e.altKey && (k === '=' || k === '+')) { e.preventDefault(); applyScale(curScale() + 1); return; }
    if (e.ctrlKey && e.altKey && (k === '-' || k === '_')) { e.preventDefault(); applyScale(curScale() - 1); return; }
    if (k === '/' && !isTyping(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openPalette(); }
  }

  /* ---------- boot ---------- */
  function boot() {
    detect();
    if (mode === 'staff' && frame && frame.classList.contains('animate-fadeIn')) frame.style.animationFillMode = 'backwards'; // fixed 모달 위치 버그 수정
    loadFonts();
    applyScale(curScale());
    buildNav();
    buildBar();
    buildFab();
    if (mode !== 'standalone') {
      wrapNav();
      observeContent();
      watchNet();
      tick(); setInterval(tick, 1000);
      d.addEventListener('visibilitychange', tick);
    }
    afterContent();
    d.addEventListener('keydown', onKey);
    ensureCss();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})();
