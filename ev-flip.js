/* =====================================================================
   ev-flip.js — EV 주요 뉴스 플립 배너 (2줄 · 2건씩 넘김)  v1.1 (2026-12-23)
   - v1.1: 브라우저 최상단 고정 바(반응형), 뉴스별 PUBLISHED 날짜 우측 표시,
           바 높이를 --evf-h 로 공개 → 각 페이지가 그만큼 내용을 내림 (html.evf-on)
   사용: 페이지에 <div id="evFlip"></div> 를 두고 (선택: data-wide 넓게, data-more 전체보기 링크, data-target staff.html 탭) <script src="ev-flip.js" defer></script>
   - 데이터: data/evnews.json (GitHub Actions/scripts/build_evnews.py 가 30분마다 갱신)
            → 실패 시 EV-News 탭이 저장한 브라우저 캐시(tei-evnews-v1) 사용
   - 우선순위: E-스쿠터 > 전기오토바이 보조금 > 보조금 > 정부 정책 > 전기오토바이 > 기타 (+최근 기사 가산)
   - 제목은 인니어, 마우스를 올리면 한국어 번역 말풍선 / 터치 기기는 '한' 버튼으로 번역 줄 표시
   - 클릭 시 기사 원문을 새 탭으로 엶 · 화면이 숨겨지면 넘김 정지 · 동작 줄이기 설정 존중
   ===================================================================== */
