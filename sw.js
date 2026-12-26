// 인터넷이 없어도 열리도록 화면 파일을 이 기기에 담아 둔다. 스케줄은 담지 않는다(스케줄 사본은 app.js가 맡는다).
// __로 된 자리는 build.py가 채운다. 새 버전을 올릴 때마다 이 파일도 바뀌어서 담아 둔 파일이 통째로 갈린다.
const VER = '4ef846803f', SHELL = 'shell-' + VER, FONT = 'font-1';
const FILES = ["./", "app.js?v=4ef846803f", "cities.js?v=4ef846803f", "logic.js?v=4ef846803f", "map.js?v=4ef846803f", "style.css?v=4ef846803f", "wear.js?v=4ef846803f", "read.js?v=4ef846803f", "land.json", "app.webmanifest", "icon.png", "icon-192.png"], CDN = ["https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.css", "https://cdn.jsdelivr.net/npm/d3-array@3.2.4/dist/d3-array.min.js", "https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/dist/d3-geo.min.js"], FONTS = ["https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.2.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.3.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.9.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.11.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.13.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.14.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.16.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.26.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.31.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.33.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.34.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.40.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.42.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.43.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.46.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.48.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.49.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.56.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.57.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.60.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.69.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.70.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.72.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.73.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.74.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.75.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.76.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.77.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.78.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.79.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.80.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.81.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.82.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.83.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.84.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.85.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.86.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.87.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.88.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.89.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.90.woff2", "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/woff2-dynamic-subset/PretendardVariable.subset.91.woff2"];
const HOST = 'https://cdn.jsdelivr.net/', take = u => fetch(u, {mode: 'cors', credentials: 'omit'});

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(SHELL), all = await Promise.all([...FILES.map(u => fetch(u, {cache: 'reload'})), ...CDN.map(take)]);
  if (all.some(r => !r.ok)) throw new Error('받지 못한 파일이 있음');
  // 배포 직후에는 옛 화면이 섞여 올 수 있다. 버전이 다르면 담지 않고 다음에 다시 한다
  if (!(await all[0].clone().text()).includes(`name="version" content="${VER}"`)) throw new Error('버전이 다름');
  await Promise.all([...FILES, ...CDN].map((u, i) => c.put(u, all[i]))); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== SHELL && k !== FONT) await caches.delete(k);
  await self.clients.claim();
})()));

// 화면은 새 것을 먼저 찾고, 인터넷이 없거나 4초 안에 안 오면 담아 둔 것을 보여 준다
async function page(req) {
  const kept = await caches.match(FILES[0], {cacheName: SHELL}); if (kept && navigator.onLine === false) return kept;
  const net = fetch(req, {cache: 'no-cache'}); if (!kept) return net; net.catch(() => {});
  let t; const slow = new Promise(ok => { t = setTimeout(() => ok(kept), 4000); });
  try { const r = await Promise.race([net, slow]); return r.status >= 500 ? kept : r; } catch { return kept; } finally { clearTimeout(t); }
}
async function file(req) {
  const hit = await caches.match(req, {cacheName: SHELL}); if (hit) return hit;
  try { return await fetch(req); } catch (e) { const old = await caches.match(req, {cacheName: SHELL, ignoreSearch: true}); if (old) return old; throw e; }
}
async function cdn(req) {
  const hit = await caches.match(req.url, {ignoreVary: true}); if (hit) return hit; if (!/\.woff2$/.test(req.url)) return fetch(req);
  const r = await take(req.url); if (r.ok) { const c = await caches.open(FONT); await c.put(req.url, r.clone()); } return r;
}
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET') return;
  if (q.mode === 'navigate') { if (u.origin === location.origin) e.respondWith(page(q)); }
  else if (u.origin === location.origin) { if (!/version\.json$/.test(u.pathname) && !u.pathname.includes('/ocr/')) e.respondWith(file(q)); }
  else if (q.url.startsWith(HOST)) e.respondWith(cdn(q));
});
// 글꼴은 여러 조각이라 화면이 다 뜬 뒤에 하나씩 받아 둔다
self.addEventListener('message', e => { if (e.data === 'fonts') e.waitUntil((async () => {
  const c = await caches.open(FONT); for (const u of FONTS) { if (await c.match(u, {ignoreVary: true})) continue; try { const r = await take(u); if (r.ok) await c.put(u, r); } catch { return; } }
})()); });
