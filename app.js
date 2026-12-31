{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const use = n => (window.claude && window.claude.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));
const store = {get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }};
const LIVE = {server: 'Supabase', tool: 'execute_sql', project: 'xrervjabrpfirhlydwes'};
// 같은 코드가 두 곳에서 돈다. 공유 링크(WEB)는 주소의 k로 서버에서 읽고, Claude 버전은 커넥터로 같은 서버를 쓴다.
const WEB = !(window.claude && window.claude.use), API = 'https://xrervjabrpfirhlydwes.supabase.co/functions/v1/board';
const KEY = WEB ? new URLSearchParams(location.search).get('k') || store.get('k') || '' : '';
const VER = (document.querySelector('meta[name=version]') || {}).content || '';
const ACT = {arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>', back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>', re: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></svg>'};

const S = {db: null, loaded: false, fail: '', months: {}, live: {}, prefs: {}, days: {}, legs: [], trips: [], sel: null, month: null, busy: false, note: '', web: false, draft: null, find: '', srv: {}, hint: '', url: '', tok: '', open: false, txt: null, plans: [], rawPlans: [], raw: {}, codes: {}, pinNote: '', at: 0, tried: {}, copy: null, wx: {}, town: '', adj: Math.max(-WEAR_MAX, Math.min(WEAR_MAX, Math.round(+store.get('adj')) || 0)), skip: (store.get('skip') || '').split(' ').filter(Boolean), ask: ''};
const can = () => !WEB || S.open;
window.EXTRA = {};
const nick = () => S.prefs.nick || '그녀', home = () => S.prefs.tz || 'Asia/Seoul';
const homeName = () => ({'Asia/Seoul': '한국', 'Asia/Hong_Kong': '홍콩', 'Asia/Tokyo': '일본', 'America/New_York': '뉴욕', 'America/Los_Angeles': 'LA', 'Europe/London': '런던', 'Australia/Sydney': '시드니'}[home()] || '한국');
const liveOf = l => { const a = S.live[l.id], b = S.srv[l.id]; return (a && b ? (b.at > a.at ? b : a) : a || b) || null; };

// ── 데이터 ──
function rebuild() {
  S.raw = {}; for (const m of Object.keys(S.months).sort()) Object.assign(S.raw, S.months[m].days || {});
  S.days = Object.fromEntries(Object.entries(S.raw).map(([k, v]) => [k, v.map(mean)]));
  S.legs = buildLegs(S.days, city); S.trips = buildTrips(S.legs); S.plans = buildPlans(S.rawPlans, city);
}
// 알려 준 약자의 뜻을 일정에 입힌다
const mean = it => { const w = it.t === 'fly' ? it.sd && S.codes['sd:' + it.sd] : it.code && S.codes[it.code]; return !w ? it : it.t === 'fly' ? {...it, tag: w.n} : {...it, t: w.t, n: w.n}; };
async function boot() {
  route(); window.addEventListener('hashchange', route);
  if (WEB) return bootWeb();
  if (store.get('live') === '1') pull();
  const db = S.db = await use('db');
  if (!db) { S.fail = '저장된 스케줄을 열 수 없어요. claude.ai에 로그인한 뒤 다시 열어 주세요.'; return render(); }
  const slow = setTimeout(() => { if (!S.loaded) { S.fail = '연결이 늦어지고 있어요. 잠시만 기다려 주세요.'; render(); } }, 10000);
  const bad = e => { clearTimeout(slow); S.fail = '저장된 스케줄을 열 수 없어요. 페이지를 다시 열어 주세요.'; render(); };
  db.collection('roster').onSnapshot(q => {
    if (q.empty && q.metadata.fromCache) return;
    clearTimeout(slow); S.copy = Object.fromEntries(q.docs.map(d => [d.id, d.data()])); if (S.at) return; S.months = S.copy; S.loaded = true; S.fail = ''; rebuild(); render(); auto();
  }, bad);
  db.collection('live').onSnapshot(q => { S.live = Object.fromEntries(q.docs.map(d => [d.id, d.data()])); if (S.loaded) render(); }, () => {});
  db.collection('guides').onSnapshot(q => { for (const d of q.docs) { const x = d.data(); if (Array.isArray(x.v) && !CITIES[d.id]) window.EXTRA[d.id] = x.v; } if (S.loaded) { rebuild(); render(); } }, () => {});
  db.doc('prefs/main').onSnapshot(d => { S.prefs = d.data() || {}; if (S.loaded) render(); }, () => {});
}
// 공유 링크: 지난번에 받은 내용을 먼저 보여 주고 서버에서 새로 받는다
async function bootWeb() {
  try { S.prefs = JSON.parse(store.get('prefs')) || {}; } catch { S.prefs = {}; }
  if (!KEY) { S.fail = '주소 뒷부분이 빠진 것 같아요. 받은 링크를 그대로 눌러서 열어 주세요.'; return render(); }
  store.set('k', KEY); S.tok = store.get('tok') || '';
  if (!new URLSearchParams(location.search).get('k')) history.replaceState(null, '', `?k=${encodeURIComponent(KEY)}${location.hash}`);
  try { const c = JSON.parse(store.get('snap')); if (c && c.months) { S.got = +store.get('got') || 0; keepWx(true); take(c); } } catch {}
  await pull(); auto(); shelf();
  if (S.at) setTimeout(() => { if (!document.hidden) townsFor(Date.now()).forEach(c => wx(c)); }, 5000);
}
// 인터넷이 없을 때: 이 기기에 남은 사본으로 보여 주고, 다시 연결되면 바로 새로 받는다
const cut = () => WEB && (navigator.onLine === false || S.cut);
const cutLine = () => { const H = home(), n = Date.now(), d = S.got && dayDiff(dateKey(S.got, H), dateKey(n, H)); return `${navigator.onLine === false ? '인터넷이 없어서' : '지금은 연결이 잘 안 돼서'} ${S.got ? `${d ? `${mdw(S.got, H)} ` : '오늘 '}${hm(S.got, H)}에 받은 내용으로 보여 드려요.` : '전에 받은 내용으로 보여 드려요.'}`; };
if (WEB) {
  window.addEventListener('online', () => { for (const k in S.wx) if (S.wx[k].bad) S.wx[k].at = 0; pull().then(() => { S.note = ''; auto(); render(); fresh(); }); });
  window.addEventListener('offline', () => { S.note = ''; render(); });
}
// 화면 파일을 이 기기에 담아 두는 일은 sw.js가 한다
async function shelf() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}); const g = await navigator.serviceWorker.ready;
    if (APPED && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    const go = () => { if (g.active) g.active.postMessage('fonts'); if (S.at && !store.get('off')) { store.set('off', '1'); toast('이제 비행기 모드에서도 열려요'); } };
    if (navigator.serviceWorker.controller) setTimeout(go, 3000); else navigator.serviceWorker.addEventListener('controllerchange', () => setTimeout(go, 1500), {once: true});
  } catch (e) { oops('shelf', e); }
}
const APPED = navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
let asked = null; // 안드로이드가 건네주는 설치 창
if (WEB) { window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); asked = e; }); window.addEventListener('appinstalled', () => { asked = null; }); }
// ── 오류 기록 ──
// 이 페이지에서 난 오류를 서버에 남겨 두면, 알려 주지 않아도 찾아서 고칠 수 있다. 어디서 어떤 오류였는지와 화면 버전, 기기 종류만 보내고
// 주소, 스케줄, 넣은 글자는 보내지 않는다(서버도 한 번 더 거른다). 연결이 끊긴 것과 비밀번호를 틀린 것처럼 늘 있는 일은 남기지 않는다
const told = new Set(), USUAL = ['again', 'pin', 'locked', 'clash', 'stay', 'key', 'net'], NET = /fetch|load failed|network|abort|cancel|time[d-]? ?out|connection|hostname|could not connect/i;
const bare = t => String(t || '').replace(/["'`\u2018-\u201d\u00ab].*["'`\u2018-\u201d\u00bb]/s, '_').replace(/\S*[^A-Za-z\s.,:;()_-]\S*/g, '#').replace(/\b[A-Z]{2,4}\b/g, '#').slice(0, 120);
const DEV = (u => { const i = /(?:iPhone|iPad).*? OS (\d+)/.exec(u), a = /Android (\d+)/.exec(u); return `${i ? 'iOS ' + i[1] : a ? 'Android ' + a[1] : 'PC'} ${/KAKAOTALK/i.test(u) ? 'Kakao' : /SamsungBrowser/.test(u) ? 'Samsung' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'etc'}${APPED ? ' app' : ''}`; })(navigator.userAgent);
let due = [], soon; if (WEB) try { const l = JSON.parse(store.get('oops')); if (Array.isArray(l)) due = l; } catch {}
function oops(at, e, src) {
  const code = e && typeof e.code === 'string' ? e.code : '', w = /\b((?:app|logic|wear|cities|map|read)\.js)[^:\s)]*:(\d+):(\d+)/.exec(src || (e && e.stack) || '') || [];
  if (!WEB || !KEY || told.size > 4 || USUAL.includes(code) || (!code && (NET.test(`${e && e.name} ${e && e.message}`) || (at === 'page' && !w[1])))) return;
  const r = {at, v: VER, f: w[1] || '', l: +w[2] || 0, c: +w[3] || 0, n: code || (e && e.name) || typeof e, m: bare(e && e.message), d: DEV, s: /^#(plan|city|input)/.exec(location.hash)?.[1] || 'now'}, k = [at, r.f, r.l, r.c, r.n].join(); if (told.has(k)) return;
  told.add(k); due = [...due, r].slice(-5); store.set('oops', JSON.stringify(due)); clearTimeout(soon); soon = setTimeout(tell, 1500);
}
async function tell() {
  if (!due.length || navigator.onLine === false) return; const list = due; due = []; store.set('oops', '');
  try { await call({op: 'log', list}); } catch (e) { if (!(e && e.code)) { due = [...list, ...due].slice(-5); store.set('oops', JSON.stringify(due)); } }
}
if (WEB) { window.addEventListener('error', e => oops('page', e.error || {name: 'Error', message: e.message}, e.error ? '' : `${e.filename}:${e.lineno}:${e.colno}`)); window.addEventListener('unhandledrejection', e => oops('page', e.reason)); }
async function call(body) {
  const r = await fetch(API, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({k: KEY, ...body}), signal: AbortSignal.timeout ? AbortSignal.timeout(40000) : undefined}), j = await r.json();
  if (j.err) throw {...j, code: j.err}; return j;
}
async function sql(query) {
  const mcp = await use('mcp'); if (!mcp) throw {code: 'blocked_by_policy'};
  const m = JSON.stringify(await mcp.callTool(LIVE.server, LIVE.tool, {project_id: LIVE.project, query})).match(/FLT@@([A-Za-z0-9+/=]+)@@/); if (!m) throw {code: 'tool_error'};
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))));
}
const owner = async p => { const j = await sql(`select flight.owner(convert_from(decode('${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(p))))}','base64'),'UTF8')::jsonb) as r -- ${Date.now()}`); if (j.err) throw {...j, code: j.err}; return j; };
const flatKey = v => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x));
function take(j) {
  const changed = flatKey(j.months) !== flatKey(S.months) || flatKey(j.plans || []) !== flatKey(S.rawPlans || []);
  S.months = j.months; S.srv = j.live || {}; S.hint = j.hint || S.hint; S.url = j.url || S.url; S.rawPlans = j.plans || []; S.codes = j.codes || {}; S.open = !!j.open; S.txt = j.txt || null; S.loaded = true; S.fail = '';
  if (S.tok && S.at && !S.open) { S.tok = ''; store.set('tok', ''); }
  for (const [c, v] of Object.entries(j.guides || {})) if (Array.isArray(v) && !CITIES[c]) window.EXTRA[c] = v;
  rebuild(); render(); return changed;
}
async function pull() {
  if (S.pulling || document.hidden) return; if (WEB && navigator.onLine === false) { if (!S.loaded) S.fail = '처음 한 번은 인터넷에 연결하고 열어 주세요. 그다음부터는 비행기 모드에서도 열려요.'; S.cut = true; return render(); } S.pulling = true; const had = S.at, rev = S.rev;
  try {
    const t = S.tok, j = WEB ? await call({op: 'get', tok: t || undefined}) : await owner({op: 'get'}); if ((WEB && t !== S.tok) || rev !== S.rev) { S.pulling = false; return; } // 받는 사이에 저장했으면 옛 답이다
     if (!j || !j.months) throw {code: 'server'}; S.at = Date.now(); // 모양이 틀린 답으로 지금 보이는 스케줄을 지우지 않는다
    S.cut = false; S.got = S.at; if (WEB) { store.set('snap', JSON.stringify(plain(j))); store.set('got', String(S.at)); } else mirror(j);
    if (take(j) && had) toast('스케줄이 새로 바뀌었어요'); tell();
  } catch (e) {
    oops('pull', e);
    if (WEB && e && e.code === 'key') { S.fail = '이 링크는 더 이상 쓸 수 없어요. 새 링크를 받아 주세요.'; S.loaded = false; store.set('snap', ''); render(); }
    else if (WEB) { S.cut = !(e && e.code && e.code !== 'server'); if (!S.loaded) S.fail = '서버에 연결하지 못했어요. 1분마다 다시 시도할게요.'; render(); }
  }
  S.pulling = false;
}
// 이 기기에 남겨 두는 사본
const plain = j => ({months: j.months, live: j.live, guides: j.guides, codes: j.codes, hint: j.hint, plans: (j.plans || []).filter(p => !p.own).map(({id, own, ...p}) => p)});
const shown = () => plain({months: S.months, live: S.srv, guides: {}, codes: S.codes, hint: S.hint, plans: S.rawPlans});
// Claude 버전에 남겨 두는 사본. 커넥터를 허용하기 전에도 바로 보이게 한다
async function mirror(j) { if (!S.db || !S.copy) return; for (const [m, v] of Object.entries(j.months)) if (flatKey(v) !== flatKey(S.copy[m])) await S.db.doc('roster/' + m).set(v).catch(() => {}); }
const why = e => ({pin: `비밀번호가 맞지 않아요. ${e.left}번 더 틀리면 잠시 잠겨요.`, locked: `여러 번 틀려서 잠겼어요. ${span((e.sec || 60) * 1000)} 뒤에 다시 넣어 주세요.`, again: '비밀번호를 다시 넣어 주세요.', stay: '아직 저장하지 않았어요.', bad: '저장할 수 없는 내용이 있어요. 날짜와 시각을 확인해 주세요.', not_granted: '저장하려면 Supabase 연결을 허용해 주세요.', approval_required: '저장하려면 Supabase 연결을 허용해 주세요.', consent_required: '저장하려면 Supabase 연결을 허용해 주세요.'}[e && e.code] || (navigator.onLine === false ? '인터넷에 연결되면 저장할 수 있어요.' : '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.'));
// 두 사람이 다른 기기에서 고쳐도 서로의 것을 모르고 덮어쓰지 않게, 고치기 시작할 때 보고 있던 내용(was)을 함께 보낸다. 그사이 바뀌었으면 서버가 저장하지 않고 clash로 알려 준다
const seen = (ks, from) => Object.fromEntries(ks.map(k => [k, (from || S.raw)[k] || []]));
async function saveDays(map, msg, was, add) {
  was = was || seen(Object.keys(map));
  for (;;) {
    try { await put({op: 'save', days: map, was}); break; } catch (e) {
      if (!e || e.code !== 'clash') throw e;
      const ks = Object.keys(e.days || {}).sort(), its = l => (l.length ? l.map(mean).map(itemText) : ['비어 있음']), a = await pickSide(ks.map(k => [mdw(Date.parse(k + 'T12:00Z'), 'UTC'), its(e.days[k]), its(map[k])]), add);
      if (!a) throw {code: 'stay'};
      if (a === 'mine') { was = {...was, ...e.days}; continue; }
      map = Object.fromEntries(Object.entries(map).filter(([k]) => !ks.includes(k))); const n = Object.keys(map).length; if (!n) { await pull(); toast('저장된 내용을 그대로 뒀어요'); return false; } msg = `나머지 ${n}일치를 저장했어요`;
    }
  }
  const ks = Object.keys(map), back = seen(ks, was), now = seen(ks); toast(msg || '저장했어요', () => saveDays(back, '되돌렸어요', now));
}
// 어느 쪽을 남길지 고른다: 'mine', 'keep', 그냥 닫으면 null
const pickSide = (rows, add) => new Promise(ok => {
  const d = document.createElement('dialog'); d.className = 'side'; d.setAttribute('aria-labelledby', 'side-t');
  d.innerHTML = `<form method="dialog"><h2 id="side-t" style="font-size:28px">${add ? '이미 일정이 있는 날이에요' : '그사이 내용이 바뀌었어요'}</h2><p>${add ? '' : '이 화면을 연 뒤에 다른 기기에서 먼저 저장했어요. '}어느 쪽을 남길지 골라 주세요.</p><ul>${rows.map(([t, a, b]) => `<li><b>${esc(t)}</b><dl><dt>지금 저장된 내용</dt><dd>${a.map(esc).join('<br>')}</dd><dt>넣으려는 내용</dt><dd>${b.map(esc).join('<br>')}</dd></dl></li>`).join('')}</ul><div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn" value="keep">지금 내용 그대로 두기</button><button class="btn line" value="mine">넣으려는 걸로 바꾸기</button></div></form>`;
  d.onclose = () => { d.remove(); ok(d.returnValue || null); }; document.body.append(d); d.showModal();
});
// 비밀번호를 확인한 화면에서만 되는 요청. 확인한 지 오래되었으면 다시 묻는 화면으로 돌린다
async function gate(at, go) { try { return await go(); } catch (e) { oops(at, e); if (WEB && e && e.code === 'again') { S.pinNote = why(e); S.at = Date.now(); take(shown()); } throw e; } }
// 고친 내용을 서버에 보낸다
const put = body => gate(body.op, async () => { const j = WEB ? await call({...body, tok: S.tok}) : await owner(body); S.at = Date.now(); if (!WEB) { store.set('live', '1'); await mirror(j); } S.rev = (S.rev || 0) + 1; take(j); return j; });
async function savePlan(p, msg, was) {
  const old = p.gone ? S.rawPlans.find(x => x.id === p.gone) : p.id && S.rawPlans.find(x => x.id === p.id), had = new Set(S.rawPlans.map(x => x.id));
  let j; const it = x => (x ? [`${city(x.code).name}, ${[...new Set([x.a, x.z])].map(k => mdw(Date.parse(k + 'T12:00Z'), 'UTC')).join('부터 ')}${x.z === x.a ? '' : '까지'}`, ...(x.memo ? [x.memo] : [])] : ['지움']);
  for (;;) {
    try { j = await put({op: 'plan', plan: p, ...(was ? {was} : {})}); break; } catch (e) {
      if (!e || e.code !== 'clash') throw e;
      const a = await pickSide([[city((e.plan || was).code).name, it(e.plan), it(p.gone ? null : p)]]); if (!a) throw {code: 'stay'};
      if (a === 'keep') { await pull(); return toast('저장된 내용을 그대로 뒀어요'); } was = e.plan;
    }
  }
  const now = p.gone || p.id ? null : j.plans.find(x => !had.has(x.id));
  toast(msg || (p.gone ? '지웠어요' : '저장했어요'), old ? () => savePlan(old, '되돌렸어요', p.gone ? null : j.plans.find(x => x.id === p.id)) : now ? () => savePlan({gone: now.id}, '되돌렸어요') : null);
}
async function saveWord(code, w, msg) {
  const old = S.codes[code]; await put({op: 'code', word: {code, ...w}}); S.ask = '';
  toast(msg || '기억해 둘게요', () => saveWord(code, old || {}, '되돌렸어요'));
}
// 고치기를 마치고 화면을 잠근다
function shut(quiet) {
  if (!WEB || !S.tok) return; const tok = S.tok, keep = shown();
  S.tok = ''; store.set('tok', ''); S.sel = null; S.town = ''; S.wx = {}; S.ask = ''; S.pinNote = ''; for (const d of ['dlg', 'guide']) if ($(d).open) $(d).close(); $('dlg').innerHTML = $('guide').innerHTML = ''; $('toast').hidden = true; $('toast').innerHTML = '';
  inputKey = ''; for (const n of ['trip', 'tiles', 'wear', 'pack', 'sky', 'quick', 'plan', 'cities', 'input']) { $(n).innerHTML = ''; delete $(n).dataset.k; delete $(n).dataset.c; }
  take(keep); call({op: 'out', tok}).catch(() => {}); if (!quiet) toast('화면을 잠갔어요');
}

