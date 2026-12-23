/* TEI build version badge — reads version.json (written by release.ps1) */
(function () {
  if (window.__teiVer) return; window.__teiVer = 1;
  var css = '#tei-ver{position:fixed;right:.6rem;bottom:.3rem;z-index:9998;font:500 10px/1.3 "Pretendard",system-ui,sans-serif;' +
    'letter-spacing:.04em;color:rgba(255,255,255,.55);background:rgba(10,12,20,.35);padding:1px 7px;border-radius:6px;' +
    'pointer-events:auto;user-select:all;-webkit-user-select:all;cursor:default;white-space:nowrap}' +
    '#tei-ver b{font-weight:700;color:rgba(255,255,255,.8)}' +
    '@media (max-width:600px){#tei-ver{font-size:9px;right:.35rem;bottom:max(.15rem,env(safe-area-inset-bottom));padding:0 5px}}';
  function show(v) {
    if (!v || !v.version) return;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var el = document.createElement('div'); el.id = 'tei-ver';
    el.innerHTML = '<b>v' + String(v.version).replace(/[<>&]/g, '') + '</b>' + (v.build ? ' · ' + String(v.build).replace(/[<>&]/g, '') : '');
    el.title = 'TEI build v' + v.version + (v.build ? ' (' + v.build + ' WIB)' : '') + (v.note ? '\n' + v.note : '');
    document.body.appendChild(el);
  }
  function load() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(show).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();
