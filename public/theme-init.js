try{var t=localStorage.getItem('se:theme');t=t?JSON.parse(t):(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');document.documentElement.dataset.theme=t}catch(e){}

/*
 * In the first minute after a publish, parts of Cloudflare still serve the previous version, so a page can ask for
 * files that aren't there yet. Cloudflare then answers with the home page, which the browser keeps for a year in place of
 * the file (public/_headers), so the page stays blank. This fetches the files fresh and loads the page again, waiting a
 * little longer each time.
 * It lives here, not in the app, because the app's own first file can be the one that is missing. src/main.tsx calls it too.
 */
(function () {
  var KEY = 'se:retry', WAIT = [0, 3, 6, 12, 20, 30], busy = false
  function say(text) {
    function show() {
      var d = document.getElementById('se-retry')
      if (!d) { d = document.createElement('div'); d.id = 'se-retry'; d.setAttribute('role', 'status'); document.body.appendChild(d) }
      d.style.cssText = 'position:fixed;inset:0;z-index:999;display:grid;place-items:center;padding:24px;text-align:center;font:17px system-ui,sans-serif;background:var(--bg,Canvas);color:var(--fg,CanvasText)'
      d.textContent = text
    }
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show)
  }
  /** Replaces the copies the browser kept, broken ones included. Gives up waiting after 5 seconds. */
  function refetch() {
    var urls = performance.getEntriesByType('resource').map(function (r) { return r.name }).filter(function (u) { return u.indexOf(location.origin + '/assets/') === 0 })
    var all = Promise.all(urls.map(function (u) { return fetch(u, { cache: 'reload' }).then(function (r) { return r.arrayBuffer() }).catch(function () {}) }))
    return Promise.race([all, new Promise(function (done) { setTimeout(done, 5000) })])
  }
  /** True when it will load the page again. False after too many tries, or when the tries can't be counted. */
  window.seRecover = function () {
    if (busy) return true
    var n = 0
    try {
      var s = JSON.parse(sessionStorage.getItem(KEY) || 'null')
      if (s && Date.now() - s.at < 120000) n = s.n
      if (n < WAIT.length) sessionStorage.setItem(KEY, JSON.stringify({ n: n + 1, at: Date.now() + WAIT[n] * 1000 }))
    } catch (e) { n = WAIT.length }
    if (n >= WAIT.length) { say('This page didn’t load. Please refresh it in a minute.'); return false }
    busy = true
    if (n) say('Getting the newest version of the site…')
    setTimeout(function () { refetch().then(function () { location.reload() }) }, WAIT[n] * 1000)
    return true
  }
  window.addEventListener('error', function (e) {
    var el = e.target
    if (el && ((el.tagName === 'SCRIPT' && /\/assets\//.test(el.src)) || (el.tagName === 'LINK' && el.rel === 'stylesheet' && /\/assets\//.test(el.href)))) window.seRecover()
  }, true)
})()
