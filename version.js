/* TEI build version — reads version.json (written by release.ps1)
   표시 위치: [data-tei-ver-slot] > <footer> (나중에 삽입되는 footer 포함) > 없으면 우측 하단 고정 */
(function () {
  if (window.__teiVer) return; window.__teiVer = 1;
  var CSS =
    '.tei-ver-line{font:500 11px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;' +
    'letter-spacing:.06em;color:#7c8799;margin-top:.55rem;text-align:center;white-space:nowrap;overflow:hidden;' +
    'text-overflow:ellipsis;user-select:all;-webkit-user-select:all;opacity:1}' +
    '.tei-ver-line b{font-weight:700;color:#a3acbb}' +
    '#tei-ver-fixed{position:fixed;right:.6rem;bottom:.3rem;z-index:9998;margin:0;padding:1px 7px;border-radius:6px;' +
    'background:rgba(10,12,20,.4);font-size:10px;color:rgba(255,255,255,.55);text-align:right}' +
    '#tei-ver-fixed b{color:rgba(255,255,255,.8)}' +
    '@media (max-width:600px){.tei-ver-line{font-size:10px;letter-spacing:.03em}' +
    '#tei-ver-fixed{font-size:9px;right:.35rem;bottom:max(.15rem,env(safe-area-inset-bottom));padding:0 5px}}';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[<>&"]/g, ''); };
  var info = null, placed = false, obs = null;

  function html() {
    return '<b>v' + esc(info.version) + '</b>' +
      (info.build ? ' \u00b7 build ' + esc(info.build) : '') +
      (info.date ? ' \u00b7 ' + esc(info.date) : '');
  }
  function target() {
    var s = document.querySelector('[data-tei-ver-slot]');
    if (s) return s;
    var f = document.querySelectorAll('footer');
    return f.length ? f[f.length - 1] : null;
  }
  function put(host, fixed) {
    if (placed) return; placed = true;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var el = document.createElement('p');
    el.className = 'tei-ver-line'; if (fixed) el.id = 'tei-ver-fixed';
    el.innerHTML = html();
    el.title = 'TEI v' + info.version + (info.build ? ' (commit ' + info.build + ')' : '') +
      (info.date ? ' \u00b7 ' + info.date + ' WIB' : '') + (info.note ? '\n' + info.note : '');
    (host || document.body).appendChild(el);
    if (obs) { obs.disconnect(); obs = null; }
  }
  function place() {
    var t = target();
    if (t) return put(t, false);
    // 늦게 붙는 footer(예: staff.html 의 staff_footer.html)를 최대 8초 기다림
    obs = new MutationObserver(function () { var x = target(); if (x) put(x, false); });
    obs.observe(document.body, { childList: true, subtree: true });
    setTimeout(function () { if (!placed) put(null, true); }, 8000);
    if (document.documentElement.hasAttribute('data-tei-ver-fixed')) put(null, true);
  }
  function load() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) { if (v && v.version) { info = v; place(); } })
      .catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();