// ── 실시간: Supabase에 만들어 둔 함수가 홍콩공항 기록과 위치 신호를 모아 온다 ──
const ERR = {
  not_granted: '연결을 허용하지 않아서 예정 시각으로 보여 드려요.', approval_required: '연결 허용이 필요해요. 버튼을 다시 누르고 허용을 선택해 주세요.',
  not_in_manifest: '연결을 허용하지 않아서 예정 시각으로 보여 드려요.', consent_required: '연결 허용이 필요해요. 버튼을 다시 누르고 허용을 선택해 주세요.',
  server_not_connected: 'Claude 설정의 커넥터에서 Supabase 연결을 확인해 주세요.', needs_reauth: 'Claude 설정의 커넥터에서 Supabase에 다시 로그인해 주세요.',
  tool_error: '추적 서버가 쉬고 있을 수 있어요. Supabase에서 이 프로젝트를 깨워 주세요.', blocked_by_policy: '이 화면에서는 실시간 연결을 쓸 수 없어요.'};
const inWindow = l => { const n = Date.now(); return n > l.dep - 26 * HOUR && l.dep > n - 40 * DAY; };
async function refresh(l, quiet) {
  if (S.busy) return; if (WEB && navigator.onLine === false) { if (!quiet) toast('인터넷에 연결되면 새로 받아 올게요'); return; } S.busy = true; if (!quiet) S.note = '공항 기록과 위치를 확인하고 있어요.'; render();
  try {
    const iso = t => new Date(t).toISOString(), old = liveOf(l), reg = old && old.plane && old.plane.reg;
    if (!/^CX\d{1,4}$/.test(l.no) || !/^[A-Z]{3}$/.test(l.from + '') || !/^[A-Z]{3}$/.test(l.to + '') || !/^\d{4}-\d\d-\d\d$/.test(l.date)) throw {code: 'skip', message: '캐세이퍼시픽 편명만 추적할 수 있어요.'};
    const o = WEB ? await call({op: 'live', no: l.no, day: l.date, from: l.from, to: l.to, dep: iso(l.dep), arr: iso(l.arr)}) :
      await sql(`select flight.live('${l.no}','${l.date}','${l.from}','${l.to}','${iso(l.dep)}','${iso(l.arr)}',${/^[A-Z0-9-]{3,8}$/.test(reg || '') ? `'${reg}'` : 'null'}) as r -- ${Date.now()}`);
    const doc = {hk: o.hk || (old && old.hk) || null, hkAt: o.hkAt || null, plane: o.plane || null, trail: (o.trail || []).map(p => ({p})), at: Date.now()};
    if (WEB) S.srv[l.id] = doc; else { await S.db.doc('live/' + l.id).set(doc); if (store.get('live') !== '1') { store.set('live', '1'); pull(); } }
    S.web = false;
    S.note = o.hit === false && Date.now() > l.dep && Date.now() < l.arr + HOUR ? '지금은 위치 신호가 잡히지 않아요. 바다나 산 위에서는 자주 끊겨요.' : '';
  } catch (e) {
    const c = e && e.code;
    if (!quiet) { S.note = c === 'skip' ? e.message : ERR[c] || '지금은 실시간 정보를 가져오지 못했어요. 잠시 뒤 다시 눌러 주세요.'; S.web = !WEB && c !== 'skip'; }
    else if (['not_granted', 'approval_required', 'consent_required', 'not_in_manifest'].includes(c)) store.set('live', '0');
  }
  S.busy = false; render();
}
const flat = d => d && {...d, trail: (d.trail || []).map(t => (Array.isArray(t) ? t : t.p))};
function auto() {
  if ((!WEB && store.get('live') !== '1') || (WEB && navigator.onLine === false) || document.hidden || S.busy || !S.loaded) return;
  const n = Date.now(), at = x => (liveOf(x) || {}).at || 0, l = S.legs.find(x => n > (x.ds || x.dep) - HOUR && n < x.arr + 5 * HOUR && !(liveNow(x) || {}).arrReal);
  if (l) { if (n - at(l) > 3 * MIN) refresh(l, true); return; }
  // 끝난 비행인데 최종 기록이 없으면 한 번 더 받아 온다
  const p = S.legs.find(x => n > x.arr + 2 * HOUR && n < x.arr + 12 * DAY && !S.tried[x.id] && !/^(dep|at gate|cancel)/i.test(((liveOf(x) || {}).hk || {}).status || ''));
  if (p) { S.tried[p.id] = 1; refresh(p, true); }
}
const liveNow = l => effWith(l, x => flat(liveOf(x)), Date.now());
async function askWeb(l) {
  const sample = await use('sample'); if (!sample) { S.note = 'Claude 검색도 이 화면에서는 쓸 수 없어요. 아래 추적 사이트를 열어 주세요.'; return render(); }
  S.busy = true; S.note = 'Claude가 운항 정보를 검색하고 있어요. 1분쯤 걸릴 수 있어요.'; render();
  try {
    const r = await sample(`Cathay Pacific flight ${l.no} from ${l.from} to ${l.to}, scheduled to depart on ${l.date} (local date). Search the web for its live status on that exact date: actual or estimated departure and arrival, delay, cancellation. Answer in Korean, at most 3 short polite sentences, plain text, times in local time of each airport. If you cannot find that date, say so and do not guess.`, {webSearch: true, cache: false});
    S.note = r.text; S.srcs = (r.sources || []).filter(s => /^https:\/\//.test(s.url)).slice(0, 3);
  } catch (e) { S.note = e && e.code === 'rate_limited' ? 'Claude 사용 한도에 걸렸어요. 나중에 다시 눌러 주세요.' : '검색하지 못했어요. 아래 추적 사이트를 열어 주세요.'; }
  S.busy = false; render();
}

// ── 지금 화면 ──
const dayWord = (ms, tz) => { const h = parts(ms, tz).h; return h < 6 ? '새벽' : h < 11 ? '아침' : h < 17 ? '낮' : h < 21 ? '저녁' : '밤'; };
const tzDiff = (tz, ms) => { const d = (tzOffset(tz, ms) - tzOffset(home(), ms)) / MIN; const N = homeName(); if (!d) return `${josa(N, '과', '와')} 같은 시간`; const a = Math.abs(d), t = `${Math.floor(a / 60) ? Math.floor(a / 60) + '시간' : ''}${a % 60 ? (a >= 60 ? ' ' : '') + a % 60 + '분' : ''}`; return `${N}보다 ${t} ${d < 0 ? '느려요' : '빨라요'}`; };
const about = e => (e.arrWhy === 'hk' ? '' : '약 ');
const relDay = (key, now) => { const d = dayDiff(dateKey(now, home()), key); return d === 0 ? '오늘' : d === 1 ? '내일' : d === 2 ? '모레' : d > 0 ? `${d}일 뒤` : d === -1 ? '어제' : `${-d}일 전`; };
const KIND = {turn: '턴', layover: '레이오버', open: '돌아오는 편 미입력'};

function current(now) { return whereNow(now, S.legs, S.trips, S.days, l => flat(liveOf(l)), S.plans); }
const planTag = p => (p.kr ? '한국' : '여행'), planDays = p => (p.a === p.z ? `${dayKo(p.a)} 하루` : `${dayKo(p.a)}부터 ${dayKo(p.z)}까지`), ownTag = p => (p.own && S.txt ? ` <span class="pill own">${esc(S.txt.tag)}</span>` : '');
function view(now) {
  const w = current(now), pl = S.sel && S.plans.find(x => x.key === S.sel); if (pl) return w.plan === pl ? {...w, live: true} : {s: 'peekplan', plan: pl, code: pl.code, live: false};
  const l = S.sel && S.legs.find(x => x.id === S.sel);
  if (!l || (w.leg && w.leg.id === l.id && w.s !== 'off' && w.s !== 'home' && w.s !== 'leave')) return {...w, live: true};
  return {s: 'peek', leg: l, trip: l.trip, eff: liveNow(l), code: l.to === BASE ? l.from : l.to, live: false};
}
function words(v, now) {
  const l = v.leg, e = v.eff, N0 = nick(), N = josa(N0, '은', '는'), c = city(v.code), H = home();
  if (v.s === 'air') {
    const left = e.arr - now, late = e.arrLate >= 10 ? `예정보다 ${e.arrLate}분쯤 늦어요.` : e.arrLate <= -10 ? `예정보다 ${-e.arrLate}분쯤 빨라요.` : '';
    return [`${N} 지금 하늘 위`, l.to === BASE ? '홍콩으로 돌아오는 중' : `${ro(c.name)} 날아가는 중`, left > 0 ? `${about(e)}${span(left)} 뒤 도착해요. ${homeName()} 시각 ${hm(e.arr, H)}${l.b.tz !== H ? `, 현지 ${hm(e.arr, l.b.tz)}` : ''}. ${late}` : `${c.name}에 도착했을 시각이에요.`];
  }
  if (v.s === 'duty') return [`${N} 지금 ${city(v.code).name}에서`, '비행 준비 중', `${l.no} ${l.b.name}행, ${homeName()} 시각 ${hm(e.dep, H)}에 이륙할 예정이에요.${e.hk && e.hk.k === 'text' ? ` 공항 안내는 "${e.hk.ko}"예요.` : ''}`];
  if (v.s === 'cancel') return [`${N} 지금 ${c.name}에서`, '비행이 결항됐어요', `${l.no} ${l.b.name}행이 뜨지 않아요. 바뀐 스케줄은 아직 들어오지 않았어요.`];
  if (v.s === 'turn') return [`${N} 지금 턴 비행 중`, `${c.name} 공항에서 대기 중`, `밖으로 나가지 않고 ${homeName()} 시각 ${hm(e.dep, H)}에 ${ro(l.b.name)} 돌아가요.`];
  if (v.s === 'after') return [`${N} 방금`, `${c.name}에 도착했어요`, `비행기에서 내려 퇴근하는 중이에요.`];
  if (v.s === 'stay') return [`${N} 지금 레이오버`, `${c.name}에서 쉬는 중`, `${mdw(v.stop.to, c.tz)} ${hm(v.stop.to, c.tz)}(현지)에 다시 출근해요. ${span(v.stop.to - now)} 남았어요.`];
  if (v.plan) {
    const p = v.plan, C = p.c.name, till = `${dayKo(p.z)}${p.zt ? ' ' + p.zt : ''}까지 있어요.`, memo = p.memo ? ` ${p.memo}` : '', nl = v.next;
    if (v.s === 'go') return [`${N} 오늘`, p.kr ? `${C} 가는 날` : `${ro(C)} 떠나는 날`, `현지 시각 ${p.at}쯤 도착해서 ${till}${memo}`];
    if (v.s === 'away') return [`${N} 지금`, p.kr ? `${C}에서 쉬는 중` : `${C} 여행 중`, `${till}${memo}`];
    if (v.s === 'back') return [`${N} 오늘`, '홍콩으로 돌아가는 날', nl ? `다음 비행은 ${relDay(dateKey(nl.ds || nl.dep, nl.a.tz), now)}, ${nl.no} ${nl.b.name}행이에요.` : ''];
    return [`${dayKo(p.a)}, ${relDay(p.a, now)}`, now >= p.to ? `${C}에 다녀왔어요` : p.kr ? `${C}에 오는 날` : `${C} 여행`, `${planDays(p)}${p.a === p.z ? ' 다녀와요.' : ' 있어요.'}${memo}`];
  }
  if (v.s === 'peek') {
    const past = now > e.arr, k = l.trip.kind;
    return [`${mdw(l.ds || l.dep, l.a.tz)}, ${relDay(dateKey(l.ds || l.dep, l.a.tz), now)}`, past ? (l.to === BASE ? '홍콩으로 돌아온 비행' : `${l.b.name}에 다녀온 비행`) : l.to === BASE ? '홍콩으로 돌아오는 비행' : `${ro(l.b.name)} 떠나는 비행`, `${l.no}, ${KIND[k]}. ${homeName()} 시각으로 ${hm(e.dep, H)} 이륙, ${hm(e.arr, H)} 도착${past && e.arrReal && e.arrLate >= 10 ? `. ${e.arrLate}분 늦었어요` : past ? '' : ' 예정'}.`];
  }
  const nx = l ? `다음 비행은 ${relDay(dateKey(l.ds || l.dep, l.a.tz), now)}, ${l.no} ${l.b.name}행이에요.` : '예정된 비행이 아직 없어요.';
  if (v.s === 'off') return [`${N} 오늘`, v.item.n || '쉬는 날', nx];
  if (v.s === 'leave') return [`${N} 오늘`, `${v.item.n || '휴가'} 중`, nx];
  if (v.s === 'etc') return [`${N} 오늘`, v.item.n ? `${josa(v.item.n, '이', '가')} 있는 날` : `근무 코드 ${v.item.code}`, nx];
  if (v.s === 'home') return v.day === 'soon' ? [`${N} 오늘`, '비행 있는 날', `${homeName()} 시각 ${hm(l.ds || l.dep, H)}에 ${l.ds ? '출근해요' : '이륙해요'}. ${l.no} ${l.b.name}행이에요.`] : [`${N} 오늘`, v.day === 'done' ? '비행을 마쳤어요' : '비행 없는 날', nx];
  return l ? [`${N0}의 다음 비행`, `${relDay(dateKey(l.ds || l.dep, l.a.tz), now)} ${l.b.name}행`, nx] : ['오늘 스케줄이 없어요', '다음 스케줄을 넣어 주세요', WEB ? '수정 화면에서 넣을 수 있어요.' : '캡처를 올리면 Claude가 읽어서 채워요.'];
}
function sourceLine(v, now) {
  if (cut() && S.loaded) return esc(`${cutLine()}${v.s === 'air' ? ' 비행기 위치는 예정 시각으로 계산했어요.' : ''}`);
  if (S.note) return esc(S.note) + (S.srcs && S.srcs.length ? ' ' + S.srcs.map(s => `<a href="${esc(s.url)}">${esc(s.title || '출처')}</a>`).join(', ') : '');
  const e = v.eff; if (!e || !v.leg) return '';
  const p = e.pos, H = home();
  if (v.s === 'air' && p && p.fresh) return `${hm(p.at, H)} 기준 실제 위치예요. 고도 ${Math.round(p.alt * .3048 / 100) * 100}m, 시속 ${Math.round(p.gs * 1.852 / 10) * 10}km, 남은 거리 ${Math.round(p.left / 10) * 10}km.`;
  if (e.hk && e.hk.ms) return `홍콩공항 기록: ${esc(e.hk.ko)}${v.leg.from === BASE ? ` (예정 ${hm(v.leg.dep, 'Asia/Hong_Kong')})` : ` (예정 ${hm(v.leg.arr, 'Asia/Hong_Kong')})`}, 홍콩 시각.`;
  if (v.s === 'air') return `예정 시각으로 계산한 위치예요. ${liveOf(v.leg) ? '새로고침을' : '실시간 확인을'} 누르면 실제 위치를 찾아봐요.`;
  return '';
}
function renderNow() {
  const now = Date.now(); for (const i of ['clocks', 'trip', 'wear', 'pack', 'tiles', 'sky']) $(i).classList.toggle('wait', !S.loaded);
  if (!S.loaded) { $('head').textContent = S.fail ? '잠시만요' : '스케줄을 불러오고 있어요'; $('sub').textContent = S.fail; $('eyebrow').textContent = '그녀의 비행'; paint({now, a: city('HKG')}); return; }
  const v = view(now), [a, b, c] = words(v, now), l = v.leg;
  $('eyebrow').textContent = a; $('head').textContent = b.replace(/ (중|날)$/, '\u00a0$1'); $('sub').textContent = c;
  const cs = l && `CPA${l.no.replace(/\D/g, '')}`;
  $('cta').innerHTML = v.plan ? (v.live ? '' : '<button class="btn" id="b-now">지금으로</button>') + `<a class="btn line" href="#city-${esc(v.plan.code)}">도시 안내</a>` : !l ? '<a class="btn" href="#input">스케줄 넣기</a>' : (inWindow(l) ? `<button class="btn" id="b-live" ${S.busy ? 'disabled' : ''}>${ACT.re}${S.busy ? '확인 중' : liveOf(l) ? '새로고침' : '실시간 확인'}</button>` : '') + (S.web ? `<button class="btn line" id="b-web" ${S.busy ? 'disabled' : ''}>Claude로 검색</button>` : '') + (S.sel && !v.live ? '<button class="btn line" id="b-now">지금으로</button>' : `<a class="btn line" href="https://www.flightradar24.com/data/flights/${esc(l.no.toLowerCase())}">지도에서 추적</a>`);
  if ($('b-live')) $('b-live').onclick = () => { S.srcs = null; if (WEB || store.get('live') === '1') pull(); refresh(l); }; // 위치만이 아니라 스케줄도 새로 받는다
  if ($('b-web')) $('b-web').onclick = () => askWeb(l);
  if ($('b-now')) $('b-now').onclick = () => { S.sel = null; S.note = ''; render(); };
  $('src').innerHTML = sourceLine(v, now);
  // 빠른 카드
  const every = [...S.legs.map(x => ({x, t: x.dep, z: liveNow(x).arr})), ...S.plans.map(p => ({p, t: p.from, z: p.to}))].sort((a, b) => a.t - b.t), at0 = every.findIndex(q => (!v.live && (q.p ? q.p === v.plan : q.x === l)) || (v.live && q.z + HOUR > now));
  const from = Math.max(0, v.live ? at0 : at0 - 1), list = every.slice(from, from + 7), act = v.plan ? v.plan.key : l && l.id, box = $('quick'), sx = box.scrollLeft;
  box.innerHTML = list.map(({x, p}) => { if (p) { const f = Math.max(0, Math.min(1, (now - p.from) / (p.to - p.from))); return `<button data-id="${esc(p.key)}" aria-pressed="${p.key === act}"><span>${mdw(p.d0, p.c.tz)}</span><b>${p.kr ? '한국 가는 날' : '놀러 가는 날'}<br>${esc(p.c.name)}</b><span class="num">${p.a === p.z ? '하루' : `${dayDiff(p.a, p.z)}박 ${dayDiff(p.a, p.z) + 1}일`}</span><i><u style="width:${Math.round(f * 100)}%"></u></i></button>`; } const e = liveNow(x), f = now < e.dep ? 0 : now > e.arr ? 1 : fraction(x, e, now); return `<button data-id="${esc(x.id)}" aria-pressed="${x.id === act}"><span>${mdw(x.ds || x.dep, x.a.tz)}</span><b>${esc(x.a.name)}<br>→ ${esc(x.b.name)}</b><span class="num">${esc(x.no)} ${hm(x.dep, x.a.tz)}</span><i><u style="width:${Math.round(f * 100)}%"></u></i></button>`; }).join('');
  box.scrollLeft = sx; box.querySelectorAll('button').forEach(q => q.onclick = () => { S.sel = q.dataset.id; S.note = ''; S.web = false; render(); });
  // 지도
  const e = v.eff, air = v.s === 'air', stay = v.s === 'stay' || v.s === 'after';
  paint(v.plan ? {now, a: v.s === 'away' ? null : v.s === 'back' ? v.plan.c : city(BASE), b: v.s === 'back' ? city(BASE) : v.plan.c} : {now, a: l ? (stay && v.s === 'stay' ? null : l.a) : city('HKG'), b: v.s === 'stay' ? city(v.code) : l && l.b, frac: air ? v.frac : null, pos: air && e.pos && e.pos.fresh && !e.pos.ground ? e.pos : null, trail: air && l ? (flat(liveOf(l)) || {}).trail : null});
  renderClocks(v, now); renderTrip(v, now); renderWear(now); renderPack(now); renderTiles(v); renderSky(now);
}
let lastMap = null;
function paint(o) { lastMap = o; const h = $('hero').getBoundingClientRect(), s = $('stage').getBoundingClientRect(); drawMap($('globe'), {x: s.left - h.left, y: s.top - h.top, w: s.width, h: s.height}, o); }

function renderClocks(v, now) {
  const f = v.trip ? v.trip.code : v.code, codes = [...new Set([v.s === 'off' || v.s === 'home' || v.s === 'leave' ? null : v.code, f, BASE].filter(Boolean))].filter(c => city(c).tz !== home());
  const seen = new Set(), rows = [[homeName(), home()], ...codes.filter(c => !seen.has(city(c).tz) && seen.add(city(c).tz)).map(c => [city(c).name, city(c).tz])];
  $('clocks').innerHTML = rows.slice(0, 3).map(([n, tz], i) => `<div><p class="eyebrow">${esc(n)}</p><b>${hm(now, tz)}</b><p class="soft">${mdw(now, tz)}, ${dayWord(now, tz)}${i ? `<br>${tzDiff(tz, now)}` : ''}</p></div>`).join('');
}
function renderTrip(v, now) {
  const t = v.trip, el = $('trip'), p = v.plan; el.hidden = !t && !p; if (p) {
    const z = p.c.tz, H = home(), one = (k, hm0, ms, n) => `<li><h3>${dayKo(k)}${k === dateKey(now, z) ? '<span class="pill layover">오늘</span>' : ''}</h3><ol class="steps"><li class="${now >= ms ? 'done' : ''}">${hm0 ? `<span class="at"><b>${hm0}</b>${z === H ? '' : `<small>${homeName()} ${hm(ms, H)}</small>`}</span>` : ''}<span class="what"${hm0 ? '' : ' style="grid-column:2/5"'}>${n}</span></li></ol></li>`, n = dayDiff(p.a, p.z);
    el.innerHTML = `<span class="pill away">${planTag(p)}</span>${ownTag(p)}<h2 style="margin-top:12px">${esc(p.c.name)}에 ${n ? `${n}박 ${n + 1}일 있어요` : '하루 다녀와요'}</h2><p class="lead">${esc(p.memo || (p.kr ? '비행 말고 쉬러 한국에 오는 일정이에요.' : '비행 말고 쉬는 날에 놀러 가는 일정이에요.'))}</p><ol class="daybox">${one(p.a, p.at, p.from, `${esc(p.c.name)} 도착`)}${n || p.zt ? one(p.z, p.zt, p.to, `${esc(p.c.name)}에서 출발`) : ''}</ol>${can() && p.id ? '<p style="margin-top:16px"><button class="btn line small" id="p-edit">고치기</button></p>' : ''}`;
    if ($('p-edit')) $('p-edit').onclick = () => editPlan(p); return;
  }
  if (!t) return;
  const c = city(t.code), H = home();
  const title = t.kind === 'turn' ? `${c.name}에 갔다가 바로 돌아와요` : t.kind === 'layover' ? `${c.name}에서 ${span(t.stay)} 머물러요` : `${ro(c.name)} 가는 비행이에요`;
  const why = t.kind === 'turn' ? `턴은 도착한 공항에서 짧게 준비하고 같은 날 되돌아오는 비행이에요. 공항에 있는 시간은 ${span(t.stay)}이에요.` : t.kind === 'layover' ? `레이오버는 현지에서 자고 오는 비행이에요. ${mdw(t.main.from, c.tz)} ${hm(t.main.from, c.tz)}부터 ${mdw(t.main.to, c.tz)} ${hm(t.main.to, c.tz)}까지 현지에서 쉴 수 있어요.` : '돌아오는 편이 스케줄에 없어서 턴인지 레이오버인지 아직 알 수 없어요.';
  const ev = [];
  t.legs.forEach((l, i) => {
    const e = liveNow(l), chip = (real, sched, isReal, why) => { const d = Math.round((real - sched) / MIN); return !why ? '' : isReal ? (d >= 10 ? `<em class="late">${span(d * MIN)} 늦음</em>` : d <= -10 ? `<em>${span(-d * MIN)} 일찍</em>` : '<em>제시간</em>') : now > real + 2 * HOUR ? `<em class="soft">추정</em>` : d >= 10 ? `<em class="late">${span(d * MIN)} 지연 예상</em>` : `<em>예상</em>`; };
    if (l.ds) ev.push([l.ds, `${l.a.name} 출근`, '', l.a.tz, '']);
    ev.push([e.dep, `${l.a.name} 이륙`, `${l.no} ${l.b.name}행${l.tag ? `, ${l.tag}` : ''}`, l.a.tz, e.cancel ? '<em class="late">결항</em>' : chip(e.dep, l.dep, e.depReal, e.depWhy === 'adsb' ? '' : e.depWhy) || (l.est && l.est.includes('dep') ? '<em class="soft">추정</em>' : '')]);
    ev.push([e.arr, `${l.b.name} 도착`, '', l.b.tz, chip(e.arr, l.arr, e.arrReal, e.arrWhy) || (l.est && l.est.includes('arr') ? '<em class="soft">추정</em>' : '')]);
    if (l.de) ev.push([Math.max(l.de, e.arrWhy ? e.arr + 30 * MIN : 0), `${l.b.name} 퇴근`, i === t.legs.length - 1 && l.to === BASE ? '이번 비행 끝' : '', l.b.tz, '']);
  });
  // 현지 날짜마다 한 칸. 일정이 없는 날도 빈 칸으로 남긴다.
  const box = [];
  for (const x of ev) {
    const k = dateKey(x[0], x[3]), p = box[box.length - 1];
    if (!p || p.k !== k) {
      for (let d = p && addDays(p.k, 1); d && d < k; d = addDays(d, 1)) box.push({k: d, tz: p.tz, ev: []});
      box.push({k, tz: x[3], ev: [], back: p && k < p.k});
    }
    const q = box[box.length - 1]; q.ev.push(x); q.tz = x[3];
  }
  const dayName = k => { const [, m, d] = k.split('-').map(Number); return `${m}월 ${d}일 ${WD[new Date(k + 'T00:00Z').getUTCDay()]}요일`; };
  const korea = (ms, k) => { const h = dateKey(ms, H); return `${homeName()} ${h === k ? '' : `${+h.slice(8)}일 `}${hm(ms, H)}`; };
  el.innerHTML = `<span class="pill ${t.kind}">${KIND[t.kind]}</span><h2 style="margin-top:12px">${esc(title)}</h2><p class="lead">${esc(why)}</p><p class="soft" style="margin-top:20px;font-size:14px">큰 시각은 그 도시의 현지 시각, 아래 작은 시각은 ${homeName()} 시각이에요.</p>
  <ol class="daybox">${box.map(q => { const today = q.k === dateKey(now, q.tz); return `<li class="${q.ev.length ? '' : 'blank'}"><h3>${dayName(q.k)}${today ? '<span class="pill layover">오늘</span>' : ''}</h3>${q.back ? '<p class="soft" style="font-size:14px">날짜변경선을 넘어서 현지 날짜가 하루 앞으로 돌아가요.</p>' : ''}${q.ev.length ? `<ol class="steps">${q.ev.map(([ms, n, sub, tz, chip]) => `<li class="${now >= ms ? 'done' : ''}"><span class="at"><b>${hm(ms, tz)}</b><small>${korea(ms, q.k)}</small></span><span class="what">${esc(n)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${chip}</li>`).join('')}</ol>` : '<span class="sr">일정 없음</span>'}</li>`; }).join('')}</ol>${t.legs.some(l => (l.est || []).length) ? '<p class="soft" style="font-size:14px;margin-top:12px">추정은 실제 기록이 없어서 출퇴근 시각과 운항표로 계산한 값이에요.</p>' : ''}`;
}
function tilesHtml(c) {
  const ul = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `<div class="tile jade"><p class="eyebrow">${esc(c.country)}</p><h3>${esc(c.name)}</h3><p class="big">${esc(c.desc)}</p></div>` + (c.unknown ? '' :
    `<div class="tile"><p class="eyebrow">먹거리</p><h3>거기 가면 이걸 먹어요</h3>${ul(c.eat)}</div><div class="tile"><p class="eyebrow">볼거리</p><h3>유명한 곳</h3>${ul(c.see)}</div><div class="tile warm"><p class="eyebrow">선물</p><h3>많이 사 오는 것</h3>${ul(c.gift)}</div><div class="tile"><p class="eyebrow">알아두면 좋은 점</p><h3>가기 전에 알면 재미있는 이야기</h3><p class="big">${esc(c.tip)}</p></div>`);
}
function renderTiles(v) {
  const el = $('tiles'), at = v.plan ? v.plan.code : v.trip && v.trip.code; el.hidden = !at; if (!at) return;
  const c = city(at); if (el.dataset.c === c.code + c.name) return; el.dataset.c = c.code + c.name;
  el.innerHTML = `<div class="row"><h2>${esc(josa(c.name, '은', '는'))} 이런 도시예요</h2></div><div class="car" tabindex="0" aria-label="${esc(c.name)} 안내">${tilesHtml(c)}</div>`;
}
// ── 옷차림과 챙길 옷 ──
const wxKey = (c, a, z) => (a ? `${c}:${a}:${z}` : c);
// 비행기 모드에서도 옷차림이 나오도록, 스케줄에 있는 도시의 예보를 이 기기에 남긴다
const wxTowns = () => new Set([BASE, 'ICN', ...S.trips.flatMap(t => t.stops.map(s => s.code)), ...S.rawPlans.filter(p => !p.own).map(p => p.code)]);
function keepWx(load) {
  if (!WEB) return;
  if (load) { try { for (const [c, o] of Object.entries(JSON.parse(store.get('wx')) || {})) if (o && o.v && Date.now() - o.at < 14 * DAY) S.wx[c] = {v: o.v, at: o.at, got: o.at}; } catch {} return; }
  const ok = wxTowns(); store.set('wx', JSON.stringify(Object.fromEntries(Object.entries(S.wx).filter(([k, o]) => ok.has(k) && o.v && o.got).map(([k, o]) => [k, {v: o.v, at: o.got}]))));
}
// 날씨는 서버가 받아 온다. 없으면 부르고, 오면 다시 그린다
function wx(c, a, z) {
  const k = wxKey(c, a, z), o = S.wx[k] || {}, age = Date.now() - (o.at || 0); if (!WEB && store.get('live') !== '1') return null;
  if (!o.busy && !(WEB && navigator.onLine === false) && age > (o.v ? 50 : o.bad ? 3 : 0) * MIN) {
    const box = S.wx[k] = {...o, busy: true, at: Date.now()};
    (WEB ? call({op: 'wx', c, a, z}) : owner({op: 'wx', c, a, z})).then(v => { box.v = v; box.bad = false; box.got = Date.now(); keepWx(); }, () => { box.bad = true; }).then(() => { box.busy = false; if (S.wx[k] === box && V.name === 'now') { renderWear(Date.now()); renderPack(Date.now()); } });
  }
  return o.v || null;
}
const wxBad = (c, a, z) => (S.wx[wxKey(c, a, z)] || {}).bad;
function hoursOf(w, tz, key, h0 = WEAR_FROM) {
  const out = []; for (let i = 0; i < w.f.length; i++) { const ms = (w.t0 + i * 3600) * 1000, p = parts(ms, tz); if (p.h >= h0 && p.h < WEAR_TO && dateKey(ms, tz) === key && w.f[i] != null) out.push({h: p.h, f: w.f[i], p: w.p ? w.p[i] : null, r: w.r[i] || 0, s: w.s[i] || 0}); } return out;
}
const mid = l => l.reduce((n, x) => n + x.f, 0) / l.length;
// 지금 입을 옷은 어느 도시, 어느 날 기준인가
function dressFor(now) {
  const w = current(now), l = w.leg, stop = l && l.trip.stops[l.trip.legs.indexOf(l)];
  if (w.s === 'stay' || w.s === 'after' || w.s === 'cancel') return {code: w.code, at: now};
  if (w.plan) return w.s === 'back' ? {code: BASE, at: now} : {code: w.plan.code, at: Math.max(now, w.plan.from)};
  if (w.s === 'turn' || (l && l.to === BASE && (w.s === 'air' || w.s === 'duty'))) return {code: BASE, at: Math.max(now, w.eff.arr)};
  if ((w.s === 'air' || w.s === 'duty') && stop && stop.kind === 'layover') return {code: l.to, at: Math.max(now, w.eff.arr)};
  return {code: BASE, at: now};
}
// 가방에 넣을 때는 옷걸이, 집게, 끈을 뺀다
const BARE = {jeans: [0, -3], cords: [0, -3], skirt: [0, -3], umbrella: [1], hat: [1], boots: [1], snowboots: [1], gloves: [1]};
const hang = (id, cls) => `<svg viewBox="0 0 100 100" class="${cls || ''}" aria-hidden="true">${(cls !== 'flat' && WEAR_HUNG.includes(id) ? WEAR_ART.hanger : []).concat(cls === 'flat' && BARE[id] ? WEAR_ART[id].slice(...BARE[id]) : WEAR_ART[id]).map(([p, c, w]) => (w ? `<path d="${p}" fill="none" stroke="${c}" stroke-width="${w}"/>` : `<path d="${p}" fill="${c}"/>`)).join('')}</svg>`;
// 하루 끝 무렵이면 다음 날을 보여 준다. 도착하는 날이면 도착한 뒤의 시간만 본다
function wearDay(code, at, now) {
  const c = city(code), w = wx(code); if (!w) return null; let key = dateKey(at, c.tz), p = parts(at, c.tz), h0 = WEAR_FROM, land = at > now;
  if (p.h >= (land ? 19 : 21)) { key = addDays(key, 1); land = false; } else if (land) h0 = Math.max(WEAR_FROM, p.h);
  const H = hoursOf(w, c.tz, key, h0); if (H.length < 2) return null; const y = hoursOf(w, c.tz, addDays(key, -1), h0), near = w.f[Math.round((now / 1000 - w.t0) / 3600)];
  return {key, H, land, diff: y.length === H.length ? Math.round(mid(H) - mid(y)) : 0, near, today: key === dateKey(now, c.tz)};
}
function nextAway(now) {
  const a = S.trips.filter(t => t.kind === 'layover' && t.start > now).map(t => ({code: t.code, from: t.main.from, a: dateKey(t.main.from, city(t.code).tz), z: dateKey(t.main.to, city(t.code).tz), go: t.start}));
  const b = S.plans.filter(p => p.d0 > now).map(p => ({code: p.code, from: p.from, a: p.a, z: p.z, go: p.from}));
  return [...a, ...b].sort((x, y) => x.go - y.go)[0] || null;
}
function townsFor(now) { const nx = nextAway(now), seen = new Set(); return [dressFor(now).code, BASE, 'ICN', nx && nx.code].filter(c => c && !seen.has(city(c).name) && seen.add(city(c).name)); }
function renderWear(now) {
  const el = $('wear'); if (!S.loaded) return; el.hidden = false;
  const d = dressFor(now), towns = townsFor(now);
  const code = towns.includes(S.town) ? S.town : d.code, c = city(code), r = wearDay(code, code === d.code ? d.at : now, now), pick = r && pickWear(r.H, S.adj);
  const pills = `<div class="towns" role="group" aria-label="도시 고르기">${towns.map(t => `<button data-t="${t}" aria-pressed="${t === code}">${esc(city(t).name)}${t === d.code ? '<i class="sr"> 지금 있는 도시</i>' : ''}</button>`).join('')}</div>`;
  const off = !WEB && store.get('live') !== '1', lost = off ? '서버에 연결하면 날씨에 맞는 옷이 나와요.' : cut() ? '인터넷에 연결되면 날씨에 맞는 옷이 나와요.' : wxBad(code) || (S.wx[code] && S.wx[code].v) ? '지금은 날씨를 가져오지 못했어요. 잠시 뒤 다시 보여 드릴게요.' : '날씨를 보고 옷을 고르고 있어요.';
  const h = parts(now, c.tz), key = JSON.stringify([code, towns, S.adj, pick || lost, r && [r.key, r.today, r.land, r.diff, r.near, r.today && h.h, Math.floor(h.mi / 15)]]); if (el.dataset.k === key) return; el.dataset.k = key;
  let html = '';
  if (!pick) html = `${pills}<h2>${esc(c.name)} 옷차림</h2><p class="lead">${lost}</p>${off ? '<p style="margin-top:16px"><button class="btn line" id="w-on">연결하기</button></p>' : ''}<div class="rails"><div class="rail empty" style="--n:3"></div></div>`;
  else {
    const n = pick.items.length, rows = n > 3 ? [pick.items.slice(0, n === 4 ? 2 : 3), pick.items.slice(n === 4 ? 2 : 3)] : [pick.items], A = WEAR_FROM, Z = WEAR_TO, pos = x => (x - A) / (Z - A) * 100;
    const day = r.land ? `${c.name}에 도착하면` : `${c.name}, ${r.today ? '오늘' : dayDiff(dateKey(now, c.tz), r.key) === 1 ? '내일' : dayKo(r.key)}`;
    const say = [r.today && !r.land && r.near != null ? `지금 체감온도는 ${Math.round(r.near)}°예요.` : '', Math.abs(r.diff) >= 2 ? `${r.today ? '어제보다' : '전날보다'} ${Math.abs(r.diff)}° ${r.diff < 0 ? '추워요' : '따뜻해요'}.` : ''].filter(Boolean).join(' ');
    const nowAt = r.today && !r.land && h.h >= A && h.h < Z ? pos(h.h + h.mi / 60) : null, step = Math.abs(S.adj);
    html = `${pills}<div class="whead"><div><p class="eyebrow">${esc(day)}</p><h2>${pick.title}</h2>${say ? `<p class="lead">${say}</p>` : ''}</div><p class="feels"><span>체감온도</span><b>${pick.lo === pick.hi ? pick.lo : `${pick.lo}~${pick.hi}`}°</b></p></div>
    <div class="rails">${rows.map(l => `<ul class="rail" style="--n:${l.length}">${l.map((x, i) => `<li style="--d:${i * -1.3}s">${hang(x.id)}<span>${x.name}</span></li>`).join('')}</ul>`).join('')}</div>
    <div class="when"><p class="axis" aria-hidden="true"><span>${A}시</span><span>14시</span><span>${Z}시</span></p><ul>${pick.items.map(x => `<li><b>${x.name}</b><i aria-hidden="true">${x.spans.map(([f, t]) => `<u style="left:${pos(f)}%;width:${pos(t) - pos(f)}%;background:${x.color}"></u>`).join('')}${nowAt == null ? '' : `<s style="left:${nowAt}%"></s>`}</i><span>${r.land && x.all ? '계속' : x.when}</span></li>`).join('')}</ul></div>
    <div class="tune"><p>${step ? `${S.adj < 0 ? '더 따뜻하게' : '더 시원하게'} ${step}단계 맞췄어요.` : '이대로 입으면 어떨 것 같아요?'}${step ? ' <button class="text" data-adj="0">처음대로</button>' : ''}</p><div><button class="btn line" data-adj="-1" ${S.adj <= -WEAR_MAX ? 'disabled' : ''}>추워요</button><button class="btn line" data-adj="1" ${S.adj >= WEAR_MAX ? 'disabled' : ''}>더워요</button></div></div>`;
  }
  const f = document.activeElement, hot = el.contains(f) && (f.dataset.adj ? `[data-adj="${f.dataset.adj}"]` : f.dataset.t ? `[data-t="${f.dataset.t}"]` : '');
  el.innerHTML = html; if (hot && el.querySelector(hot)) el.querySelector(hot).focus({preventScroll: true});
  if ($('w-on')) $('w-on').onclick = async () => { $('w-on').disabled = true; store.set('live', '1'); const had = S.at; await pull(); if (S.at === had) { store.set('live', '0'); toast('연결하지 못했어요. Supabase 연결을 허용해 주세요'); } delete el.dataset.k; render(); };
  el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { S.town = b.dataset.t; renderWear(Date.now()); });
  el.querySelectorAll('[data-adj]').forEach(b => b.onclick = () => { const v = +b.dataset.adj; S.adj = v ? Math.max(-WEAR_MAX, Math.min(WEAR_MAX, S.adj + v)) : 0; store.set('adj', S.adj); renderWear(Date.now()); renderPack(Date.now()); });
}
// 다음에 자고 오는 도시로 갈 때 챙길 옷. 예보가 닿지 않는 날은 지난해 같은 날짜 기록으로 고른다
function awayDays(code, tz, a, z, now) {
  const near = dayDiff(dateKey(now, tz), z) <= 13, w = near ? wx(code) : wx(code, a, addDays(z, 1)); if (!w) return null; const want = []; for (let k = a; k <= z && want.length < 14; k = addDays(k, 1)) want.push(k);
  const keys = near ? want : [...new Set(w.f.map((_, i) => dateKey((w.t0 + i * 3600) * 1000, tz)))].filter(k => want.some(q => q.slice(5) === k.slice(5)));
  return {near, days: keys.map(k => hoursOf(w, tz, k)).filter(l => l.length > 5)};
}
function renderPack(now) {
  const el = $('pack'); if (!S.loaded) return; const t = nextAway(now); el.hidden = !t; if (!t) return;
  const c = city(t.code), z = t.z > addDays(t.a, 13) ? addDays(t.a, 13) : t.z, w = awayDays(t.code, c.tz, t.a, z, now), hk = awayDays(BASE, 'Asia/Hong_Kong', t.a, z, now), list = w && w.days.length ? packWear(w.days, S.adj) : null, n = dayDiff(t.a, t.z);
  const all = list && w.days.flat(), lo = list && Math.round(Math.min(...all.map(x => x.f))), hi = list && Math.round(Math.max(...all.map(x => x.f))), gap = list && hk && hk.days.length ? Math.round(mid(all) - mid(hk.days.flat())) : null;
  const bad = wxBad(t.code) || wxBad(t.code, t.a, addDays(z, 1)), key = JSON.stringify([t.code, t.a, t.z, list, lo, hi, gap, w && w.near, !!bad]); if (el.dataset.k === key) return; el.dataset.k = key;
  const vs = gap == null ? '' : Math.abs(gap) < 2 ? '홍콩이랑 비슷해요.' : `홍콩보다 ${Math.abs(gap)}° ${gap < 0 ? '추워요' : '더워요'}.`;
  el.innerHTML = `<p class="eyebrow">${dayKo(t.a)}부터 ${n ? `${n}박 ${n + 1}일` : '하루'}</p><h2>${esc(c.name)} 갈 때 챙길 옷</h2>${list ? `<p class="lead">체감온도는 ${lo}~${hi}°이고, ${vs || '이 정도면 넉넉해요.'}${w.near ? '' : ' 아직 예보가 없는 날이라 지난해 같은 날짜 날씨로 골랐어요.'}</p><div class="case"><i></i><ul>${list.map((x, i) => `<li style="--r:${[-3, 2, -1.5, 3, -2, 1.5][i % 6]}deg">${hang(x.id, 'flat')}<b>${x.n}</b><span>${x.name}</span></li>`).join('')}</ul></div><p class="soft" style="margin-top:14px;font-size:14px">숫자는 챙길 개수예요. 속옷은 양말과 같은 수로 챙기면 돼요.</p>` : `<p class="lead">${bad ? '지금은 날씨를 가져오지 못했어요. 잠시 뒤 다시 보여 드릴게요.' : !WEB && store.get('live') !== '1' ? '서버에 연결하면 날씨에 맞춰 골라 드려요.' : '그곳 날씨를 보고 고르고 있어요.'}</p>`}`;
}
// 이번 달 하늘길: 다닌 길 지도, 숫자, 다가오는 날
const KR = '대한민국', dayKo = k => { const [, m, d] = k.split('-').map(Number); return `${m}월 ${d}일 ${WD[new Date(k + 'T00:00Z').getUTCDay()]}요일`; };
function comingUp(now) {
  const H = home(), today = dateKey(now, H), dd = k => { const n = dayDiff(today, k); return n > 0 ? `D-${n}` : '오늘'; }, out = [];
  let kr = null; for (const t of S.trips) { const i = t.stops.findIndex(s => city(s.code).country === KR), s = t.stops[i]; if (i >= 0 && now < (s.to || t.end)) { if (t.legs.slice(0, i + 1).some(l => liveNow(l).cancel)) continue; kr = {t, s, leg: t.legs[i]}; break; } }
  const kp = S.plans.find(p => p.kr && now < p.to);
  if (kp && (!kr || kp.from < liveNow(kr.leg).arr)) out.push(now >= kp.from ? ['한국에 오는 날', '지금 한국', `${dayKo(kp.z)}${kp.zt ? ' ' + kp.zt : ''}까지 있어요.`] : ['한국에 오는 날', dd(kp.a), `${dayKo(kp.a)}${kp.at ? ` ${kp.at} 도착` : ''}, ${kp.a === kp.z ? '하루 있어요.' : `${dayKo(kp.z)}까지 있어요.`}`]);
  else if (!kr) out.push(['한국에 오는 날', '아직 없어요', '저장된 스케줄에는 더 없어요.']);
  else {
    const tz = city(kr.s.code).tz, arr = liveNow(kr.leg).arr, stay = kr.t.kind === 'turn' ? '턴이라 공항에만 잠깐 있어요' : `${span(kr.t.stay)} 머물러요`;
    out.push(now >= arr ? ['한국에 오는 날', '지금 한국', kr.s.to ? `${mdw(kr.s.to, tz)} ${hm(kr.s.to, tz)}까지 있어요.` : ''] : now >= (kr.leg.ds || kr.leg.dep) ? ['한국에 오는 날', '오는 중', `${hm(arr, tz)}쯤 도착해서 ${stay}.`] : ['한국에 오는 날', dd(dateKey(arr, tz)), `${dayKo(dateKey(arr, tz))} ${hm(arr, tz)} 도착, ${stay}.`]);
  }
  const runs = []; for (const k of Object.keys(S.days).sort()) { const v = S.days[k]; if (!v.length || !v.every(x => x.t === 'off' || x.t === 'leave')) continue; const r = runs[runs.length - 1]; if (r && addDays(r.z, 1) === k) { r.z = k; r.n++; } else runs.push({a: k, z: k, n: 1}); }
  const next = runs.filter(r => r.z >= today), r = next[0], long = next.reduce((x, y) => (y.n > x.n ? y : x), {n: 0}), txt = x => (x.n === 1 ? `${dayKo(x.a)} 하루 쉬어요.` : `${dayKo(x.a)}부터 ${dayKo(x.z)}까지 ${x.n}일 쉬어요.`);
  if (r) out.push(r.a <= today ? ['쉬는 날', '쉬는 중', r.z === today ? '오늘 하루 쉬어요.' : `${dayKo(r.z)}까지 쉬어요.`] : ['다음 쉬는 날', dd(r.a), txt(r)]);
  if (long.n > 2 && long !== r) out.push(['가장 길게 쉬는 때', dd(long.a), txt(long)]);
  return out;
}
let skyRoads = null;
function renderSky(now) {
  const el = $('sky'), m = dateKey(now, home()).slice(0, 7), L = S.legs.filter(l => l.date.startsWith(m)); el.hidden = !L.length; if (!L.length) return;
  const n = L.filter(l => now > liveNow(l).arr).length, ms = L.reduce((a, l) => a + l.arr - l.dep, 0), km = L.reduce((a, l) => a + (l.a.lat == null || l.b.lat == null ? 0 : distKm([l.a.lat, l.a.lon], [l.b.lat, l.b.lon])), 0), towns = new Set(L.map(l => (l.to === BASE ? l.from : l.to)));
  const stat = [[`${L.length}번`, n === L.length ? '비행을 모두 마쳤어요' : `비행 중 ${n}번을 마쳤어요`], [`${Math.round(ms / HOUR)}시간`, '하늘에 떠 있는 시간'], [km >= 10000 ? `${(km / 10000).toFixed(1)}만km` : `${Math.round(km / 100) * 100}km`, `지구 ${(km / 40075).toFixed(1)}바퀴`], [`${towns.size}곳`, '이번 달에 가는 도시']], up = comingUp(now);
  skyRoads = L.map(l => ({a: l.a, b: l.b, done: now > liveNow(l).dep}));
  const key = JSON.stringify([m, stat, up]); if (el.dataset.k !== key) {
    el.dataset.k = key;
    el.innerHTML = `<h2>${+m.slice(5)}월의 하늘길</h2><canvas id="roads" role="img" aria-label="${+m.slice(5)}월에 다니는 항로 지도"></canvas><p class="roadkey"><span>다녀온 길</span><span class="next">앞으로 갈 길</span></p><dl>${stat.map(([a, b]) => `<div><dt>${b}</dt><dd>${a}</dd></div>`).join('')}</dl><ul>${up.map(([a, b, c]) => `<li><p class="eyebrow">${a}</p><h3>${b}</h3><p>${c}</p></li>`).join('')}</ul>`;
  }
  drawRoads($('roads'), skyRoads);
}

// ── 일정 화면 ──
function dayInfo(key) {
  const items = S.days[key];
  for (const t of S.trips) {
    const a = t.legs[0].date, z = t.legs[t.legs.length - 1], end = dateKey(z.arr, z.b.tz);
    if (key < a || key > end) continue;
    if (key === a || t.kind === 'layover' && key <= z.date) return {k: t.kind, c: t.code, t};
    if (key === end && !(items || []).length) return {k: 'void', txt: '귀국', t};
  }
  const it = items && items[0], p = S.plans.find(x => key >= x.a && key <= x.z); if (p && !(it && it.t === 'fly')) return {k: 'away', c: p.code, p};
  return !items ? {k: 'void', txt: ''} : !it ? {k: 'void', txt: ''} : it.t === 'off' ? {k: 'off', txt: it.n && it.n !== '쉬는 날' ? it.n : '휴무'} : it.t === 'leave' ? {k: 'leave', txt: it.n || '휴가'} : {k: 'off', txt: it.n || it.code || ''};
}
function planCard(p, now) {
  return `<article class="trip${now >= p.to ? ' past' : ''}" id="t-${esc(p.key)}"><div><span class="pill away">${planTag(p)}</span>${ownTag(p)}</div><h3>${esc(p.c.name)}</h3><ul class="legs"><li><b class="num">${mdw(p.d0, p.c.tz)}${p.at ? ' ' + p.at : ''}</b> 도착</li>${p.a === p.z && !p.zt ? '' : `<li><b class="num">${mdw(p.d1 - 1, p.c.tz)}${p.zt ? ' ' + p.zt : ''}</b> 출발</li>`}</ul>${p.memo ? `<p>${esc(p.memo)}</p>` : ''}<div class="act"><button class="btn small" data-go="${esc(p.key)}">자세히</button>${can() && p.id ? `<button class="btn line small" data-pe="${esc(p.id)}">고치기</button>` : `<a class="btn line small" href="#city-${esc(p.code)}">도시 안내</a>`}</div></article>`;
}
const wirePlans = el => el.querySelectorAll('[data-pe]').forEach(b => b.onclick = () => editPlan(S.plans.find(p => p.id === b.dataset.pe)));
function tripCard(t, now) {
  const c = city(t.code), past = now > t.end;
  return `<article class="trip${past ? ' past' : ''}" id="t-${esc(t.id)}"><div><span class="pill ${t.kind}">${KIND[t.kind]}</span></div><h3>${esc(c.name)}</h3><ul class="legs">${t.legs.map(l => { const e = liveNow(l), d = e.arrReal ? e.arrLate : e.depReal ? e.depLate : null; return `<li><b class="num">${mdw(l.dep, l.a.tz)} ${hm(l.dep, l.a.tz)}</b> ${esc(l.no)}${l.tag ? `, ${esc(l.tag)}` : ''}<br>${esc(l.a.name)} → ${esc(l.b.name)} ${hm(l.arr, l.b.tz)} 도착${d == null ? '' : d >= 10 ? ` <span class="late"><b>${span(d * MIN)} ${e.arrReal ? '늦게 도착' : '늦게 출발'}</b></span>` : ` <span class="soft">제시간 ${e.arrReal ? '도착' : '출발'}</span>`}</li>`; }).join('')}</ul><p class="soft">${t.stay ? (t.kind === 'turn' ? `현지 공항에서 ${span(t.stay)}` : `현지에서 ${span(t.stay)}`) : ''}</p><div class="act"><button class="btn small" data-go="${esc(t.legs[0].id)}">${past ? '기록 보기' : '자세히'}</button><a class="btn line small" href="#city-${esc(t.code)}">도시 안내</a></div></article>`;
}
function renderPlan() {
  const el = $('plan'), now = Date.now(), months = Object.keys(S.months).sort();
  if (!S.loaded) { el.innerHTML = `<h2>일정</h2><p class="lead">${esc(S.fail || '불러오고 있어요.')}</p>`; return; }
  if (!months.length) { el.innerHTML = '<h2>아직 스케줄이 없어요</h2><p class="lead">캡처를 올리면 달력이 채워져요.</p><p style="margin-top:20px"><a class="btn" href="#input">스케줄 넣기</a></p>'; return; }
  const today = dateKey(now, home()), m = S.month = S.month && S.months[S.month] ? S.month : months.includes(today.slice(0, 7)) ? today.slice(0, 7) : months[months.length - 1];
  const [y, mo] = m.split('-').map(Number), first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay(), len = new Date(Date.UTC(y, mo, 0)).getUTCDate(), i = months.indexOf(m);
  const trips = S.trips.filter(t => t.legs[0].date.startsWith(m)), plans = S.plans.filter(p => p.a.slice(0, 7) <= m && p.z.slice(0, 7) >= m), cards = [...trips.map(t => [t.start, tripCard(t, now)]), ...plans.map(p => [p.from, planCard(p, now)])].sort((a, b) => a[0] - b[0]), off = Object.entries(S.days).filter(([k, v]) => k.startsWith(m) && v[0] && (v[0].t === 'off' || v[0].t === 'leave')).length;
  el.innerHTML = `<div class="monthbar"><h2>${y}년 ${mo}월</h2><button class="rnd" id="m-p" aria-label="이전 달" ${i <= 0 ? 'disabled' : ''}>${ACT.back}</button><button class="rnd" id="m-n" aria-label="다음 달" ${i >= months.length - 1 ? 'disabled' : ''}>${ACT.arrow}</button></div>
  <p class="sum num"><span><b>${trips.filter(t => t.kind === 'layover').length}</b>레이오버</span><span><b>${trips.filter(t => t.kind === 'turn').length}</b>턴</span><span><b>${off}</b>쉬는 날</span>${plans.length ? `<span><b>${plans.length}</b>놀러 가는 날</span>` : ''}</p>
  <div class="cal">${WD.map(w => `<span>${w}</span>`).join('')}${'<i></i>'.repeat(first)}${Array.from({length: len}, (_, d) => { const k = `${m}-${pad(d + 1)}`, x = dayInfo(k), n = x.c ? city(x.c).name : x.txt; return `<button class="${x.k}${k === today ? ' today' : ''}" data-d="${k}" ${!x.t && !x.p && !can() ? 'disabled' : ''} aria-label="${mo}월 ${d + 1}일 ${esc(n || '비어 있음')}${x.p ? ' ' + planTag(x.p) : x.c ? ' ' + KIND[x.k] : ''}"><span>${d + 1}</span>${x.c ? `<b class="en">${esc(x.c)}</b><b class="ko">${esc(n)}</b>` : `<b>${esc(n)}</b>`}</button>`; }).join('')}</div>
  <p class="key"><span style="--c:var(--jade)">레이오버</span><span style="--c:var(--sand)">턴</span><span style="--c:var(--tile)">휴무</span><span style="--c:var(--warm)">휴가</span>${plans.length ? '<span style="--c:var(--mint)">놀러 가는 날</span>' : ''}</p>${can() ? '<p style="margin-top:20px"><button class="btn line small" id="p-add">놀러 가는 날 넣기</button></p>' : ''}
  <div class="trips">${cards.map(q => q[1]).join('') || '<p>이 달에는 비행이 없어요.</p>'}</div>`;
  wirePlans(el); if ($('p-add')) $('p-add').onclick = () => editPlan();
  $('m-p').onclick = () => { S.month = months[i - 1]; renderPlan(); }; $('m-n').onclick = () => { S.month = months[i + 1]; renderPlan(); };
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { S.sel = b.dataset.go; S.note = ''; S.web = false; location.hash = '#now'; });
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const x = dayInfo(b.dataset.d); if (x.t || x.p) { const q = $('t-' + (x.t ? x.t.id : x.p.key)); if (q) { q.scrollIntoView({block: 'center', behavior: 'smooth'}); q.classList.add('flash'); setTimeout(() => q.classList.remove('flash'), 1600); } } else editDay(b.dataset.d, S.raw[b.dataset.d] || [], it => saveDays({[b.dataset.d]: it})); });
}

