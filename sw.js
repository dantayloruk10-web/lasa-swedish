// Läsa service worker: app shell precached; audio cached as it is played (or via "Save all audio").
const SHELL_CACHE = "lasa-shell-v3", AUDIO_CACHE = "lasa-audio-v2";
const SHELL = ["./", "index.html", "styles.css", "app.js", "data.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-180.png", "icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL_CACHE && k !== AUDIO_CACHE && k !== "lasa-stt-lib-v1" && k !== "transformers-cache").map(k => caches.delete(k))))); self.clients.claim(); });
async function rangeResponse(req, res){
  const range = req.headers.get("range"); if(!range) return res;
  const buf = await res.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(range), size = buf.byteLength;
  let start = m && m[1] ? +m[1] : 0, end = m && m[2] ? +m[2] : size - 1; end = Math.min(end, size - 1);
  return new Response(buf.slice(start, end + 1), {status: 206, headers: {"Content-Type": res.headers.get("Content-Type") || "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes"}});
}
self.addEventListener("fetch", e => {
  const req = e.request; if(req.method !== "GET") return;
  const url = new URL(req.url); if(url.origin !== location.origin) return;
  if(url.pathname.includes("/stt/")){
    // offline speech model runtime: cache-first from its own cache (filled by the opt-in download); never touches the shell cache
    e.respondWith(caches.open("lasa-stt-lib-v1").then(async c => { const hit = await c.match(req.url); if(hit) return hit; return fetch(req); }));
    return;
  }
  if(url.pathname.includes("/audio/")){
    e.respondWith((async () => {
      const c = await caches.open(AUDIO_CACHE), key = url.origin + url.pathname;
      let res = await c.match(key);
      if(!res){ res = await fetch(key); if(res.ok && res.status === 200) await c.put(key, res.clone()); }
      return rangeResponse(req, res);
    })());
    return;
  }
  // app shell: network first (so updates arrive), cache fallback offline
  e.respondWith(fetch(req).then(res => { if(res.ok && res.status === 200){ const cp = res.clone(); caches.open(SHELL_CACHE).then(c => c.put(req, cp)); } return res; }).catch(() => caches.match(req).then(r => r || caches.match("index.html"))));
});