(function () {
  'use strict';
  if (window.__EV_FLIP__) return;
  window.__EV_FLIP__ = true;

  var JSON_URL = 'data/evnews.json';
  var CACHE_KEY = 'tei-evnews-v1', TR_KEY = 'tei-evnews-tr-v1';
  var PER_PAGE = 2, MAX_PAGES = 5, INTERVAL = 6500, REFRESH = 30 * 60 * 1000;

  var W = { scoot: 100, subsMoto: 90, subs: 70, gov: 60, moto: 40, ev: 20, chg: 10 };
  var RE = {
    scoot: /skuter|scooter|sepeda listrik|otopet/i,
    moto: /motor listrik|sepeda motor listrik|roda dua listrik|motor konversi|konversi motor/i,
    subs: /subsidi|insentif|bantuan|potongan harga|diskon|ppn ?dtp|keringanan/i,
    gov: /kebijakan|regulasi|peraturan|perpres|permen|pemerintah|kementerian|menteri|presiden|dpr|pajak|tkdn|esdm|kemenperin/i,
    chg: /spklu|spbklu|baterai|charging|pengisian daya|tukar baterai|swap/i
  };

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var touch = window.matchMedia && window.matchMedia('(hover: none)').matches;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function clean(t) { return String(t || '').replace(/\s+Halaman\s+\d+\s*$/i, '').trim(); }
  function ago(ms) {
    if (!ms) return '';
    var s = (Date.now() - ms) / 1000;
    if (s < 3600) return Math.max(1, Math.floor(s / 60)) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    return Math.floor(s / 86400) + 'd';
  }
  var DF = (function () { try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) { return null; } })();
  function pubParts(ms) {
    var o = {};
    if (DF) DF.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    else { var d = new Date(ms + 7 * 3600e3), z = function (n) { return (n < 10 ? '0' : '') + n; }; o = { year: d.getUTCFullYear(), month: z(d.getUTCMonth() + 1), day: z(d.getUTCDate()), hour: z(d.getUTCHours()), minute: z(d.getUTCMinutes()) }; }
    if (o.hour === '24') o.hour = '00';
    return o;
  }
  function score(it) {
    var t = it.title, base = W.ev;
    var sc = RE.scoot.test(t), mo = RE.moto.test(t), su = RE.subs.test(t), gv = RE.gov.test(t), ch = RE.chg.test(t);
    if (sc) base = W.scoot; else if (su && mo) base = W.subsMoto; else if (su) base = W.subs; else if (gv) base = W.gov; else if (mo) base = W.moto; else if (ch) base = W.chg;
    var age = it.pub ? (Date.now() - it.pub) / 86400e3 : 99;
    return base + (age < 3 ? 15 : age < 7 ? 8 : 0);
  }
  function pickTop(list) {
    var seen = {};
    return list.filter(function (it) {
      if (!it || !it.title || !it.url) return false;
      var k = clean(it.title).toLowerCase().slice(0, 60);
      if (seen[k]) return false; seen[k] = 1; return true;
    }).map(function (it) { return { title: clean(it.title), url: it.url, outlet: it.outlet || it.domain || '', pub: it.pub || 0, ko: it.ko || '', s: score(it) }; })
      .sort(function (a, b) { return b.s - a.s || b.pub - a.pub; })
      .slice(0, PER_PAGE * MAX_PAGES);
  }

  /* ---------- styles ---------- */
  function injectCss() {
    if (document.getElementById('evf-css')) return;
    var css =
'.evf{--evf-acc:var(--accent,var(--day-accent,#60a5fa));position:fixed;top:0;left:0;right:0;z-index:9000;width:auto !important;max-width:none !important;margin:0;font-family:Inter,"Pretendard Variable","Pretendard","Noto Sans KR",system-ui,sans-serif;color:#e5e7eb;text-align:left;background:rgba(5,7,15,.86);backdrop-filter:blur(14px) saturate(1.3);-webkit-backdrop-filter:blur(14px) saturate(1.3);border-bottom:1px solid rgba(148,163,184,.2);box-shadow:0 8px 24px -14px rgba(0,0,0,.9);padding-top:env(safe-area-inset-top,0px)}' +
'.evf-box{display:flex;align-items:stretch;max-width:1200px;margin:0 auto;overflow:visible}' +
'.evf-tag{flex:none;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px;padding:0 12px;border-right:1px solid rgba(148,163,184,.18);font:700 10.5px/1 Inter,sans-serif;letter-spacing:.12em;color:#cbd5e1;text-decoration:none;min-width:74px}' +
'.evf-tag b{color:var(--evf-acc);font-size:11px;letter-spacing:.14em}' +
'.evf-tag span{font-weight:500;letter-spacing:.04em;color:#94a3b8;font-variant-numeric:tabular-nums}' +
'.evf-tag:hover b{text-decoration:underline}' +
'.evf-stage{position:relative;flex:1;min-width:0;height:64px;perspective:700px}' +
'.evf-page{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:4px 10px 4px 12px;backface-visibility:hidden;transform-origin:50% 50% -32px;transition:transform .6s cubic-bezier(.22,1,.36,1),opacity .6s ease}' +
'.evf-page.out{transform:rotateX(90deg);opacity:0}.evf-page.in-start{transform:rotateX(-90deg);opacity:0;transition:none}' +
'.evf.rm .evf-page{transition:opacity .4s ease}.evf.rm .evf-page.out,.evf.rm .evf-page.in-start{transform:none}' +
'.evf-item{position:relative;display:flex;align-items:center;gap:8px;height:28px;min-width:0}' +
'.evf-dot{flex:none;width:6px;height:6px;border-radius:50%;background:#475569}.evf-dot.hot{background:#f5b942}' +
'.evf-a{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px;font-weight:600;color:#f1f5f9;text-decoration:none;line-height:28px}' +
'.evf-a:hover,.evf-a:focus-visible{color:#bae6fd;text-decoration:underline;outline:none}' +
'.evf-m{flex:none;display:flex;align-items:center;gap:10px;font-size:11.5px;color:#94a3b8;white-space:nowrap;font-variant-numeric:tabular-nums}' +
'.evf-o{max-width:150px;overflow:hidden;text-overflow:ellipsis}' +
'.evf-d{display:inline-flex;align-items:center;gap:6px;padding:3px 7px;border-radius:6px;border:1px solid rgba(148,163,184,.22);background:rgba(255,255,255,.03);color:#cbd5e1;font-family:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;font-size:11px}' +
'.evf-d b{font:700 9.5px/1 Inter,sans-serif;letter-spacing:.1em;color:var(--evf-acc)}' +
'.evf-d .y,.evf-d .tz{color:#94a3b8}' +
'.evf-tip{position:absolute;left:14px;top:calc(100% + 4px);z-index:50;max-width:min(560px,90vw);padding:8px 12px;border-radius:10px;background:#0f172a;border:1px solid rgba(148,163,184,.3);box-shadow:0 14px 30px -12px rgba(0,0,0,.9);font:500 13.5px/1.5 "Noto Sans KR","Pretendard",sans-serif;color:#f8fafc;white-space:normal;opacity:0;transform:translateY(-4px);pointer-events:none;transition:opacity .15s,transform .15s}' +
'.evf-tip::before{content:"한국어";display:block;font:700 10px/1 Inter,sans-serif;letter-spacing:.12em;color:var(--evf-acc);margin-bottom:4px}' +
'.evf-item:hover .evf-tip,.evf-a:focus-visible + .evf-m + .evf-tip{opacity:1;transform:none}' +
'.evf-ko{display:none}' +
'.evf-tools{flex:none;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:0 8px;border-left:1px solid rgba(148,163,184,.18)}' +
'.evf-btn{width:30px;height:26px;border-radius:8px;border:1px solid rgba(148,163,184,.25);background:rgba(255,255,255,.04);color:#cbd5e1;font:700 12px/1 Inter,"Noto Sans KR",sans-serif;cursor:pointer;display:grid;place-items:center}' +
'.evf-btn:hover{border-color:var(--evf-acc);color:#fff}.evf-btn[aria-pressed="true"]{background:var(--evf-acc);color:#0b1020;border-color:transparent}' +
'.evf.show-ko .evf-stage{height:104px}.evf.show-ko .evf-item{height:48px;flex-wrap:wrap;align-content:center;row-gap:0}' +
'.evf.show-ko .evf-ko{display:block;flex-basis:100%;padding-left:14px;font:500 12.5px/18px "Noto Sans KR","Pretendard",sans-serif;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
'.evf.show-ko .evf-a{line-height:22px}' +
'.evf-empty{padding:0 12px;font-size:13px;color:#94a3b8;display:flex;align-items:center;height:100%}' +
'@media (max-width:900px){.evf-o{display:none}.evf-d .tz{display:none}}' +
'@media (max-width:640px){.evf-tag{min-width:56px;padding:0 6px;font-size:9.5px}.evf-a{font-size:13px}.evf-stage{height:60px}.evf-tools{padding:0 6px}.evf-page{padding:4px 8px}.evf-d{padding:2px 5px;font-size:10.5px}.evf-d b,.evf-d .y{display:none}}' +
'@media (max-width:400px){.evf-d .t{display:none}}' +
'@media (hover:none){.evf-tip{display:none}}' +
'@media (hover:hover){.evf-ko-btn{display:none}}' +
'@media print{.evf{display:none}}';
    var st = document.createElement('style'); st.id = 'evf-css'; st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- data ---------- */
  function fromCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (!c || !c.list) return [];
      var tr = JSON.parse(localStorage.getItem(TR_KEY) || '{}') || {};
      return c.list.map(function (x) { var t = tr[hash(x.title)]; return { title: x.title, url: x.url, outlet: x.outlet, pub: x.pub, ko: t ? t.t : '' }; });
    } catch (e) { return []; }
  }
  function load() {
    return fetch(JSON_URL + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      var list = (j.top && j.top.length ? j.top : []).concat(j.items || []);
      if (!list.length) throw new Error('empty');
      return list;
    }).catch(function () { return fromCache(); });
  }

  /* ---------- widget ---------- */
  function Flip(host) {
    this.host = host; this.items = []; this.page = 0; this.timer = null; this.paused = false;
    var more = host.getAttribute('data-more') || '';
    var target = host.getAttribute('data-target') || '';
    host.classList.add('evf'); if (reduce) host.classList.add('rm');
    // 항상 브라우저 최상단: body 의 첫 요소로 옮기고 고정, 바 높이를 --evf-h 로 알려 페이지가 내용을 내리게 함
    if (host.parentNode !== document.body) document.body.insertBefore(host, document.body.firstChild);
    var rootEl = document.documentElement;
    rootEl.classList.add('evf-on');
    function setH() { rootEl.style.setProperty('--evf-h', Math.ceil(host.getBoundingClientRect().height) + 'px'); }
    setH();
    if (window.ResizeObserver) new ResizeObserver(setH).observe(host); else window.addEventListener('resize', setH);
    host.setAttribute('role', 'region'); host.setAttribute('aria-label', 'EV news headlines');
    host.innerHTML =
      '<div class="evf-box">' +
        (more ? '<a class="evf-tag" href="' + esc(more) + '" title="EV-News 전체 보기">' : '<div class="evf-tag">') + '<b>EV NEWS</b><span class="evf-pg">ID</span>' + (more ? '</a>' : '</div>') +
        '<div class="evf-stage" aria-live="polite"><div class="evf-page"><div class="evf-empty">Loading EV headlines…</div></div></div>' +
        '<div class="evf-tools">' +
          '<button type="button" class="evf-btn evf-ko-btn" aria-pressed="false" title="한국어 번역 보기" aria-label="한국어 번역 보기">한</button>' +
          '<button type="button" class="evf-btn evf-next" title="다음 뉴스" aria-label="다음 뉴스">›</button>' +
        '</div>' +
      '</div>';
    this.stage = host.querySelector('.evf-stage');
    var tagA = host.querySelector('a.evf-tag');
    // staff_main.html: staff.html 로 이동하면서 EV-News 탭을 바로 열도록 targetPage 지정
    if (tagA && target) tagA.addEventListener('click', function () { try { sessionStorage.setItem('targetPage', target); } catch (e) {} });
    this.pg = host.querySelector('.evf-pg');
    var self = this;
    host.addEventListener('mouseenter', function () { self.paused = true; });
    host.addEventListener('mouseleave', function () { self.paused = false; });
    host.addEventListener('focusin', function () { self.paused = true; });
    host.addEventListener('focusout', function () { self.paused = false; });
    host.querySelector('.evf-next').addEventListener('click', function () { self.go(self.page + 1); });
    var koBtn = host.querySelector('.evf-ko-btn');
    koBtn.addEventListener('click', function () {
      var on = !host.classList.contains('show-ko');
      host.classList.toggle('show-ko', on); koBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function dateHtml(ms) {
    if (!ms) return '';
    var o = pubParts(ms);
    return '<span class="evf-d" title="Published ' + o.year + '-' + o.month + '-' + o.day + ' ' + o.hour + ':' + o.minute + ' WIB · ' + ago(ms) + ' ago">' +
      '<b>PUBLISHED</b><span><span class="y">' + o.year + '-</span>' + o.month + '-' + o.day + '<span class="t"> ' + o.hour + ':' + o.minute + '</span><span class="tz"> WIB</span></span></span>';
  }
  Flip.prototype.pages = function () { return Math.max(1, Math.ceil(this.items.length / PER_PAGE)); };
  Flip.prototype.pageHtml = function (p) {
    var html = '';
    this.items.slice(p * PER_PAGE, p * PER_PAGE + PER_PAGE).forEach(function (it) {
      var hot = it.pub && Date.now() - it.pub < 86400e3;
      var ko = it.ko || '번역 준비 중 — EV-News 탭에서 번역을 확인하세요.';
      html += '<div class="evf-item">' +
        '<span class="evf-dot' + (hot ? ' hot' : '') + '" aria-hidden="true"></span>' +
        '<a class="evf-a" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer" lang="id" title="' + esc(it.title) + '">' + esc(it.title) + '</a>' +
        '<span class="evf-m"><span class="evf-o">' + esc(it.outlet) + '</span>' + dateHtml(it.pub) + '</span>' +
        '<span class="evf-tip" lang="ko" role="tooltip">' + esc(ko) + '</span>' +
        '<span class="evf-ko" lang="ko">' + esc(it.ko || '') + '</span>' +
      '</div>';
    });
    return html;
  };
  Flip.prototype.render = function () {
    if (!this.items.length) {
      this.stage.innerHTML = '<div class="evf-page"><div class="evf-empty">No EV headlines available right now.</div></div>';
      this.pg.textContent = 'ID'; return;
    }
    this.page = Math.min(this.page, this.pages() - 1);
    this.stage.innerHTML = '<div class="evf-page">' + this.pageHtml(this.page) + '</div>';
    this.pg.textContent = (this.page + 1) + '/' + this.pages();
  };
  Flip.prototype.go = function (p) {
    if (this.items.length <= PER_PAGE) return;
    var n = this.pages(); p = ((p % n) + n) % n;
    var old = this.stage.querySelector('.evf-page');
    var nu = document.createElement('div');
    nu.className = 'evf-page in-start';
    nu.innerHTML = this.pageHtml(p);
    this.stage.appendChild(nu);
    void nu.offsetWidth; // reflow → 전환 시작
    nu.classList.remove('in-start');
    if (old) { old.classList.add('out'); setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 650); }
    this.page = p;
    this.pg.textContent = (p + 1) + '/' + n;
  };
  Flip.prototype.start = function () {
    var self = this;
    clearInterval(this.timer);
    this.timer = setInterval(function () {
      if (self.paused || document.hidden) return;
      self.go(self.page + 1);
    }, INTERVAL);
  };
  Flip.prototype.refresh = function () {
    var self = this;
    return load().then(function (list) { self.items = pickTop(list); self.render(); });
  };

  function boot() {
    var host = document.getElementById('evFlip');
    if (!host) return;
    injectCss();
    var f = new Flip(host);
    f.refresh().then(function () { f.start(); });
    setInterval(function () { if (!document.hidden) f.refresh(); }, REFRESH);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