// ── 도시 화면 ──
function renderCity(code) {
  const el = $('cities'), now = Date.now();
  if (code) {
    const c = city(code), ts = S.trips.filter(t => t.stops.some(s => s.code === code)), ps = S.plans.filter(p => p.code === code);
    el.innerHTML = `<div class="chead"><canvas id="cmap" role="img" aria-label="${esc(c.name)} 지도"></canvas><div><a class="text" style="display:inline-grid;place-items:center" href="#city">모든 도시</a><h1>${esc(c.name)}</h1><p class="sub">${esc(c.country)}${c.unknown ? '' : `, 지금 ${mdw(now, c.tz)} ${hm(now, c.tz)}. ${tzDiff(c.tz, now)}`}</p></div></div>
    <div class="band tilesband" style="padding-top:32px">${c.unknown ? `<p class="lead">아직 안내가 없는 도시예요.</p>${WEB ? '' : '<p style="margin-top:16px"><button class="btn" id="b-guide">Claude에게 안내 써 달라고 하기</button></p>'}<p id="g-note" class="soft" role="status"></p>` : `<div class="car" style="margin-top:0" tabindex="0" aria-label="${esc(c.name)} 안내">${tilesHtml(c)}</div>`}</div>
    ${ts.length ? `<div class="band" style="padding-top:0"><h2>${esc(nick())}의 ${esc(c.name)} 비행</h2><div class="trips">${ts.map(t => tripCard(t, now)).join('')}</div></div>` : ''}`;
    if (ps.length) el.insertAdjacentHTML('beforeend', `<div class="band" style="padding-top:0"><h2>${esc(c.name)}에 놀러 가는 날</h2><div class="trips">${ps.map(p => planCard(p, now)).join('')}</div></div>`); wirePlans(el);
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { S.sel = b.dataset.go; location.hash = '#now'; });
    if ($('b-guide')) $('b-guide').onclick = () => writeGuide(code);
    const cv = $('cmap'), draw = () => c.lat != null && drawMap(cv, {x: 0, y: 30, w: cv.clientWidth, h: cv.clientHeight * .5}, {now, a: code === BASE ? null : city(BASE), b: c}); draw(); landReady.then(draw); return;
  }
  const n = {}, go = new Set(S.plans.map(p => p.code)); S.trips.forEach(t => new Set(t.stops.map(s => s.code)).forEach(c => { n[c] = (n[c] || 0) + 1; }));
  const near = new Set([...(S.trips.length ? [BASE] : []), ...Object.keys(n), ...go]);
  const card = c => `<a href="#city-${c.code}" class="${near.has(c.code) ? 'mine' : ''}"><b>${esc(c.name)}</b><span>${c.unknown ? c.code : `${hm(now, c.tz)} ${dayWord(now, c.tz)}<br>`}${c.code === BASE && near.has(BASE) ? '늘 출발하는 곳' : n[c.code] ? `비행 ${n[c.code]}번` : go.has(c.code) ? '놀러 가는 곳' : esc(c.country)}</span></a>`;
  const q = S.find.trim().toLowerCase(), all = [...Object.keys(CITIES), ...Object.keys(window.EXTRA)].map(city), hit = c => !q || (c.name + c.country + c.code).toLowerCase().includes(q);
  const mine = [...near].map(city).filter(hit), rest = all.filter(c => !near.has(c.code) && hit(c)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const body = `${mine.length ? `<h3 style="margin-top:28px">스케줄에 있는 도시</h3><div class="places">${mine.map(card).join('')}</div>` : ''}${rest.length ? `<h3 style="margin-top:32px">다른 도시</h3><div class="places">${rest.map(card).join('')}</div>` : ''}${mine.length + rest.length ? '' : '<p class="lead">찾는 도시가 없어요.</p>'}`;
  if (!$('find')) { el.innerHTML = '<div class="band"><h2>어떤 도시에 가나요</h2><div class="find"><input id="find" type="search" placeholder="도시나 나라 이름" aria-label="도시 찾기"></div><div id="places"></div></div>'; $('find').value = S.find; $('find').oninput = e => { S.find = e.target.value; renderCity(); }; }
  $('places').innerHTML = body;
}
async function writeGuide(code) {
  const note = $('g-note'), sample = await use('sample'); if (!sample || !S.db) { note.textContent = '이 화면에서는 Claude를 쓸 수 없어요.'; return; }
  note.textContent = '쓰고 있어요.'; $('b-guide').disabled = true;
  try {
    const x = await sample.json(`공항 코드 ${code}의 도시를 한국어로 소개해 주세요. JSON 객체 하나만 답하세요: {"name":"도시 이름","country":"나라","tz":"IANA 시간대","lat":공항 위도,"lon":공항 경도,"desc":"한 문장 소개, 해요체","eat":["음식 3개"],"see":["명소 3개"],"gift":["선물 2개"],"tip":"알아두면 좋은 사실 한 문장, 해요체"}. 확실한 사실만 쓰세요. 없는 공항이면 {"name":""}로 답하세요.`);
    if (!x || !x.name || !isFinite(x.lat) || !isFinite(x.lon)) throw 0; new Intl.DateTimeFormat('ko', {timeZone: x.tz}); const A = (a, k) => (Array.isArray(a) ? a : []).slice(0, k).map(String);
    const v = [String(x.name), String(x.country || ''), x.tz, +x.lat, +x.lon, String(x.desc || ''), A(x.eat, 3), A(x.see, 3), A(x.gift, 2), String(x.tip || '')]; await S.db.doc('guides/' + code).set({v}); owner({op: 'guide', code, v}).catch(() => {});
  } catch { if ($('g-note')) { $('g-note').textContent = '안내를 쓰지 못했어요. 공항 코드를 확인하고 다시 눌러 주세요.'; $('b-guide').disabled = false; } }
}

// ── 입력 화면 ──
const itemText = it => it.t === 'fly' ? `${it.no || '편명 모름'} ${city(it.from).name} → ${city(it.to).name}, ${it.dep || '?'} ~ ${it.arr || '?'}${it.arrOff ? ` (${it.arrOff > 1 ? '이틀 뒤' : '다음 날'})` : ''}` : it.n ? it.n + (it.code ? ` (${it.code})` : '') : (it.t === 'off' ? '휴무' : it.t === 'leave' ? '휴가' : '근무 코드') + (it.code ? ` ${it.code}` : '');
const dayRows = (days, tag) => Object.keys(days).sort().map(k => { const [, m, d] = k.split('-').map(Number); return `<li><span class="num">${m}/${d} ${WD[new Date(k + 'T00:00Z').getUTCDay()]}</span><span>${days[k].length ? days[k].map(mean).map(itemText).map(esc).join('<br>') : '<span class="soft">비어 있음</span>'}</span><button class="text" data-${tag}="${k}">고치기</button></li>`; }).join('');
// 읽은 하루: 사진과 견주기 쉽게 출퇴근 시각을 보여 주고, 확인할 곳을 적는다
const late = n => n ? ` (${n > 1 ? '이틀 뒤' : '다음 날'})` : '';
const readText = it => it.t !== 'fly' ? esc(itemText(mean(it))) : `${esc(it.no || '편명 모름')} ${esc(city(it.from).name)} → ${esc(city(it.to).name)}<small>${[it.ds && `출근 ${it.ds}`, it.de && `퇴근 ${it.de}${late(it.deOff)}`].filter(Boolean).join(', ') || `${it.dep || '?'} ~ ${it.arr || '?'}${late(it.arrOff)}`}</small>`;
const sameDay = (a, b) => { const f = l => JSON.stringify((l || []).map(x => x.t === 'fly' ? [x.no, x.from, x.to, x.ds, x.dep, x.arr, x.de, +(x.depOff || 0), +(x.arrOff || 0), +(x.deOff || 0)] : [x.t, x.code || ''])); return f(a) === f(b); };
const draftRows = () => Object.keys(S.draft).sort().map(k => { const [, m, d] = k.split('-').map(Number), its = S.draft[k], old = S.raw[k], w = (S.doubt || {})[k] || [], say = [...w.filter(x => /요$/.test(x)), ...(w.some(x => !/요$/.test(x)) ? [`${w.filter(x => !/요$/.test(x)).join(', ')} 확인`] : [])], tag = say.length ? `<em class="chk1">${say.map(esc).join('<br>')}</em>` : !old ? '' : sameDay(old, its) ? '' : '<em class="chg">바뀜</em>'; return `<li class="${say.length ? 'look' : ''}"><span class="num">${m}/${d} ${WD[new Date(k + 'T00:00Z').getUTCDay()]}</span><span>${its.length ? its.map(i => `<div>${readText(i)}</div>`).join('') : '<span class="soft">비어 있음</span>'}${tag}</span><button class="text" data-dr="${k}">고치기</button></li>`; }).join('');
let inputKey = '';
function renderInput(force) {
  const el = $('input'), months = Object.keys(S.months).sort(), key = JSON.stringify([months.map(m => S.months[m]), S.draft, S.doubt, S.prefs, S.loaded, S.open, S.pinNote, S.hint, S.url, S.codes, S.rawPlans, S.ask, S.skip]);
  if (!force && key === inputKey) return; if (!force && el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== 'file') return; inputKey = key;
  const m = S.month && S.months[S.month] ? S.month : months[months.length - 1];
  const open = can(), prefs = `<div class="box"><h3>표시 설정</h3>${WEB ? '<p>이 기기에서만 바뀌어요.</p>' : ''}<label>부르는 이름<input id="p-nick" maxlength="12" placeholder="그녀" value="${esc(S.prefs.nick || '')}"></label><label>같이 볼 시각<select id="p-tz">${[['Asia/Seoul', '한국'], ['Asia/Hong_Kong', '홍콩'], ['Asia/Tokyo', '일본'], ['Europe/London', '런던'], ['America/New_York', '뉴욕'], ['America/Los_Angeles', 'LA'], ['Australia/Sydney', '시드니']].map(([z, n]) => `<option value="${z}" ${z === home() ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>`;
  const setPrefs = () => { $('p-nick').onchange = e => savePref({nick: e.target.value.trim()}); $('p-tz').onchange = e => savePref({tz: e.target.value}); };
  if (!open) {
    el.innerHTML = `<h2>스케줄 고치기</h2><p class="lead">보는 건 누구나 할 수 있고, 고칠 때만 비밀번호가 필요해요.</p><div class="cols"><form class="box lock" id="lock"><h3>비밀번호</h3>${S.hint ? `<p>힌트: <b>${esc(S.hint)}</b></p>` : ''}<input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="20" aria-label="비밀번호"><label class="chk"><input type="checkbox" id="pin-keep">이 기기에서는 다시 묻지 않기</label><p class="late" role="alert" id="pin-note">${esc(S.pinNote)}</p><button class="btn" id="b-pin">열기</button></form>${prefs}</div>`;
    setPrefs();
    $('lock').onsubmit = async e => { e.preventDefault(); const pin = $('pin').value.trim(); if (!pin) return; $('b-pin').disabled = true; try { const j = await call({op: 'pin', pin, keep: $('pin-keep').checked}); S.tok = j.tok; if ($('pin-keep').checked) store.set('tok', j.tok); S.pinNote = ''; S.at = Date.now(); take(j); } catch (x) { S.pinNote = x && ['pin', 'locked'].includes(x.code) ? why(x) : navigator.onLine === false ? '스케줄 고치기는 인터넷에 연결되면 할 수 있어요.' : '확인하지 못했어요. 잠시 뒤 다시 눌러 주세요.'; } renderInput(true); if ($('pin')) $('pin').focus(); };
    return;
  }
  const soon = S.plans.filter(p => p.to > Date.now());
  el.innerHTML = `<h2>${WEB ? '스케줄 고치기' : '스케줄 넣기'}</h2><div class="box shotbox"><h3>사진으로 한 번에</h3><p>${WEB ? '회사 앱 달력이나 근무표를 캡처해서 올리면 저절로 채워져요. 저장하기 전에 확인할 수 있고, 사진은 이 기기 안에서만 읽어요.' : '회사 앱 화면이나 PDF 표를 캡처해서 올리면 Claude가 읽어요. 저장하기 전에 확인할 수 있어요.'}</p><label class="drop" id="drop"><input type="file" id="shots" accept="image/png,image/jpeg,image/webp" multiple ${S.busy ? 'disabled' : ''}><span>${S.busy ? '읽는 중' : '사진 고르기'}</span><span class="soft" style="font-weight:400;font-size:14px">여러 장을 한꺼번에 골라도 돼요</span></label><p id="shot-note" class="soft" role="status">${esc(S.shotNote || '')}</p></div>${askBox()}<div class="cols">
  <div class="box"><h3>놀러 가거나 한국 가는 날</h3><p>쉬는 날에 어디 가는지 넣으면 지금 있는 곳, 옷차림, 챙길 옷이 같이 바뀌어요.</p><p class="duo"><button class="btn" data-np="kr">한국 가기</button><button class="btn" data-np="go">놀러 가기</button></p>${soon.length ? `<ul class="soon">${soon.map(p => `<li><span><b>${esc(p.c.name)}</b>${ownTag(p)}<br>${planDays(p)}</span><button class="text" data-pe="${esc(p.id || '')}">고치기</button></li>`).join('')}</ul>` : ''}</div>
  <div class="box"><h3>직접 넣기</h3><p>하루치를 넣거나 바뀐 비행을 고칠 때 쓰세요. 편명을 몰라도 출발지와 도착지, 시각으로 찾아 줘요. 저장하면 공유 링크에도 바로 보여요.</p><p><button class="btn" id="b-add">하루 추가</button></p></div>
  ${S.url ? `<div class="box"><h3>공유 링크</h3><p>로그인 없이 볼 수 있어요. 이 주소를 아는 사람은 누구나 볼 수 있으니 가족에게만 보내 주세요.</p><p style="overflow-wrap:anywhere"><a href="${esc(/^https:\/\//.test(S.url) ? S.url : '')}">${esc(S.url)}</a></p><p><button class="btn" id="b-url">주소 복사</button></p></div>` : ''}${prefs}</div>
  ${S.draft ? draftBox() : ''}
  <div style="margin-top:48px" class="monthbar"><h2>저장된 스케줄</h2>${months.map(x => `<button class="btn small ${x === m ? '' : 'line'}" data-m="${x}">${+x.slice(5)}월</button>`).join('')}</div>${m ? `<ul class="days">${dayRows(S.months[m].days || {}, 'ed')}</ul>` : '<p class="lead">아직 저장된 스케줄이 없어요.</p>'}${knownBox()}`;
  wirePlans(el); wireAsk(el); el.querySelectorAll('[data-np]').forEach(b => b.onclick = () => editPlan(null, {kr: b.dataset.np === 'kr'}));
  if (S.url) $('b-url').onclick = async () => { try { await navigator.clipboard.writeText(S.url); toast('주소를 복사했어요'); } catch { toast('주소를 길게 눌러 복사해 주세요'); } };
  const drop = $('drop'); if (drop) { $('shots').onchange = e => readShots([...e.target.files]);
  drop.ondragover = e => e.preventDefault(); drop.ondrop = e => { e.preventDefault(); readShots([...e.dataTransfer.files]); }; }
  $('b-add').onclick = () => editDay('', [], (it, k, n) => saveDays({[k]: it}, n, {[k]: []}, true).then(ok => ok === false || askNew({[k]: it})));
  setPrefs();
  if (S.draft) { $('d-save').onclick = async () => { const d = S.draft, gap = Object.keys(d).sort().find(k => d[k].some(x => x.t === 'fly' && !x.no)); if (gap) { const [, m, n] = gap.split('-').map(Number); toast(`${m}월 ${n}일 편명을 먼저 골라 주세요`); return el.querySelector(`[data-dr="${gap}"]`).focus(); } try { if (await saveDays(d, `${Object.keys(d).length}일치를 저장했어요`, S.base) !== false) askNew(d); dropDraft(); S.month = Object.keys(d).sort()[0].slice(0, 7); } catch (e) { toast(why(e)); } renderInput(true); }; $('d-drop').onclick = () => { dropDraft(); renderInput(true); }; }
  el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.month = b.dataset.m; renderInput(true); });
  el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { const k = b.dataset.ed, was = seen([k]); editDay(k, S.raw[k], (it, _, n) => saveDays({[k]: it}, n, was).then(ok => ok === false || askNew({[k]: it}))); });
  el.querySelectorAll('[data-dr]').forEach(b => b.onclick = () => editDay(b.dataset.dr, S.draft[b.dataset.dr], Object.assign(it => { S.draft[b.dataset.dr] = it; if (S.doubt) delete S.doubt[b.dataset.dr]; renderInput(true); }, {draft: 1})));
}
function draftBox() {
  const ks = Object.keys(S.draft), n = ks.filter(k => ((S.doubt || {})[k] || []).length).length, ch = ks.filter(k => S.raw[k] && !sameDay(S.raw[k], S.draft[k])).length, M = l => l.map(m => `${+m.slice(0, 4)}년 ${+m.slice(5)}월`).join(', ');
  return `<div id="draft" style="margin-top:40px"><h2 tabindex="-1">읽은 내용을 확인해 주세요</h2><p class="lead">${ks.length}일치예요. ${n ? `<b>${n}일은 잘 안 보여서 표시해 뒀어요.</b> 사진과 견주어 주세요.` : '사진과 같은지 한 번만 봐 주세요.'}${ch ? ` 저장하면 ${ch}일이 바뀌어요.` : ''}</p>${S.guess ? `<p class="late" style="margin-top:8px">사진에 달 이름이 없어서 ${M(S.guess)}로 읽었어요. 다르면 버리고, 달 이름이 보이게 다시 올려 주세요.</p>` : ''}${S.small ? '<p class="late" style="margin-top:8px">사진이 작아서 잘못 읽었을 수 있어요. 원본 캡처를 올리면 더 정확해요.</p>' : ''}<ul class="days read">${draftRows()}</ul><p style="display:flex;gap:8px;margin-top:16px"><button class="btn" id="d-save">저장</button><button class="btn line" id="d-drop">버리기</button></p></div>`;
}
const dropDraft = () => { S.draft = S.doubt = S.guess = S.base = null; S.small = false; S.shotNote = ''; };
async function savePref(p) { if (WEB) { S.prefs = {...S.prefs, ...p}; store.set('prefs', JSON.stringify(S.prefs)); inputKey = ''; return toast('저장했어요'); } if (!S.db) return; try { await S.db.doc('prefs/main').set({...S.prefs, ...p}); toast('저장했어요'); } catch { toast('저장하지 못했어요.'); } }
// 이미 아는 구간은 그 시간을, 모르는 구간은 거리로 비행시간을 어림한다
const block = (f, t) => { const k = S.legs.find(l => l.from === f && l.to === t); if (k) return Math.round((k.arr - k.dep) / MIN); const a = city(f), b = city(t); return a.lat == null || b.lat == null ? 180 : Math.round((distKm([a.lat, a.lon], [b.lat, b.lon]) / 820 * 60 + 45) / 5) * 5; };
function clean(raw) {
  const T = x => { const m = String(x ?? '').match(/^(\d{1,2}):?(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? `${pad(m[1])}:${m[2]}` : ''; }, O = x => (+x === 1 || +x === 2 ? +x : 0), out = {};
  for (const d of (raw && raw.days) || []) {
    if (!/^20\d\d-\d\d-\d\d$/.test(d.date || '')) continue;
    const its = (d.items || []).map(x => {
      if (x.type === 'flight') { const no = 'CX' + String(x.no || '').replace(/\D/g, '').replace(/^0+/, ''), from = String(x.from || '').toUpperCase(), to = String(x.to || '').toUpperCase(); return /^[A-Z]{3}$/.test(from) && /^[A-Z]{3}$/.test(to) && (no.length > 2 || x.dutyStart || x.dep || x.dutyEnd || x.arr) ? {t: 'fly', date: d.date, no: no.length > 2 ? no : '', from, to, ac: String(x.ac || '').slice(0, 5), ds: T(x.dutyStart), dep: T(x.dep), depOff: O(x.depPlus), arr: T(x.arr), arrOff: O(x.arrPlus), de: T(x.dutyEnd), deOff: O(x.dutyEndPlus), est: [], sd: String(x.sd || '').slice(0, 5)} : null; }
      const code = String(x.code || '').toUpperCase().slice(0, 6), w = S.codes[code]; return w ? {t: w.t, code} : code === 'G' ? {t: 'off', code} : /^(LP|AL|LV|L)$/.test(code) ? {t: 'leave', code} : code ? {t: 'etc', code} : null;
    }).filter(Boolean);
    const old = S.raw[d.date] || [], keep = its.length === old.length && its.every((x, i) => { const o = old[i]; return x.t === o.t && (x.t !== 'fly' ? (x.code || '') === (o.code || '') : ['no', 'from', 'to'].every(k => x[k] === o[k]) && ['ds', 'dep', 'arr', 'de'].every(k => !x[k] || x[k] === o[k] && (k === 'ds' || x[k + 'Off'] === +(o[k + 'Off'] || 0)))); });
    if (keep) { out[d.date] = its.map((x, i) => x.t === 'fly' ? {...old[i], ac: x.ac || old[i].ac, sd: old[i].sd || x.sd} : old[i]); continue; }
    fillTimes(its, city, block); its.forEach(x => delete x.date); out[d.date] = its;
  }
  return out;
}
const toDraft = () => { const h = $('draft') && $('draft').querySelector('h2'); if (h) { h.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); h.focus({preventScroll: true}); } };
async function readHere(files) {
  const say = t => { S.shotNote = t; if ($('shot-note')) $('shot-note').textContent = t; };
  if (files.length > 12) return say('한 번에 12장까지 읽을 수 있어요.');
  S.busy = true; S.shotNote = '읽을 준비를 하고 있어요. 처음 한 번은 조금 더 걸려요.'; renderInput(true);
  try {
    if (typeof READ === 'undefined') await new Promise((ok, no) => { const s = document.createElement('script'), v = document.querySelector('meta[name=version]'); s.src = 'read.js' + (v ? '?v=' + v.content : ''); s.onload = ok; s.onerror = () => { s.remove(); no({code: 'load'}); }; document.head.append(s); });
    const sds = new Set(['FC', 'FX', ...Object.keys(S.codes).filter(c => /^sd:/.test(c)).map(c => c.slice(3))]); Object.values(S.raw).flat().forEach(x => x.sd && sds.add(x.sd));
    const r = await READ.files(files, {say: i => say(files.length > 1 ? `${files.length}장 가운데 ${i + 1}번째를 읽고 있어요.` : '사진을 읽고 있어요.'), ports: [...Object.keys(CITIES), ...Object.keys(window.EXTRA || {})], sds: [...sds], hop: (f, t, d) => { const x = Date.parse(d); return {min: block(f, t), dz: (tzOffset(city(t).tz, x) - tzOffset(city(f).tz, x)) / MIN}; }});
    const d = clean(r); if (!Object.keys(d).length) throw {code: 'none'};
    // 사진 끝에서 하루가 잘렸으면, 저장된 날에 같은 비행이 다 있을 때 저장된 쪽을 그대로 둔다
    for (const x of r.days) { const old = S.raw[x.date] || [], its = d[x.date] || []; if ((x.open || x.part) && old.length > its.length && its.every(i => old.some(o => o.t === i.t && o.no === i.no && (!i.ds || i.ds === o.ds) && (!i.de || i.de === o.de)))) { d[x.date] = old; x.why = []; } else if (!x.miss && old.length && sameDay(old, its)) x.why = []; }
    const doubt = Object.fromEntries(r.days.filter(x => x.why.length && d[x.date]).map(x => [x.date, x.why])); await findDraft(d, doubt, say);
    if (!can()) return; S.draft = d; S.base = seen(Object.keys(d)); S.doubt = doubt; S.guess = r.guess; S.small = r.small;
    S.shotNote = r.miss ? `다 읽었어요. ${r.miss}장에서는 근무표를 찾지 못했어요.` : '다 읽었어요. 아래에서 확인해 주세요.';
  } catch (e) { oops('photo', e); S.shotNote = {load: '읽는 도구를 받지 못했어요. 인터넷 연결을 확인하고 다시 골라 주세요.', image: '이 파일은 열 수 없어요. 캡처한 사진을 올려 주세요.', none: '사진에서 근무표를 찾지 못했어요. 표가 잘 보이게 캡처해서 다시 올려 주세요.'}[e && e.code] || '사진을 읽지 못했어요. 다시 한번 골라 주세요.'; }
  finally { S.busy = false; if (typeof READ !== 'undefined') READ.stop(); }
  renderInput(true); if (S.draft) toDraft();
}
async function readShots(files) {
  files = files.filter(f => /^image\//.test(f.type)); if (!files.length || S.busy) return; if (WEB) return readHere(files);
  const say = t => { S.shotNote = t; if ($('shot-note')) $('shot-note').textContent = t; }, sample = await use('sample'), lim = sample && await sample.limits().catch(() => null);
  if (!lim || !lim.images) return say('이 화면에서는 캡처를 읽을 수 없어요. claude.ai에서 열거나, 프로젝트 채팅에 캡처를 올려 주시면 제가 넣어 드릴게요.');
  if (files.length > lim.images.maxCount) return say(`한 번에 ${lim.images.maxCount}장까지 읽을 수 있어요.`);
  say(`${files.length}장을 읽고 있어요. 1분쯤 걸려요.`); $('shots').disabled = true;
  try {
    const raw = await sample.json(`These images are screenshots of a Cathay Pacific cabin crew roster, either the phone app (columns: Duty, Sector, A/C, Duty Start/End, SD) or a PDF table (DATE, DUTY, SD, SECTOR, AC TYPE, DUTY START, DEP TIME, ARR TIME, DUTY END). Transcribe every visible day exactly. The month and year are in the heading or the date column.
Rules: "L" after a time means local time and is not part of the time. "+1" means the next day: set the matching Plus field to 1, else 0. The date is the roster row's date. A row without a date belongs to the date above it. Blank days are listed with an empty items array. In the phone app the two times are duty start and duty end, never departure and arrival, so leave dep and arr empty there. Leave unknown fields as "". Images may overlap: list each date once. Never invent a value.
Reply with only this JSON: {"days":[{"date":"2025-03-04","items":[{"type":"flight","no":"CX123","from":"HKG","to":"AAA","ac":"33A","sd":"","dutyStart":"08:00","dep":"","depPlus":0,"arr":"","arrPlus":0,"dutyEnd":"14:30","dutyEndPlus":0}]},{"date":"2025-03-05","items":[]},{"date":"2025-03-06","items":[{"type":"code","code":"G"}]}]}`, {images: files, cache: false});
    const d = clean(raw); if (!Object.keys(d).length) throw {code: 'invalid_json'};
    const doubt = {}; await findDraft(d, doubt, say); S.draft = d; S.base = seen(Object.keys(d)); S.doubt = doubt; S.guess = null; S.shotNote = '다 읽었어요. 아래에서 확인해 주세요.';
  } catch (e) { S.shotNote = {rate_limited: 'Claude 사용 한도에 걸렸어요. 나중에 다시 올려 주세요.', not_granted: 'Claude 사용을 허용해야 캡처를 읽을 수 있어요.', image_rejected: '이 파일은 읽을 수 없어요. PNG나 JPG 캡처를 올려 주세요.'}[e && e.code] || '스케줄을 읽지 못했어요. 표가 잘 보이는 캡처로 다시 올려 주세요.'; }
  renderInput(true);
}
// ── 편명 찾기 ──
// 홍콩공항 운항표에서 출발지, 도착지, 시각이 맞는 캐세이퍼시픽 비행을 찾는다
const hkSide = x => (x.from === BASE ? 'dep' : x.to === BASE ? 'arr' : '');
async function findNo(x, day) {
  const c = {...x, date: day, est: [...(x.est || [])]}, k = hkSide(x); fillTimes([c], city, block);
  const q = {day, from: x.from, to: x.to}; if (k && c[k] && c[k + 'Off'] >= 0) { q[k] = c[k]; q[k + 'Off'] = +c[k + 'Off'] || 0; q.rough = c.est.includes(k); }
  const r = await gate('find', () => (WEB ? call({op: 'find', q, tok: S.tok}) : owner({op: 'find', q}))); return {...r, timed: !!q[k], rough: !!q.rough, key: findKey(x, day)};
}
const findKey = (x, day) => [day, x.from, x.to, ...['ds', 'dep', 'arr', 'de'].map(k => x[k] || '')].join();
// 고른 비행의 편명을 넣고, 홍콩 쪽 시각을 몰랐으면 운항표 시각으로 채운다
function useNo(x, r, no) {
  const f = r.list.find(v => v.no === no), k = hkSide(x); x.no = no; if (!f || !k || (r.timed && !r.rough)) return x;
  x[k] = f.time; x[k + 'Off'] = r.timed ? Math.max(0, r.plus) : 0; x.est = (x.est || []).filter(e => e !== k);
  // 도착만 아는 긴 비행은 전날 떠난 셈이 되므로, 고른 날에 떠나도록 도착을 뒤로 민다
  if (k === 'arr' && !x.dep && !x.ds) { const c = {...x, date: r.key.slice(0, 10), est: []}; fillTimes([c], city, block); if (c.depOff < 0) x.arrOff -= c.depOff; }
  return x;
}
const findErr = e => ({not_granted: 1, approval_required: 1, consent_required: 1}[e && e.code] ? '편명을 찾으려면 Supabase 연결을 허용해 주세요.' : '운항표를 불러오지 못했어요. 잠시 뒤 다시 누르거나 편명을 직접 넣어 주세요.');
const via = (r, x) => (r.length < 2 ? '' : x.from === BASE ? r[0] !== x.to ? `${city(r[0]).name} 거쳐 가요` : `${city(r[r.length - 1]).name}까지 가요` : x.to !== BASE ? '' : r[r.length - 1] !== x.from ? `${city(r[r.length - 1]).name} 거쳐 와요` : `${city(r[0]).name}에서 와요`);
function findBox(x, i) {
  const r = x.found; if (!r) return ''; if (r.say) return `<p class="soft fnote" role="status">${esc(r.say)}</p>`;
  if (!r.list.length) return `<p class="late fnote" role="status">${r.far ? '석 달이 지난 날은 운항표가 없어요. 편명을 직접 넣어 주세요.' : '맞는 캐세이퍼시픽 비행이 없어요. 날짜와 공항을 확인하거나 편명을 직접 넣어 주세요.'}</p>`;
  const all = r.all || !r.timed, near = all ? r.list : r.list.filter((v, n) => !n || v.off <= 180).slice(0, 4);
  return `<div class="finds" role="group" aria-label="찾은 비행"><p role="status">${x.no && r.list.some(v => v.no === x.no) ? `<b>${esc(x.no)}편을 ${x.no === r.pick ? '찾았어요' : '골랐어요'}.</b>${near.length > 1 ? ' 아니면 다른 비행을 고르세요.' : ''}` : r.timed && r.list[0].off > 60 ? '시각이 딱 맞는 비행은 없어요. 가까운 비행이에요.' : '<b>맞는 비행을 골라 주세요.</b>'}</p>${near.map(v => { const w = [v.real && v.real !== v.time && `실제 ${v.real}`, via(v.route, x)].filter(Boolean).join(', '); return `<button type="button" data-fi="${i}" data-no="${esc(v.no)}" aria-pressed="${v.no === x.no}"><b>${esc(v.no)}</b><span>홍콩 ${v.arr ? '도착' : '출발'} ${esc(v.time)}${w ? `<small>${esc(w)}</small>` : ''}</span></button>`; }).join('')}${near.length < r.list.length ? `<button type="button" class="text" data-fa="${i}">그날 비행 모두 보기</button>` : ''}${r.guess ? '<p class="soft">아직 운항표가 나오지 않은 날이라 같은 요일의 운항표에서 찾았어요. 나중에 시각이 바뀔 수 있어요.</p>' : ''}</div>`;
}
// 사진에서 편명이 안 읽혔거나 흐린 비행을 운항표와 맞춰 본다
async function findDraft(d, doubt, say) {
  const jobs = Object.keys(d).sort().flatMap(k => d[k].filter(x => x.t === 'fly' && (!x.no || (doubt[k] || []).includes('편명'))).map(x => [k, x])); if (!jobs.length) return; say('편명을 운항표에서 찾고 있어요.');
  const ok = {};
  for (const [k, x] of jobs.slice(0, 20)) {
    let r; try { r = await findNo(x, k); } catch { r = {list: []}; } const l = r.list || [], same = l.find(v => v.no === x.no); ok[k] = ok[k] || [];
    if (same && r.timed && same.off <= (r.rough ? 75 : 25)) ok[k].push('');
    else if (r.pick) { useNo(x, r, r.pick); ok[k].push(`편명은 운항표에서 찾은 ${r.pick}편으로 넣었어요`); }
    else ok[k].push(x.no ? '편명' : '편명을 못 읽었어요. 고치기를 눌러 골라 주세요');
  }
  for (const k in ok) { const w = [...(doubt[k] || []).filter(t => t !== '편명'), ...new Set(ok[k].filter(Boolean))]; if (w.length) doubt[k] = w; else delete doubt[k]; }
  for (const [k, x] of jobs) { x.date = k; fillTimes([x], city, block); delete x.date; }
}
function editDay(date, items, done) {
  const d = $('dlg'), fixed = !!date; let its = JSON.parse(JSON.stringify(items || [])), kind = !its.length ? (date ? 'none' : 'fly') : its[0].t;
  const blank = () => { const p = its.filter(x => x.t === 'fly').pop(); return {t: 'fly', no: '', from: p ? p.to : 'HKG', to: p ? 'HKG' : '', ac: '', ds: '', dep: '', depOff: 0, arr: '', arrOff: 0, de: '', deOff: 0, est: [], sd: ''}; };
  if (kind === 'fly' && !its.length) its = [blank()];
  const grab = () => { its = its.map((x, i) => { const g = n => { const e = d.querySelector(`[name="${n}${i}"]`); return e ? (e.type === 'checkbox' ? (e.checked ? +x[n] || 1 : 0) : e.value.trim()) : x[n]; }; return x.t !== 'fly' ? x : {...x, no: String(g('no')).replace(/\D/g, '') ? 'CX' + String(g('no')).replace(/\D/g, '') : '', from: g('from').toUpperCase(), to: g('to').toUpperCase(), ds: g('ds'), dep: g('dep'), depOff: g('depOff'), arr: g('arr'), arrOff: g('arrOff'), de: g('de'), deOff: g('deOff'), sd: String(g('sd') || '').toUpperCase(), est: (x.est || []).filter(k => x[k] === g(k))}; }); if ($('e-date')) date = $('e-date').value; its.forEach(x => { if (x.found && x.found.key && x.found.key !== findKey(x, date)) delete x.found; }); };
  // 편명 하나를 찾는다. 딱 하나로 좁혀지면 바로 넣는다
  const seek = async i => { const x = its[i]; try { const r = await findNo(x, date); if (its[i] !== x) return; x.found = r; if (r.pick) { useNo(x, r, r.pick); r.key = findKey(x, date); } } catch (e) { if (!can()) throw e; x.found = {say: findErr(e)}; } };
  const lost = () => { d.close(); location.hash = '#input'; renderInput(true); };
  const paintD = msg => {
    d.innerHTML = `<form method="dialog"><h2 style="font-size:28px">${fixed ? '하루 고치기' : '하루 추가'}</h2><div class="g2"><label>날짜<input type="date" id="e-date" value="${esc(date)}" ${fixed ? 'disabled' : ''}></label><label>종류<select id="e-kind">${[['fly', '비행'], ['off', '휴무'], ['leave', '휴가'], ['none', '비워 두기'], ['etc', '다른 근무'], ...(done.draft ? [] : [['plan', '놀러 가기, 한국 가기']])].map(([v, n]) => `<option value="${v}" ${v === kind ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    ${kind === 'etc' ? `<label>근무 코드<input id="e-code" maxlength="6" value="${esc((its[0] || {}).code || '')}"></label>` : ''}
    ${kind === 'fly' ? its.map((x, i) => { const f = (n, l, t, m) => `<label>${l}<input name="${n}${i}" type="${t || 'text'}" value="${esc(x[n])}" ${m ? `maxlength="${m}"` : ''} autocapitalize="characters"></label>`, c = (n, l) => `<label class="chk"><input type="checkbox" name="${n}${i}" ${x[n] ? 'checked' : ''}>${l}</label>`; return `<fieldset><legend>비행 ${i + 1}</legend><div class="g3">${f('no', '편명', '', 6)}${f('from', '출발 공항', '', 3)}${f('to', '도착 공항', '', 3)}</div><div class="fgo"><span class="soft">편명을 몰라도 돼요.</span><button type="button" class="text" data-fn="${i}">편명 찾기</button></div>${findBox(x, i)}<div class="g2">${f('ds', '출근', 'time')}${f('de', '퇴근', 'time')}${f('dep', '이륙', 'time')}${f('arr', '도착', 'time')}</div><div style="display:flex;flex-wrap:wrap;gap:0 16px">${c('depOff', '이륙이 다음 날')}${c('arrOff', '도착이 다음 날')}${c('deOff', '퇴근이 다음 날')}</div>${x.sd ? f('sd', 'SD 칸 약자', '', 5) : ''}${its.length > 1 ? `<button type="button" class="text" data-x="${i}" style="justify-self:start">이 비행 빼기</button>` : ''}</fieldset>`; }).join('') + '<p class="soft" style="font-size:14px">시각은 모두 현지 시각이에요. 이륙과 도착을 비우면 출퇴근 시각으로 계산해요.</p><button type="button" class="text" id="e-more" style="justify-self:start">같은 날 비행 추가</button>' : ''}
    <p class="late" role="alert">${esc(msg || '')}</p><div style="display:flex;gap:8px"><button type="button" class="btn" id="e-ok">저장</button><button type="button" class="btn line" id="e-no">닫기</button></div></form>`;
    $('e-kind').onchange = e => { grab(); kind = e.target.value; if (kind === 'plan') return editPlan(null, {a: date}); its = kind === 'fly' ? (its[0] && its[0].t === 'fly' ? its : [blank()]) : its; paintD(); };
    if ($('e-more')) $('e-more').onclick = () => { grab(); its.push(blank()); paintD(); };
    d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { grab(); its.splice(+b.dataset.x, 1); paintD(); });
    d.querySelectorAll('[data-fn]').forEach(b => b.onclick = async () => {
      const i = +b.dataset.fn; grab(); const x = its[i]; if (!date) return paintD('날짜를 먼저 골라 주세요.'); if (!/^[A-Z]{3}$/.test(x.from) || !/^[A-Z]{3}$/.test(x.to) || x.from === x.to) return paintD('출발 공항과 도착 공항을 HKG처럼 세 글자로 넣어 주세요.');
      x.found = {say: '홍콩공항 운항표에서 찾고 있어요.'}; x.no = ''; paintD(); d.querySelectorAll('input,select,button').forEach(e => { if (e.id !== 'e-no') e.disabled = true; });
      try { await seek(i); } catch { return lost(); } if (d.open) { paintD(); const g = d.querySelector(`[data-fi="${i}"]`) || d.querySelector(`[data-fn="${i}"]`); if (g) g.focus({preventScroll: true}); }
    });
    d.querySelectorAll('[data-fi]').forEach(b => b.onclick = () => { grab(); const x = its[+b.dataset.fi], r = x.found; if (!r) return paintD(); useNo(x, r, b.dataset.no); r.key = findKey(x, date); paintD(); });
    d.querySelectorAll('[data-fa]').forEach(b => b.onclick = () => { grab(); const r = its[+b.dataset.fa].found; if (r) r.all = true; paintD(); });
    $('e-no').onclick = () => d.close();
    $('e-ok').onclick = async () => {
      const code = $('e-code') && $('e-code').value.trim().toUpperCase(); grab(); if (!date) return paintD('날짜를 골라 주세요.');
      let r = kind === 'none' ? [] : kind === 'off' || kind === 'leave' ? [{t: kind, code: items && items[0] && items[0].t === kind ? items[0].code || '' : ''}] : kind === 'etc' ? [{t: 'etc', code: code || '기타'}] : its;
      let note;
      if (kind === 'fly') {
        its = r = r.filter(x => x.t === 'fly'); if (r.some(x => !/^[A-Z]{3}$/.test(x.from) || !/^[A-Z]{3}$/.test(x.to) || x.from === x.to)) return paintD('공항은 HKG처럼 세 글자로 넣어 주세요.');
        // 편명을 비워 두면 저장하기 전에 찾아서 넣는다
        const no = r.map((x, i) => (x.no ? -1 : i)).filter(i => i >= 0);
        if (no.length) {
          $('e-ok').disabled = true; $('e-ok').textContent = '편명 찾는 중'; for (const i of no) { try { await seek(i); } catch { return lost(); } if (!d.open) return; }
          if (r.some(x => !x.no)) return paintD(r.some(x => !x.no && x.found && (x.found.list || []).length) ? '편명을 고르고 다시 저장해 주세요.' : '편명을 찾지 못했어요.');
          note = `${no.map(i => r[i].no).join(', ')}편을 찾아서 저장했어요`;
        }
        if (r.some(x => !/^CX\d{1,4}$/.test(x.no))) return paintD('편명은 숫자로 넣어 주세요.');
        r = r.map(({found, ...x}) => x); r.forEach(x => x.date = date); fillTimes(r, city, block); r.forEach(x => delete x.date); if (r.some(x => !x.dep || !x.arr)) return paintD('출근이나 이륙 시각 중 하나는 있어야 해요.');
      }
      $('e-ok').disabled = true; try { await done(r, date, note); d.close(); } catch (e) { if (!can()) { d.close(); location.hash = '#input'; renderInput(true); } else paintD(why(e)); }
    };
  };
  paintD(); d.showModal();
}
// ── 놀러 가는 날 ──
function editPlan(p, o) {
  const d = $('dlg'), kor = Object.keys(CITIES).filter(c => city(c).country === KR), far = [...Object.keys(CITIES), ...Object.keys(window.EXTRA)].filter(c => c !== BASE && !kor.includes(c)).sort((a, b) => city(a).name.localeCompare(city(b).name, 'ko')).filter((c, i, l) => !i || city(c).name !== city(l[i - 1]).name);
  const today = dateKey(Date.now(), 'Asia/Hong_Kong'), was = p && S.rawPlans.find(q => q.id === p.id), x = p ? {id: p.id, code: p.code, a: p.a, at: p.at, z: p.z, zt: p.zt, memo: p.memo, own: p.own} : {code: o && o.kr === false ? '' : 'ICN', a: (o && o.a) || '', at: '', z: (o && o.a) || '', zt: '', memo: '', own: true};
  let kr = !x.code ? false : kor.includes(x.code), sure = false;
  const grab = () => { for (const n of ['code', 'a', 'at', 'z', 'zt', 'memo']) if ($('n-' + n)) x[n] = $('n-' + n).value.trim(); const r = d.querySelector('[name=who]:checked'); if (r) x.own = r.value === 'own'; };
  const draw = msg => {
    const T = S.txt, open = d.querySelector('details'), t = x.at || x.zt || (open && open.open);
    d.innerHTML = `<form method="dialog"><h2 style="font-size:28px">${p ? '놀러 가는 날 고치기' : '어디로 가나요'}</h2><div class="seg" role="group" aria-label="종류"><button type="button" data-kr="1" aria-pressed="${kr}">한국 가기</button><button type="button" data-kr="0" aria-pressed="${!kr}">놀러 가기</button></div>
    <label>도시<select id="n-code">${x.code ? '' : '<option value="">고르세요</option>'}${(kr ? kor : far).map(c => `<option value="${c}" ${c === x.code ? 'selected' : ''}>${esc(city(c).name)}${kr ? '' : `, ${esc(city(c).country)}`}</option>`).join('')}</select></label>
    <div class="g2"><label>도착하는 날<input type="date" id="n-a" min="${p ? '' : addDays(today, -7)}" value="${esc(x.a)}"></label><label>떠나는 날<input type="date" id="n-z" value="${esc(x.z)}"></label></div>
    <details ${t ? 'open' : ''}><summary>시각도 알면 넣기</summary><div class="g2"><label>도착 시각<input type="time" id="n-at" value="${esc(x.at)}"></label><label>떠나는 시각<input type="time" id="n-zt" value="${esc(x.zt)}"></label></div><p class="soft">그 도시의 현지 시각이에요. 비워 두어도 괜찮아요.</p></details>
    <label>메모<input id="n-memo" maxlength="60" placeholder="없어도 돼요" value="${esc(x.memo)}"></label>
    ${T ? `<fieldset class="who"><legend>${esc(T.pick)}</legend>${[['own', T.own, T.ownNote], ['all', T.all, T.allNote]].map(([v, n, s]) => `<label><input type="radio" name="who" value="${v}" ${(v === 'own') === (x.own !== false) ? 'checked' : ''}><span><b>${esc(n)}</b><small>${esc(s)}</small></span></label>`).join('')}</fieldset>` : ''}
    <p class="late" role="alert">${esc(msg || '')}</p><div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" class="btn" id="n-ok">저장</button><button type="button" class="btn line" id="n-no">닫기</button>${p ? `<button type="button" class="text" id="n-del" style="margin-left:auto">${sure ? '한 번 더 누르면 지워요' : '지우기'}</button>` : ''}</div></form>`;
    d.querySelectorAll('[data-kr]').forEach(b => b.onclick = () => { grab(); const k = b.dataset.kr === '1'; if (k !== kr) { kr = k; x.code = kr ? 'ICN' : ''; } draw(); });
    $('n-a').onchange = () => { grab(); if (!x.z || x.z < x.a) { x.z = x.a; $('n-z').value = x.a; } $('n-z').min = x.a; };
    $('n-no').onclick = () => d.close();
    if ($('n-del')) $('n-del').onclick = async () => { grab(); if (!sure) { sure = true; return draw(); } $('n-del').disabled = true; try { await savePlan({gone: p.id}, '', was); if (S.sel === p.key) { S.sel = null; render(); } d.close(); } catch (e) { fail(e); } };
    $('n-ok').onclick = async () => {
      grab(); if (!x.code) return draw('도시를 골라 주세요.'); if (!x.a || !x.z) return draw('날짜를 골라 주세요.'); if (x.z < x.a) return draw('떠나는 날이 도착하는 날보다 빨라요.'); if (x.a === x.z && x.at && x.zt && x.zt <= x.at) return draw('떠나는 시각이 도착 시각보다 빨라요.');
      $('n-ok').disabled = true; try { await savePlan(x, '', was); d.close(); S.month = x.a.slice(0, 7); if (V.name === 'input') renderInput(true); } catch (e) { fail(e); }
    };
  };
  const fail = e => { if (!can()) { d.close(); location.hash = '#input'; renderInput(true); } else draw(why(e)); };
  draw(); if (!d.open) d.showModal();
}
function showBar() { const b = $('bar'), on = WEB && S.open && S.txt; b.hidden = !on; if (!on) { b.innerHTML = ''; return; } if (b.innerHTML) return; b.innerHTML = `<span>${esc(S.txt.bar)}</span><button>${esc(S.txt.shut)}</button>`; b.querySelector('button').onclick = () => shut(); }

// ── 근무표 약자 ──
const GUESS = {G: ['off', '쉬는 날'], LP: ['leave', '휴가'], AL: ['leave', '휴가'], LV: ['leave', '휴가'], L: ['leave', '휴가']};
const PICK = [['off', '쉬는 날'], ['leave', '휴가'], ['etc', '대기'], ['etc', '교육']];
// 일정에 나오지만 아직 뜻을 모르는 약자: [약자, 날짜들]
function unknown(days) {
  const m = new Map(), add = (c, k) => { if (!S.codes[c] && /^(sd:)?[A-Z0-9]{1,6}$/.test(c)) { if (!m.has(c)) m.set(c, []); m.get(c).push(k); } };
  for (const k of Object.keys(days).sort()) for (const it of days[k]) { if (it.t === 'fly') { if (it.sd) add('sd:' + it.sd, k); } else if (it.code) add(it.code, k); }
  return [...m];
}
function askItem(c, ds) {
  const sd = c.startsWith('sd:'), n = sd ? c.slice(3) : c, g = GUESS[c], has = S.codes[c], day = k => { const [, m, d] = k.split('-'); return `${+m}월 ${+d}일`; };
  const where = !ds.length ? '' : ds.length === 1 ? `${day(ds[0])}${sd ? ' 비행에' : '에'} 있어요.` : `${day(ds[0])}부터 ${ds.length}번 나와요.`;
  return `<li data-w="${esc(c)}"><b class="code">${esc(n)}</b><div><p>${sd ? '비행 옆 SD 칸에 적힌 약자예요. ' : ''}${where}${has ? ` 지금은 "${esc(has.n)}"로 기억하고 있어요.` : g ? ` 지금은 ${g[1] === '휴가' ? '휴가로' : '쉬는 날로'} 보고 있어요.` : ''}</p>${sd ? '' : `<p class="picks">${PICK.map(([t, w]) => `<button type="button" class="chip" data-t="${t}" data-n="${w}">${w}</button>`).join('')}</p>`}<form class="own-word"><input maxlength="16" placeholder="${sd ? '무슨 뜻인가요' : '직접 쓰기'}" aria-label="${esc(n)}의 뜻"><button class="btn small">기억하기</button></form></div></li>`;
}
const askList = l => `<ul class="ask">${l.map(([c, ds]) => askItem(c, ds)).join('')}</ul>`;
function askBox() {
  if (S.ask) return `<div class="box askbox"><h3>뜻을 고칠게요</h3>${askList([[S.ask, unknownDays(S.ask)]])}<p><button class="text" data-later="">그대로 두기</button></p></div>`;
  const l = unknown({...S.raw, ...(S.draft || {})}).filter(([c]) => !S.skip.includes(c)); if (!l.length) return '';
  return `<div class="box askbox"><h3>이 약자는 무슨 뜻인가요?</h3><p>한 번 알려 주면 계속 기억하고, 앞으로 넣는 스케줄에도 써요.</p>${askList(l)}<p><button class="text" data-later="${esc(l.map(q => q[0]).join(' '))}">나중에 알려 주기</button></p></div>`;
}
const unknownDays = c => Object.keys(S.raw).sort().filter(k => S.raw[k].some(it => (it.t === 'fly' ? 'sd:' + it.sd : it.code) === c));
function knownBox() {
  const l = Object.keys(S.codes).sort(), open = unknown(S.raw).filter(([c]) => S.skip.includes(c)); if (!l.length && !open.length) return '';
  return `<div style="margin-top:48px"><h2>약자 뜻</h2><ul class="days words">${l.map(c => `<li><span>${esc(c.replace('sd:', ''))}</span><span>${esc(S.codes[c].n)}</span><button class="text" data-re="${esc(c)}">고치기</button></li>`).join('')}${open.map(([c]) => `<li><span>${esc(c.replace('sd:', ''))}</span><span class="soft">아직 몰라요</span><button class="text" data-re="${esc(c)}">알려 주기</button></li>`).join('')}</ul></div>`;
}
function wireAsk(el, done) {
  const go = async (c, t, n, li) => { li.querySelectorAll('button,input').forEach(b => { b.disabled = true; }); try { await saveWord(c, {t, n}); if (done) done(); else renderInput(true); } catch (e) { toast(why(e)); if (!can()) { if ($('dlg').open) $('dlg').close(); location.hash = '#input'; } if (!done || !can()) renderInput(true); else done(); } };
  el.querySelectorAll('[data-w]').forEach(li => {
    li.querySelectorAll('.chip').forEach(b => b.onclick = () => go(li.dataset.w, b.dataset.t, b.dataset.n, li));
    li.querySelector('form').onsubmit = e => { e.preventDefault(); const n = li.querySelector('input').value.trim(); if (n) go(li.dataset.w, /휴무|쉬는|쉼|비번/.test(n) ? 'off' : /휴가|연차|병가/.test(n) ? 'leave' : 'etc', n, li); };
  });
  el.querySelectorAll('[data-later]').forEach(b => b.onclick = () => { S.ask = ''; later(b.dataset.later.split(' ')); if (done) $('dlg').close(); renderInput(true); });
  el.querySelectorAll('[data-re]').forEach(b => b.onclick = () => { S.ask = b.dataset.re; renderInput(true); $('input').scrollIntoView({block: 'start'}); });
}
const later = l => { S.skip = [...new Set([...S.skip, ...l.filter(Boolean)])]; store.set('skip', S.skip.join(' ')); };
// 방금 저장한 날에 처음 보는 약자가 있으면 바로 물어본다. 답하지 않아도 일정은 이미 저장되어 있다
function askNew(map) {
  const d = $('dlg'), l0 = unknown(map).map(q => q[0]); if (!l0.length) return;
  const draw = () => {
    const l = unknown(map).filter(([c]) => l0.includes(c) && !S.skip.includes(c)); if (!l.length) { if (d.open) d.close(); return renderInput(true); }
    d.innerHTML = `<h2 style="font-size:28px">이 약자는 무슨 뜻인가요?</h2><p style="margin:12px 0">일정은 저장했어요. 뜻을 알려 주면 다음부터는 묻지 않고 바로 써요.</p>${askList(l)}<p style="margin-top:8px"><button class="text" data-later="${esc(l.map(q => q[0]).join(' '))}">나중에 알려 주기</button></p>`;
    wireAsk(d, draw); if (!d.open) d.showModal();
  };
  setTimeout(draw, 60);
}

// ── 사용법 ──
// 기기와 브라우저마다 다른 홈 화면 추가 방법. 지금 쓰는 것을 먼저 펼친다
const HOWTO = [
  ['is', '아이폰 Safari', ['화면 아래 공유 버튼(네모에서 위로 나가는 화살표)을 눌러요. 안 보이면 주소창 옆 점 세 개(⋯)를 누르고 "공유"를 골라요.', '목록을 내려 "홈 화면에 추가"를 눌러요.', '"웹 앱으로 열기"가 있으면 켠 채로 두고 "추가"를 눌러요.']],
  ['ic', '아이폰 Chrome', ['주소창 오른쪽의 공유 버튼을 눌러요.', '목록을 내려 "홈 화면에 추가"를 눌러요. 안 보이면 "더 보기"를 먼저 눌러요.', '"추가"를 눌러요.']],
  ['ac', '안드로이드 Chrome', ['오른쪽 위 점 세 개(⋮)를 눌러요.', '"홈 화면에 추가"나 "앱 설치"를 눌러요.', '"설치"나 "추가"를 눌러요.']],
  ['as', '삼성 인터넷', ['오른쪽 아래 메뉴(≡)를 눌러요.', '"현재 페이지 추가"를 누르고 "홈 화면"을 골라요.', '"추가"를 눌러요.']]];
function mine() { const u = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1); return ios ? (/CriOS/.test(u) ? 'ic' : 'is') : /SamsungBrowser/.test(u) ? 'as' : /Android/.test(u) ? 'ac' : 'is'; }
const KAKAO = /KAKAOTALK/i.test(navigator.userAgent);
const iconSay = () => (KAKAO ? `<b>카카오톡 안에서는 아이콘을 만들 수 없어요.</b> ${/^i/.test(mine()) ? '오른쪽 아래 공유 버튼을 눌러 Safari나 Chrome으로' : '오른쪽 아래 더보기(⋮)에서 "다른 브라우저로 열기"를 눌러'} 먼저 열어 주세요.` : '아이콘을 만들어 두면 앱처럼 바로 열려요.');
function iconHelp() {
  const m = KAKAO ? '' : mine();
  return `${asked ? '<button class="btn" id="g-add">홈 화면에 추가</button>' : ''}<div class="how">${HOWTO.map(([k, n, l]) => `<details name="how" ${k === m ? 'open' : ''}><summary>${n}</summary><ol>${l.map(t => `<li>${t}</li>`).join('')}</ol></details>`).join('')}</div>`;
}
function openGuide() {
  const g = $('guide'), H = homeName(), tab = n => `<span class="gtab">${n}</span>`, plane = '<svg viewBox="-12 -12 24 24"><path d="M11 0Q10-1.8 6-1.8H3L-2-9.5h-2.4L-2-1.8l-4 .2L-8-4h-1.6L-8.4 0-9.6 4H-8l2-2.4 4 .2-2.4 7.7H-2L3 1.8h3Q10 1.8 11 0Z"/></svg>';
  const rows = [
    [`<div class="gmap"><u></u><i>${plane}</i><s></s></div>`, '지금 어디 있는지', `${tab('지금')} 화면 맨 위에 비행 중인지, 쉬는 중인지 나와요. 빨간 비행기가 지금 위치, 실선이 지나온 길, 점선이 남은 길이에요.`],
    [`<span class="gbtn">${ACT.re}새로고침</span>`, '실제 위치와 지연', '비행 중에 화면을 열어 두면 3분쯤마다 저절로 바뀌어요. 바로 보고 싶으면 이 버튼을 누르세요. 바다 위에서는 신호가 끊겨서 예정 시각으로 계산한 위치가 나올 수 있어요.'],
    ['<div class="gtime"><b>15:25</b><small>' + H + ' 16:25</small></div>', '시각 보는 법', `큰 글씨는 그 도시의 현지 시각이고, 아래 작은 글씨는 ${H} 시각이에요. "예상"과 "추정"이 붙은 시각은 조금 달라질 수 있어요.`],
    ['<div class="gpills"><span class="pill turn">턴</span><span class="pill layover">레이오버</span></div>', '턴과 레이오버', '턴은 도착했다가 바로 돌아오는 비행이고, 레이오버는 그 도시에서 자고 오는 비행이에요.'],
    ['<div class="gcards"><i></i><i></i><i></i></div>', '다른 비행 보기', '지도 아래 카드를 옆으로 넘기다가 누르면 그 비행이 나와요. "지금으로"를 누르면 돌아와요.'],
    ['<div class="gcal">' + ['turn', '', 'layover', 'layover', '', 'leave', 'leave', 'leave'].map(c => `<i class="${c}"></i>`).join('') + '</div>', '한 달 일정', `${tab('일정')}에서 달력으로 봐요. 초록은 레이오버, 모래색은 턴이에요. 날짜를 누르면 그 비행을 찾아 줘요.`],
    ['<div class="gcity"><b>도시</b></div>', '어떤 도시인지', `${tab('도시')}에서 지금 몇 시인지, 뭐가 맛있고 유명한지 볼 수 있어요.`],
    [`<div class="gwear">${hang('coat')}${hang('sweater')}</div>`, '뭐 입을지', '일정 아래에 지금 있는 도시 날씨에 맞는 옷이 걸려 있어요. 막대는 입는 시간이에요. "추워요"나 "더워요"를 누르면 다음부터 거기에 맞춰 골라요. 자고 오는 비행이 있으면 챙길 옷도 나와요.'],
    WEB ? ['<div class="glock"><svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z"/></svg></div>', '스케줄 고치기', `${tab('수정')}에서 비밀번호를 넣고 근무표 캡처를 올리면 저절로 채워져요. 편명을 몰라도 출발지와 도착지, 시각을 넣으면 찾아 줘요. 하루씩 고칠 수도 있어요. 보는 건 비밀번호 없이 할 수 있어요.`] :
      ['<div class="glock"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7"/></svg></div>', '스케줄 넣기', `${tab('입력')}에 스케줄 캡처를 올리면 Claude가 읽어요. 편명을 몰라도 출발지와 도착지, 시각을 넣으면 찾아 줘요. 저장하면 공유 링크에도 나와요.`]];
  if (WEB) rows.push(['<div class="ghome"><img src="icon.png" alt=""></div>', '홈 화면에 아이콘 만들기', APPED ? '지금 홈 화면 아이콘으로 열었어요. 다음에도 이 아이콘만 누르면 돼요.' : iconSay(), APPED ? '' : iconHelp()],
    ['<div class="glock"><svg viewBox="0 0 24 24"><path d="M12 19.5h.01M8.5 15.8a5 5 0 0 1 7 0M5.2 12.3a9.8 9.8 0 0 1 3.6-2.3M18.8 12.3a9.8 9.8 0 0 0-4.6-2.6M2 8.8a14.6 14.6 0 0 1 3.6-2.5M22 8.8A14.6 14.6 0 0 0 10.4 5M3 3l18 18"/></svg></div>', '비행기 모드에서 보기', `${!('serviceWorker' in navigator) ? '이 브라우저에서는 비행기 모드일 때 열 수 없어요. Safari나 Chrome으로 열어 주세요.' : '인터넷이 될 때 한 번 열어 두면 비행기 모드에서도 열려요. 마지막으로 받은 스케줄과 날씨가 나오고, 지금 어디쯤인지는 예정 시각으로 계산해요. 실제 위치와 스케줄 고치기는 인터넷이 있어야 해요.'}${APPED || !('serviceWorker' in navigator) ? '' : ' 아이콘을 만들었다면 그 아이콘으로도 인터넷이 될 때 한 번 열어 두세요.'}<b class="gok" id="g-off" hidden></b>`]);
  g.innerHTML = `<div class="ghead"><h2 id="g-title" tabindex="-1" autofocus>사용법</h2><button class="gx" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><ul>${rows.map(([v, t, d, more]) => `<li><div class="gv" aria-hidden="true">${v}</div><div><h3>${t}</h3><p>${d}</p>${more || ''}</div></li>`).join('')}</ul><p class="gend"><button class="btn">알겠어요</button></p>`;
  if ($('g-add')) $('g-add').onclick = async () => { const e = asked; asked = null; if (!e) return; $('g-add').disabled = true; e.prompt(); const r = await e.userChoice.catch(() => null); if (r && r.outcome === 'accepted') g.close(); else if ($('g-add')) $('g-add').remove(); };
  if ($('g-off') && 'caches' in window) caches.keys().then(async k => { const n = k.find(x => /^shell-/.test(x)), ok = n && navigator.serviceWorker.controller && store.get('snap') && await caches.match('land.json', {cacheName: n}), e = $('g-off'); if (!e || !('serviceWorker' in navigator)) return; e.textContent = ok ? '이 기기는 준비됐어요.' : '아직 준비하고 있어요. 잠시 뒤 다시 열어 보세요.'; e.hidden = false; }).catch(() => {});
  g.querySelectorAll('.gx,.gend .btn').forEach(b => b.onclick = () => g.close());
  g.onclick = e => { if (e.target === g) g.close(); }; g.onclose = () => document.body.classList.remove('still');
  document.body.classList.add('still'); g.showModal(); g.scrollTop = 0;
}
$('b-help').onclick = openGuide;
// 한 화면쯤 내려가면 맨 위로 버튼이 나타난다
const up = $('up'), showUp = () => { const off = window.scrollY < window.innerHeight * .7; up.classList.toggle('off', off); up.tabIndex = off ? -1 : 0; };
window.addEventListener('scroll', showUp, {passive: true}); showUp();
up.onclick = () => window.scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});

// ── 공통 ──
let tt; function toast(t, undo) { const e = $('toast'); e.innerHTML = `<span>${esc(t)}</span>${undo ? '<button class="text">되돌리기</button>' : ''}`; if (undo) e.querySelector('button').onclick = () => { e.hidden = true; Promise.resolve(undo()).catch(x => toast(why(x))); }; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, undo ? 7000 : 2600); }
const V = {name: 'now', code: ''};
function route() {
  const h = location.hash.slice(1) || 'now', m = h.match(/^city-([A-Z]{3})$/); V.name = m ? 'city' : ['now', 'plan', 'city', 'input'].includes(h) ? h : 'now'; V.code = m ? m[1] : '';
  for (const n of ['now', 'plan', 'city', 'input']) $('v-' + n).hidden = n !== V.name;
  document.querySelectorAll('.top nav a').forEach(a => a.dataset.v === V.name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('cities').innerHTML = ''; window.scrollTo(0, 0); render();
  if (V.name === 'input' && S.at && Date.now() - S.at > 20000 && (WEB || store.get('live') === '1')) pull(); // 고치기 전에 다른 기기에서 바뀐 것을 먼저 받는다
}
function render() { showBar(); V.name === 'now' ? renderNow() : V.name === 'plan' ? renderPlan() : V.name === 'city' ? renderCity(V.code) : renderInput(); }
const ro1 = new ResizeObserver(() => { if (lastMap && V.name === 'now') { paint(lastMap); if ($('roads')) drawRoads($('roads'), skyRoads); } }); ro1.observe($('hero'));
landReady.then(() => { if (lastMap && V.name === 'now') { paint(lastMap); if ($('roads')) drawRoads($('roads'), skyRoads); } }); if (document.fonts) document.fonts.ready.then(() => { if (lastMap && V.name === 'now') paint(lastMap); });
const tick = () => { if (!document.hidden) { if (V.name === 'now' || V.name === 'plan' || (V.name === 'city' && !V.code)) render(); if ((WEB || store.get('live') === '1') && (S.cut || Date.now() - S.at > (S.loaded ? 4 : .8) * MIN)) pull().then(auto); else auto(); fresh(); } };
setTimeout(() => { tick(); setInterval(tick, 60000); }, 60000 - Date.now() % 60000 + 50);
let gone = 0; document.addEventListener('visibilitychange', () => {
  // 잠금을 푼 채 자리를 비우면 다시 잠근다. "다시 묻지 않기"를 고른 기기는 그대로 둔다
  if (document.hidden) gone = Date.now(); else if (gone && Date.now() - gone > 15 * MIN && !store.get('tok')) shut(true);
  tick();
});
// 공유 링크가 열려 있는 동안 화면이 새로 올라오면 새로고침을 권한다
async function fresh() {
  if (!WEB || !VER || $('newver')) return;
  try {
    const v = (await (await fetch(`version.json?t=${Date.now()}`, {cache: 'no-store'})).json()).v; if (!v || v === VER || S.later === v) return;
    const b = document.createElement('div'); b.id = 'newver'; b.setAttribute('role', 'status');
    b.innerHTML = '<button class="go"><i aria-hidden="true"><svg viewBox="-12 -12 24 24"><path d="M11 0Q10-1.8 6-1.8H3L-2-9.5h-2.4L-2-1.8l-4 .2L-8-4h-1.6L-8.4 0-9.6 4H-8l2-2.4 4 .2-2.4 7.7H-2L3 1.8h3Q10 1.8 11 0Z"/></svg></i><span><b>새 버전이 도착했어요</b><span>눌러서 새로고침하세요</span></span></button><button class="x" aria-label="나중에"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>';
    b.querySelector('.go').onclick = async () => { b.classList.add('fly'); try { await fetch(location.pathname + location.search, {cache: 'reload'}); } catch {} location.reload(); };
    b.querySelector('.x').onclick = () => { S.later = v; b.remove(); }; document.body.append(b);
  } catch {}
}
if (WEB) { document.querySelector('.top [data-v=input]').textContent = '수정'; setTimeout(fresh, 4000); }
// 새 버전이 올라와도 보던 비행과 확인 중이던 내용은 이어서 보여 준다
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({sel: S.sel, month: S.month, draft: S.draft, find: S.find}));
const start = d => { Object.assign(S, d && typeof d === 'object' ? {sel: d.sel || null, month: d.month || null, draft: d.draft || null, find: d.find || ''} : {}); boot(); };
hot && hot.ready ? hot.ready(start) : start(hot && hot.data);
}
