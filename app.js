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

const S = {db: null, loaded: false, fail: '', months: {}, live: {}, prefs: {}, days: {}, legs: [], trips: [], sel: null, month: null, busy: false, note: '', web: false, draft: null, find: '', srv: {}, hint: '', url: '', pin: '', pinNote: '', at: 0, tried: {}, copy: null};
window.EXTRA = {};
const nick = () => S.prefs.nick || '그녀', home = () => S.prefs.tz || 'Asia/Seoul';
const homeName = () => ({'Asia/Seoul': '한국', 'Asia/Hong_Kong': '홍콩', 'Asia/Tokyo': '일본', 'America/New_York': '뉴욕', 'America/Los_Angeles': 'LA', 'Europe/London': '런던', 'Australia/Sydney': '시드니'}[home()] || '한국');
const liveOf = l => { const a = S.live[l.id], b = S.srv[l.id]; return (a && b ? (b.at > a.at ? b : a) : a || b) || null; };

// ── 데이터 ──
function rebuild() {
  S.days = {}; for (const m of Object.keys(S.months).sort()) Object.assign(S.days, S.months[m].days || {});
  S.legs = buildLegs(S.days, city); S.trips = buildTrips(S.legs);
}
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
  store.set('k', KEY);
  if (!new URLSearchParams(location.search).get('k')) history.replaceState(null, '', `?k=${encodeURIComponent(KEY)}${location.hash}`);
  try { const c = JSON.parse(store.get('snap')); if (c && c.months) take(c); } catch {}
  await pull(); auto();
}
async function call(body) {
  const r = await fetch(API, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({k: KEY, ...body})}), j = await r.json();
  if (j.err) throw {code: j.err, left: j.left, sec: j.sec}; return j;
}
async function sql(query) {
  const mcp = await use('mcp'); if (!mcp) throw {code: 'blocked_by_policy'};
  const m = JSON.stringify(await mcp.callTool(LIVE.server, LIVE.tool, {project_id: LIVE.project, query})).match(/FLT@@([A-Za-z0-9+/=]+)@@/); if (!m) throw {code: 'tool_error'};
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))));
}
const owner = async p => { const j = await sql(`select flight.owner(convert_from(decode('${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(p))))}','base64'),'UTF8')::jsonb) as r -- ${Date.now()}`); if (j.err) throw {code: j.err}; return j; };
const flatKey = v => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x));
function take(j) {
  const changed = flatKey(j.months) !== flatKey(S.months);
  S.months = j.months; S.srv = j.live || {}; S.hint = j.hint || S.hint; S.url = j.url || S.url; S.loaded = true; S.fail = '';
  for (const [c, v] of Object.entries(j.guides || {})) if (Array.isArray(v) && !CITIES[c]) window.EXTRA[c] = v;
  rebuild(); render(); return changed;
}
async function pull() {
  if (S.pulling || document.hidden) return; S.pulling = true; const had = S.at;
  try {
    const j = WEB ? await call({op: 'get'}) : await owner({op: 'get'}); S.at = Date.now();
    if (WEB) store.set('snap', JSON.stringify({months: j.months, live: j.live, guides: j.guides, hint: j.hint})); else mirror(j);
    if (take(j) && had) toast('스케줄이 새로 바뀌었어요');
  } catch (e) {
    if (WEB && e && e.code === 'key') { S.fail = '이 링크는 더 이상 쓸 수 없어요. 새 링크를 받아 주세요.'; S.loaded = false; store.set('snap', ''); render(); }
    else if (WEB && !S.loaded) { S.fail = '서버에 연결하지 못했어요. 1분마다 다시 시도할게요.'; render(); }
  }
  S.pulling = false;
}
// Claude 버전에 남겨 두는 사본. 커넥터를 허용하기 전에도 바로 보이게 한다
async function mirror(j) { if (!S.db || !S.copy) return; for (const [m, v] of Object.entries(j.months)) if (flatKey(v) !== flatKey(S.copy[m])) await S.db.doc('roster/' + m).set(v).catch(() => {}); }
const why = e => ({pin: `비밀번호가 맞지 않아요. ${e.left}번 더 틀리면 잠시 잠겨요.`, locked: `여러 번 틀려서 잠겼어요. ${span((e.sec || 60) * 1000)} 뒤에 다시 넣어 주세요.`, bad: '저장할 수 없는 내용이 있어요. 편명과 시각을 확인해 주세요.', not_granted: '저장하려면 Supabase 연결을 허용해 주세요.', approval_required: '저장하려면 Supabase 연결을 허용해 주세요.', consent_required: '저장하려면 Supabase 연결을 허용해 주세요.'}[e && e.code] || '저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.');
async function saveDays(map, msg) {
  const before = {}; for (const k of Object.keys(map)) before[k] = S.days[k];
  try {
    const j = WEB ? await call({op: 'save', pin: S.pin, days: map}) : await owner({op: 'save', days: map});
    S.at = Date.now(); if (!WEB) { store.set('live', '1'); await mirror(j); } take(j);
  } catch (e) { if (e && (e.code === 'pin' || e.code === 'locked')) { S.pin = ''; S.pinNote = why(e); } throw e; }
  toast(msg || '저장했어요', () => saveDays(Object.fromEntries(Object.entries(before).map(([k, v]) => [k, v || []])), '되돌렸어요'));
}

// ── 실시간: Supabase에 만들어 둔 함수가 홍콩공항 기록과 위치 신호를 모아 온다 ──
const ERR = {
  not_granted: '연결을 허용하지 않아서 예정 시각으로 보여 드려요.', approval_required: '연결 허용이 필요해요. 버튼을 다시 누르고 허용을 선택해 주세요.',
  not_in_manifest: '연결을 허용하지 않아서 예정 시각으로 보여 드려요.', consent_required: '연결 허용이 필요해요. 버튼을 다시 누르고 허용을 선택해 주세요.',
  server_not_connected: 'Claude 설정의 커넥터에서 Supabase 연결을 확인해 주세요.', needs_reauth: 'Claude 설정의 커넥터에서 Supabase에 다시 로그인해 주세요.',
  tool_error: '추적 서버가 쉬고 있을 수 있어요. Supabase에서 flight-tracker 프로젝트를 깨워 주세요.', blocked_by_policy: '이 화면에서는 실시간 연결을 쓸 수 없어요.'};
const inWindow = l => { const n = Date.now(); return n > l.dep - 26 * HOUR && l.dep > n - 40 * DAY; };
async function refresh(l, quiet) {
  if (S.busy) return; S.busy = true; if (!quiet) S.note = '공항 기록과 위치를 확인하고 있어요.'; render();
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
  if ((!WEB && store.get('live') !== '1') || document.hidden || S.busy || !S.loaded) return;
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

function current(now) { return whereNow(now, S.legs, S.trips, S.days, l => flat(liveOf(l))); }
function view(now) {
  const w = current(now), l = S.sel && S.legs.find(x => x.id === S.sel);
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
  if (v.s === 'turn') return [`${N} 지금 턴 비행 중`, `${c.name} 공항에서 대기 중`, `밖으로 나가지 않고 ${homeName()} 시각 ${hm(e.dep, H)}에 ${ro(l.b.name)} 돌아가요.`];
  if (v.s === 'after') return [`${N} 방금`, `${c.name}에 도착했어요`, `비행기에서 내려 퇴근하는 중이에요.`];
  if (v.s === 'stay') return [`${N} 지금 레이오버`, `${c.name}에서 쉬는 중`, `${mdw(v.stop.to, c.tz)} ${hm(v.stop.to, c.tz)}(현지)에 다시 출근해요. ${span(v.stop.to - now)} 남았어요.`];
  if (v.s === 'peek') {
    const past = now > e.arr, k = l.trip.kind;
    return [`${mdw(l.ds || l.dep, l.a.tz)}, ${relDay(dateKey(l.ds || l.dep, l.a.tz), now)}`, past ? (l.to === BASE ? '홍콩으로 돌아온 비행' : `${l.b.name}에 다녀온 비행`) : l.to === BASE ? '홍콩으로 돌아오는 비행' : `${ro(l.b.name)} 떠나는 비행`, `${l.no}, ${KIND[k]}. ${homeName()} 시각으로 ${hm(e.dep, H)} 이륙, ${hm(e.arr, H)} 도착${past && e.arrReal && e.arrLate >= 10 ? `. ${e.arrLate}분 늦었어요` : past ? '' : ' 예정'}.`];
  }
  const nx = l ? `다음 비행은 ${relDay(dateKey(l.ds || l.dep, l.a.tz), now)}, ${l.no} ${l.b.name}행이에요.` : '예정된 비행이 아직 없어요.';
  if (v.s === 'off') return [`${N} 오늘`, '쉬는 날', nx];
  if (v.s === 'leave') return [`${N} 오늘`, '휴가 중', nx];
  if (v.s === 'etc') return [`${N} 오늘`, `근무 코드 ${v.item.code}`, nx];
  if (v.s === 'home') return [`${N} 오늘`, '비행 없는 날', nx];
  return l ? [`${N0}의 다음 비행`, `${relDay(dateKey(l.ds || l.dep, l.a.tz), now)} ${l.b.name}행`, nx] : ['오늘 스케줄이 없어요', '다음 스케줄을 넣어 주세요', WEB ? '수정 화면에서 넣을 수 있어요.' : '캡처를 올리면 Claude가 읽어서 채워요.'];
}
function sourceLine(v, now) {
  if (S.note) return esc(S.note) + (S.srcs && S.srcs.length ? ' ' + S.srcs.map(s => `<a href="${esc(s.url)}">${esc(s.title || '출처')}</a>`).join(', ') : '');
  const e = v.eff; if (!e || !v.leg) return '';
  const p = e.pos, H = home();
  if (v.s === 'air' && p && p.fresh) return `${hm(p.at, H)} 기준 실제 위치예요. 고도 ${Math.round(p.alt * .3048 / 100) * 100}m, 시속 ${Math.round(p.gs * 1.852 / 10) * 10}km, 남은 거리 ${Math.round(p.left / 10) * 10}km.`;
  if (e.hk && e.hk.ms) return `홍콩공항 기록: ${esc(e.hk.ko)}${v.leg.from === BASE ? ` (예정 ${hm(v.leg.dep, 'Asia/Hong_Kong')})` : ` (예정 ${hm(v.leg.arr, 'Asia/Hong_Kong')})`}, 홍콩 시각.`;
  if (v.s === 'air') return `예정 시각으로 계산한 위치예요. ${liveOf(v.leg) ? '새로고침을' : '실시간 확인을'} 누르면 실제 위치를 찾아봐요.`;
  return '';
}
function renderNow() {
  const now = Date.now(); for (const i of ['clocks', 'trip', 'tiles', 'sky']) $(i).classList.toggle('wait', !S.loaded);
  if (!S.loaded) { $('head').textContent = S.fail ? '잠시만요' : '스케줄을 불러오고 있어요'; $('sub').textContent = S.fail; $('eyebrow').textContent = '그녀의 비행'; paint({now, a: city('HKG')}); return; }
  const v = view(now), [a, b, c] = words(v, now), l = v.leg;
  $('eyebrow').textContent = a; $('head').textContent = b.replace(/ (중|날)$/, '\u00a0$1'); $('sub').textContent = c;
  const cs = l && `CPA${l.no.replace(/\D/g, '')}`;
  $('cta').innerHTML = !l ? '<a class="btn" href="#input">스케줄 넣기</a>' : (inWindow(l) ? `<button class="btn" id="b-live" ${S.busy ? 'disabled' : ''}>${ACT.re}${S.busy ? '확인 중' : liveOf(l) ? '새로고침' : '실시간 확인'}</button>` : '') + (S.web ? `<button class="btn line" id="b-web" ${S.busy ? 'disabled' : ''}>Claude로 검색</button>` : '') + (S.sel && !v.live ? '<button class="btn line" id="b-now">지금으로</button>' : `<a class="btn line" href="https://www.flightradar24.com/data/flights/${esc(l.no.toLowerCase())}">지도에서 추적</a>`);
  if ($('b-live')) $('b-live').onclick = () => { S.srcs = null; refresh(l); };
  if ($('b-web')) $('b-web').onclick = () => askWeb(l);
  if ($('b-now')) $('b-now').onclick = () => { S.sel = null; S.note = ''; render(); };
  $('src').innerHTML = sourceLine(v, now);
  // 빠른 카드
  const from = l && !v.live ? Math.max(0, S.legs.indexOf(l) - 1) : Math.max(0, S.legs.findIndex(x => liveNow(x).arr + HOUR > now));
  const list = S.legs.slice(from, from + 7), act = l && l.id, box = $('quick'), sx = box.scrollLeft;
  box.innerHTML = list.map(x => { const e = liveNow(x), f = now < e.dep ? 0 : now > e.arr ? 1 : fraction(x, e, now); return `<button data-id="${esc(x.id)}" aria-pressed="${x.id === act}"><span>${mdw(x.ds || x.dep, x.a.tz)}</span><b>${esc(x.a.name)}<br>→ ${esc(x.b.name)}</b><span class="num">${esc(x.no)} ${hm(x.dep, x.a.tz)}</span><i><u style="width:${Math.round(f * 100)}%"></u></i></button>`; }).join('');
  box.scrollLeft = sx; box.querySelectorAll('button').forEach(q => q.onclick = () => { S.sel = q.dataset.id; S.note = ''; S.web = false; render(); });
  // 지도
  const e = v.eff, air = v.s === 'air', stay = v.s === 'stay' || v.s === 'after';
  paint({now, a: l ? (stay && v.s === 'stay' ? null : l.a) : city('HKG'), b: v.s === 'stay' ? city(v.code) : l && l.b, frac: air ? v.frac : null, pos: air && e.pos && e.pos.fresh && !e.pos.ground ? e.pos : null, trail: air && l ? (flat(liveOf(l)) || {}).trail : null});
  renderClocks(v, now); renderTrip(v, now); renderTiles(v); renderSky(now);
}
let lastMap = null;
function paint(o) { lastMap = o; const h = $('hero').getBoundingClientRect(), s = $('stage').getBoundingClientRect(); drawMap($('globe'), {x: s.left - h.left, y: s.top - h.top, w: s.width, h: s.height}, o); }

function renderClocks(v, now) {
  const f = v.trip ? v.trip.code : v.code, codes = [...new Set([v.s === 'off' || v.s === 'home' || v.s === 'leave' ? null : v.code, f, BASE].filter(Boolean))].filter(c => city(c).tz !== home());
  const seen = new Set(), rows = [[homeName(), home()], ...codes.filter(c => !seen.has(city(c).tz) && seen.add(city(c).tz)).map(c => [city(c).name, city(c).tz])];
  $('clocks').innerHTML = rows.slice(0, 3).map(([n, tz], i) => `<div><p class="eyebrow">${esc(n)}</p><b>${hm(now, tz)}</b><p class="soft">${mdw(now, tz)}, ${dayWord(now, tz)}${i ? `<br>${tzDiff(tz, now)}` : ''}</p></div>`).join('');
}
function renderTrip(v, now) {
  const t = v.trip, el = $('trip'); el.hidden = !t; if (!t) return;
  const c = city(t.code), H = home();
  const title = t.kind === 'turn' ? `${c.name}에 갔다가 바로 돌아와요` : t.kind === 'layover' ? `${c.name}에서 ${span(t.stay)} 머물러요` : `${ro(c.name)} 가는 비행이에요`;
  const why = t.kind === 'turn' ? `턴은 도착한 공항에서 짧게 준비하고 같은 날 되돌아오는 비행이에요. 공항에 있는 시간은 ${span(t.stay)}이에요.` : t.kind === 'layover' ? `레이오버는 현지에서 자고 오는 비행이에요. ${mdw(t.main.from, c.tz)} ${hm(t.main.from, c.tz)}부터 ${mdw(t.main.to, c.tz)} ${hm(t.main.to, c.tz)}까지 현지에서 쉴 수 있어요.` : '돌아오는 편이 스케줄에 없어서 턴인지 레이오버인지 아직 알 수 없어요.';
  const ev = [];
  t.legs.forEach((l, i) => {
    const e = liveNow(l), chip = (real, sched, isReal, why) => { const d = Math.round((real - sched) / MIN); return !why ? '' : isReal ? (d >= 10 ? `<em class="late">${span(d * MIN)} 늦음</em>` : d <= -10 ? `<em>${span(-d * MIN)} 일찍</em>` : '<em>제시간</em>') : now > real + 2 * HOUR ? `<em class="soft">추정</em>` : d >= 10 ? `<em class="late">${span(d * MIN)} 지연 예상</em>` : `<em>예상</em>`; };
    if (l.ds) ev.push([l.ds, `${l.a.name} 출근`, '', l.a.tz, '']);
    ev.push([e.dep, `${l.a.name} 이륙`, `${l.no} ${l.b.name}행`, l.a.tz, e.cancel ? '<em class="late">결항</em>' : chip(e.dep, l.dep, e.depReal, e.depWhy === 'adsb' ? '' : e.depWhy) || (l.est && l.est.includes('dep') ? '<em class="soft">추정</em>' : '')]);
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
  const el = $('tiles'); el.hidden = !v.trip; if (!v.trip) return;
  const c = city(v.trip.code); if (el.dataset.c === c.code + c.name) return; el.dataset.c = c.code + c.name;
  el.innerHTML = `<div class="row"><h2>${esc(josa(c.name, '은', '는'))} 이런 도시예요</h2></div><div class="car" tabindex="0" aria-label="${esc(c.name)} 안내">${tilesHtml(c)}</div>`;
}
// 이번 달 하늘길: 다닌 길 지도, 숫자, 다가오는 날
const KR = '대한민국', dayKo = k => { const [, m, d] = k.split('-').map(Number); return `${m}월 ${d}일 ${WD[new Date(k + 'T00:00Z').getUTCDay()]}요일`; };
function comingUp(now) {
  const H = home(), today = dateKey(now, H), dd = k => { const n = dayDiff(today, k); return n > 0 ? `D-${n}` : '오늘'; }, out = [];
  let kr = null; for (const t of S.trips) { const i = t.stops.findIndex(s => city(s.code).country === KR), s = t.stops[i]; if (i >= 0 && now < (s.to || t.end)) { kr = {t, s, leg: t.legs[i]}; break; } }
  if (!kr) out.push(['한국에 오는 날', '아직 없어요', '저장된 스케줄에는 더 없어요.']);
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
  const it = items && items[0];
  return !items ? {k: 'void', txt: ''} : !it ? {k: 'void', txt: ''} : it.t === 'off' ? {k: 'off', txt: '휴무'} : it.t === 'leave' ? {k: 'leave', txt: '휴가'} : {k: 'off', txt: it.code || ''};
}
function tripCard(t, now) {
  const c = city(t.code), past = now > t.end;
  return `<article class="trip${past ? ' past' : ''}" id="t-${esc(t.id)}"><div><span class="pill ${t.kind}">${KIND[t.kind]}</span></div><h3>${esc(c.name)}</h3><ul class="legs">${t.legs.map(l => { const e = liveNow(l), d = e.arrReal ? e.arrLate : e.depReal ? e.depLate : null; return `<li><b class="num">${mdw(l.dep, l.a.tz)} ${hm(l.dep, l.a.tz)}</b> ${esc(l.no)}<br>${esc(l.a.name)} → ${esc(l.b.name)} ${hm(l.arr, l.b.tz)} 도착${d == null ? '' : d >= 10 ? ` <span class="late"><b>${span(d * MIN)} ${e.arrReal ? '늦게 도착' : '늦게 출발'}</b></span>` : ` <span class="soft">제시간 ${e.arrReal ? '도착' : '출발'}</span>`}</li>`; }).join('')}</ul><p class="soft">${t.stay ? (t.kind === 'turn' ? `현지 공항에서 ${span(t.stay)}` : `현지에서 ${span(t.stay)}`) : ''}</p><div class="act"><button class="btn small" data-go="${esc(t.legs[0].id)}">${past ? '기록 보기' : '자세히'}</button><a class="btn line small" href="#city-${esc(t.code)}">도시 안내</a></div></article>`;
}
function renderPlan() {
  const el = $('plan'), now = Date.now(), months = Object.keys(S.months).sort();
  if (!S.loaded) { el.innerHTML = `<h2>일정</h2><p class="lead">${esc(S.fail || '불러오고 있어요.')}</p>`; return; }
  if (!months.length) { el.innerHTML = '<h2>아직 스케줄이 없어요</h2><p class="lead">캡처를 올리면 달력이 채워져요.</p><p style="margin-top:20px"><a class="btn" href="#input">스케줄 넣기</a></p>'; return; }
  const today = dateKey(now, home()), m = S.month = S.month && S.months[S.month] ? S.month : months.includes(today.slice(0, 7)) ? today.slice(0, 7) : months[months.length - 1];
  const [y, mo] = m.split('-').map(Number), first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay(), len = new Date(Date.UTC(y, mo, 0)).getUTCDate(), i = months.indexOf(m);
  const trips = S.trips.filter(t => t.legs[0].date.startsWith(m)), off = Object.entries(S.days).filter(([k, v]) => k.startsWith(m) && v[0] && (v[0].t === 'off' || v[0].t === 'leave')).length;
  el.innerHTML = `<div class="monthbar"><h2>${y}년 ${mo}월</h2><button class="rnd" id="m-p" aria-label="이전 달" ${i <= 0 ? 'disabled' : ''}>${ACT.back}</button><button class="rnd" id="m-n" aria-label="다음 달" ${i >= months.length - 1 ? 'disabled' : ''}>${ACT.arrow}</button></div>
  <p class="sum num"><span><b>${trips.filter(t => t.kind === 'layover').length}</b>레이오버</span><span><b>${trips.filter(t => t.kind === 'turn').length}</b>턴</span><span><b>${off}</b>쉬는 날</span></p>
  <div class="cal">${WD.map(w => `<span>${w}</span>`).join('')}${'<i></i>'.repeat(first)}${Array.from({length: len}, (_, d) => { const k = `${m}-${pad(d + 1)}`, x = dayInfo(k), n = x.c ? city(x.c).name : x.txt; return `<button class="${x.k}${k === today ? ' today' : ''}" data-d="${k}" ${!x.t && WEB && !S.pin ? 'disabled' : ''} aria-label="${mo}월 ${d + 1}일 ${esc(n || '비어 있음')}${x.c ? ' ' + KIND[x.k] : ''}"><span>${d + 1}</span>${x.c ? `<b class="en">${esc(x.c)}</b><b class="ko">${esc(n)}</b>` : `<b>${esc(n)}</b>`}</button>`; }).join('')}</div>
  <p class="key"><span style="--c:var(--jade)">레이오버</span><span style="--c:var(--sand)">턴</span><span style="--c:var(--tile)">휴무</span><span style="--c:var(--warm)">휴가</span></p>
  <div class="trips">${trips.map(t => tripCard(t, now)).join('') || '<p>이 달에는 비행이 없어요.</p>'}</div>`;
  $('m-p').onclick = () => { S.month = months[i - 1]; renderPlan(); }; $('m-n').onclick = () => { S.month = months[i + 1]; renderPlan(); };
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { S.sel = b.dataset.go; S.note = ''; S.web = false; location.hash = '#now'; });
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const x = dayInfo(b.dataset.d); if (x.t) { const q = $('t-' + x.t.id); if (q) { q.scrollIntoView({block: 'center', behavior: 'smooth'}); q.classList.add('flash'); setTimeout(() => q.classList.remove('flash'), 1600); } } else editDay(b.dataset.d, S.days[b.dataset.d] || [], it => saveDays({[b.dataset.d]: it})); });
}

// ── 도시 화면 ──
function renderCity(code) {
  const el = $('cities'), now = Date.now();
  if (code) {
    const c = city(code), ts = S.trips.filter(t => t.code === code);
    el.innerHTML = `<div class="chead"><canvas id="cmap" role="img" aria-label="${esc(c.name)} 지도"></canvas><div><a class="text" style="display:inline-grid;place-items:center" href="#city">모든 도시</a><h1>${esc(c.name)}</h1><p class="sub">${esc(c.country)}${c.unknown ? '' : `, 지금 ${mdw(now, c.tz)} ${hm(now, c.tz)}. ${tzDiff(c.tz, now)}`}</p></div></div>
    <div class="band tilesband" style="padding-top:32px">${c.unknown ? `<p class="lead">아직 안내가 없는 도시예요.</p>${WEB ? '' : '<p style="margin-top:16px"><button class="btn" id="b-guide">Claude에게 안내 써 달라고 하기</button></p>'}<p id="g-note" class="soft" role="status"></p>` : `<div class="car" style="margin-top:0" tabindex="0" aria-label="${esc(c.name)} 안내">${tilesHtml(c)}</div>`}</div>
    ${ts.length ? `<div class="band" style="padding-top:0"><h2>${esc(nick())}의 ${esc(c.name)} 비행</h2><div class="trips">${ts.map(t => tripCard(t, now)).join('')}</div></div>` : ''}`;
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { S.sel = b.dataset.go; location.hash = '#now'; });
    if ($('b-guide')) $('b-guide').onclick = () => writeGuide(code);
    const cv = $('cmap'), draw = () => c.lat != null && drawMap(cv, {x: 0, y: 30, w: cv.clientWidth, h: cv.clientHeight * .5}, {now, a: code === BASE ? null : city(BASE), b: c}); draw(); landReady.then(draw); return;
  }
  const n = {}; S.trips.forEach(t => { n[t.code] = (n[t.code] || 0) + 1; });
  const card = c => `<a href="#city-${c.code}" class="${n[c.code] ? 'mine' : ''}"><b>${esc(c.name)}</b><span>${c.unknown ? c.code : `${hm(now, c.tz)} ${dayWord(now, c.tz)}<br>`}${n[c.code] ? `비행 ${n[c.code]}번` : esc(c.country)}</span></a>`;
  const q = S.find.trim().toLowerCase(), all = [...Object.keys(CITIES), ...Object.keys(window.EXTRA)].map(city), hit = c => !q || (c.name + c.country + c.code).toLowerCase().includes(q);
  const mine = Object.keys(n).map(city).filter(hit), rest = all.filter(c => !n[c.code] && hit(c)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const body = `${mine.length ? `<h3 style="margin-top:28px">스케줄에 있는 도시</h3><div class="places">${mine.map(card).join('')}</div>` : ''}${rest.length ? `<h3 style="margin-top:32px">캐세이가 가는 다른 도시</h3><div class="places">${rest.map(card).join('')}</div>` : ''}${mine.length + rest.length ? '' : '<p class="lead">찾는 도시가 없어요.</p>'}`;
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
const itemText = it => it.t === 'fly' ? `${it.no} ${city(it.from).name} → ${city(it.to).name}, ${it.dep || '?'} ~ ${it.arr || '?'}${it.arrOff ? ' (다음 날)' : ''}` : it.t === 'off' ? '휴무' : it.t === 'leave' ? '휴가' : `근무 코드 ${it.code}`;
const dayRows = (days, tag) => Object.keys(days).sort().map(k => { const [, m, d] = k.split('-').map(Number); return `<li><span class="num">${m}/${d} ${WD[new Date(k + 'T00:00Z').getUTCDay()]}</span><span>${days[k].length ? days[k].map(itemText).map(esc).join('<br>') : '<span class="soft">비어 있음</span>'}</span><button class="text" data-${tag}="${k}">고치기</button></li>`; }).join('');
let inputKey = '';
function renderInput(force) {
  const el = $('input'), months = Object.keys(S.months).sort(), key = JSON.stringify([months.map(m => S.months[m]), S.draft, S.prefs, S.loaded, !!S.pin, S.pinNote, S.hint, S.url]);
  if (!force && key === inputKey) return; if (!force && el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== 'file') return; inputKey = key;
  const m = S.month && S.months[S.month] ? S.month : months[months.length - 1];
  const open = !WEB || !!S.pin, prefs = `<div class="box"><h3>표시 설정</h3>${WEB ? '<p>이 기기에서만 바뀌어요.</p>' : ''}<label>부르는 이름<input id="p-nick" maxlength="12" placeholder="그녀" value="${esc(S.prefs.nick || '')}"></label><label>같이 볼 시각<select id="p-tz">${[['Asia/Seoul', '한국'], ['Asia/Hong_Kong', '홍콩'], ['Asia/Tokyo', '일본'], ['Europe/London', '런던'], ['America/New_York', '뉴욕'], ['America/Los_Angeles', 'LA'], ['Australia/Sydney', '시드니']].map(([z, n]) => `<option value="${z}" ${z === home() ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>`;
  const setPrefs = () => { $('p-nick').onchange = e => savePref({nick: e.target.value.trim()}); $('p-tz').onchange = e => savePref({tz: e.target.value}); };
  if (!open) {
    el.innerHTML = `<h2>스케줄 고치기</h2><p class="lead">보는 건 누구나 할 수 있고, 고칠 때만 비밀번호가 필요해요.</p><div class="cols"><form class="box lock" id="lock"><h3>비밀번호</h3>${S.hint ? `<p>힌트: <b>${esc(S.hint)}</b></p>` : ''}<input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="20" aria-label="비밀번호"><p class="late" role="alert" id="pin-note">${esc(S.pinNote)}</p><button class="btn" id="b-pin">열기</button></form>${prefs}</div>`;
    setPrefs();
    $('lock').onsubmit = async e => { e.preventDefault(); const pin = $('pin').value.trim(); if (!pin) return; $('b-pin').disabled = true; try { await call({op: 'pin', pin}); S.pin = pin; S.pinNote = ''; } catch (x) { S.pinNote = x && ['pin', 'locked'].includes(x.code) ? why(x) : '확인하지 못했어요. 잠시 뒤 다시 눌러 주세요.'; } renderInput(true); if ($('pin')) $('pin').focus(); };
    return;
  }
  el.innerHTML = `<h2>${WEB ? '스케줄 고치기' : '스케줄 넣기'}</h2><div class="cols">
  ${WEB ? '' : `<div class="box"><h3>캡처로 한 번에</h3><p>회사 앱 화면이나 PDF 표를 캡처해서 올리면 Claude가 읽어요. 저장하기 전에 확인할 수 있어요.</p><label class="drop" id="drop"><input type="file" id="shots" accept="image/png,image/jpeg,image/webp" multiple><span>캡처 고르기</span><span class="soft" style="font-weight:400;font-size:14px">여러 장을 한꺼번에 골라도 돼요</span></label><p id="shot-note" class="soft" role="status">${esc(S.shotNote || '')}</p></div>`}
  <div class="box"><h3>직접 넣기</h3><p>하루치를 넣거나 바뀐 비행을 고칠 때 쓰세요. 저장하면 공유 링크에도 바로 보여요.</p><p><button class="btn" id="b-add">하루 추가</button></p></div>
  ${S.url ? `<div class="box"><h3>공유 링크</h3><p>로그인 없이 볼 수 있어요. 이 주소를 아는 사람은 누구나 볼 수 있으니 가족에게만 보내 주세요.</p><p style="overflow-wrap:anywhere"><a href="${esc(/^https:\/\//.test(S.url) ? S.url : '')}">${esc(S.url)}</a></p><p><button class="btn" id="b-url">주소 복사</button></p></div>` : ''}${prefs}</div>
  ${S.draft ? `<div style="margin-top:40px"><h2>읽은 내용을 확인해 주세요</h2><p class="lead">${Object.keys(S.draft).length}일치예요. 저장하면 같은 날짜의 기존 스케줄을 바꿔요.</p><ul class="days">${dayRows(S.draft, 'dr')}</ul><p style="display:flex;gap:8px;margin-top:16px"><button class="btn" id="d-save">저장</button><button class="btn line" id="d-drop">버리기</button></p></div>` : ''}
  <div style="margin-top:48px" class="monthbar"><h2>저장된 스케줄</h2>${months.map(x => `<button class="btn small ${x === m ? '' : 'line'}" data-m="${x}">${+x.slice(5)}월</button>`).join('')}</div>${m ? `<ul class="days">${dayRows(S.months[m].days || {}, 'ed')}</ul>` : '<p class="lead">아직 저장된 스케줄이 없어요.</p>'}`;
  if (S.url) $('b-url').onclick = async () => { try { await navigator.clipboard.writeText(S.url); toast('주소를 복사했어요'); } catch { toast('주소를 길게 눌러 복사해 주세요'); } };
  const drop = $('drop'); if (drop) { $('shots').onchange = e => readShots([...e.target.files]);
  drop.ondragover = e => e.preventDefault(); drop.ondrop = e => { e.preventDefault(); readShots([...e.dataTransfer.files]); }; }
  $('b-add').onclick = () => editDay('', [], (it, k) => saveDays({[k]: it}));
  setPrefs();
  if (S.draft) { $('d-save').onclick = async () => { const d = S.draft; try { await saveDays(d, `${Object.keys(d).length}일치를 저장했어요`); S.draft = null; S.shotNote = ''; S.month = Object.keys(d).sort()[0].slice(0, 7); } catch (e) { toast(why(e)); } renderInput(true); }; $('d-drop').onclick = () => { S.draft = null; S.shotNote = ''; renderInput(true); }; }
  el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.month = b.dataset.m; renderInput(true); });
  el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editDay(b.dataset.ed, S.days[b.dataset.ed], it => saveDays({[b.dataset.ed]: it})));
  el.querySelectorAll('[data-dr]').forEach(b => b.onclick = () => editDay(b.dataset.dr, S.draft[b.dataset.dr], it => { S.draft[b.dataset.dr] = it; renderInput(true); }));
}
async function savePref(p) { if (WEB) { S.prefs = {...S.prefs, ...p}; store.set('prefs', JSON.stringify(S.prefs)); inputKey = ''; return toast('저장했어요'); } if (!S.db) return; try { await S.db.doc('prefs/main').set({...S.prefs, ...p}); toast('저장했어요'); } catch { toast('저장하지 못했어요.'); } }
// 이미 아는 구간은 그 시간을, 모르는 구간은 거리로 비행시간을 어림한다
const block = (f, t) => { const k = S.legs.find(l => l.from === f && l.to === t); if (k) return Math.round((k.arr - k.dep) / MIN); const a = city(f), b = city(t); return a.lat == null || b.lat == null ? 180 : Math.round((distKm([a.lat, a.lon], [b.lat, b.lon]) / 820 * 60 + 45) / 5) * 5; };
function clean(raw) {
  const T = x => { const m = String(x ?? '').match(/^(\d{1,2}):?(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? `${pad(m[1])}:${m[2]}` : ''; }, O = x => (+x === 1 ? 1 : 0), out = {};
  for (const d of (raw && raw.days) || []) {
    if (!/^20\d\d-\d\d-\d\d$/.test(d.date || '')) continue;
    const its = (d.items || []).map(x => {
      if (x.type === 'flight') { const no = 'CX' + String(x.no || '').replace(/\D/g, '').replace(/^0+/, ''), from = String(x.from || '').toUpperCase(), to = String(x.to || '').toUpperCase(); return no.length > 2 && /^[A-Z]{3}$/.test(from) && /^[A-Z]{3}$/.test(to) ? {t: 'fly', date: d.date, no, from, to, ac: String(x.ac || '').slice(0, 5), ds: T(x.dutyStart), dep: T(x.dep), depOff: O(x.depPlus), arr: T(x.arr), arrOff: O(x.arrPlus), de: T(x.dutyEnd), deOff: O(x.dutyEndPlus), est: [], sd: String(x.sd || '').slice(0, 5)} : null; }
      const code = String(x.code || '').toUpperCase().slice(0, 6); return code === 'G' ? {t: 'off', code} : /^(LP|AL|LV|L)$/.test(code) ? {t: 'leave', code} : code ? {t: 'etc', code} : null;
    }).filter(Boolean);
    fillTimes(its, city, block); its.forEach(x => delete x.date); out[d.date] = its;
  }
  return out;
}
async function readShots(files) {
  files = files.filter(f => /^image\//.test(f.type)); if (!files.length) return;
  const say = t => { S.shotNote = t; if ($('shot-note')) $('shot-note').textContent = t; }, sample = await use('sample'), lim = sample && await sample.limits().catch(() => null);
  if (!lim || !lim.images) return say('이 화면에서는 캡처를 읽을 수 없어요. claude.ai에서 열거나, 프로젝트 채팅에 캡처를 올려 주시면 제가 넣어 드릴게요.');
  if (files.length > lim.images.maxCount) return say(`한 번에 ${lim.images.maxCount}장까지 읽을 수 있어요.`);
  say(`${files.length}장을 읽고 있어요. 1분쯤 걸려요.`); $('shots').disabled = true;
  try {
    const raw = await sample.json(`These images are screenshots of a Cathay Pacific cabin crew roster, either the phone app (columns: Duty, Sector, A/C, Duty Start/End, SD) or a PDF table (DATE, DUTY, SD, SECTOR, AC TYPE, DUTY START, DEP TIME, ARR TIME, DUTY END). Transcribe every visible day exactly. The month and year are in the heading or the date column.
Rules: "L" after a time means local time and is not part of the time. "+1" means the next day: set the matching Plus field to 1, else 0. The date is the roster row's date. A row without a date belongs to the date above it. Blank days are listed with an empty items array. In the phone app the two times are duty start and duty end, never departure and arrival, so leave dep and arr empty there. Leave unknown fields as "". Images may overlap: list each date once. Never invent a value.
Reply with only this JSON: {"days":[{"date":"2025-03-04","items":[{"type":"flight","no":"CX123","from":"HKG","to":"AAA","ac":"33A","sd":"","dutyStart":"08:00","dep":"","depPlus":0,"arr":"","arrPlus":0,"dutyEnd":"14:30","dutyEndPlus":0}]},{"date":"2025-03-05","items":[]},{"date":"2025-03-06","items":[{"type":"code","code":"G"}]}]}`, {images: files, cache: false});
    const d = clean(raw); if (!Object.keys(d).length) throw {code: 'invalid_json'};
    S.draft = d; S.shotNote = '다 읽었어요. 아래에서 확인해 주세요.';
  } catch (e) { S.shotNote = {rate_limited: 'Claude 사용 한도에 걸렸어요. 나중에 다시 올려 주세요.', not_granted: 'Claude 사용을 허용해야 캡처를 읽을 수 있어요.', image_rejected: '이 파일은 읽을 수 없어요. PNG나 JPG 캡처를 올려 주세요.'}[e && e.code] || '스케줄을 읽지 못했어요. 표가 잘 보이는 캡처로 다시 올려 주세요.'; }
  renderInput(true);
}
function editDay(date, items, done) {
  const d = $('dlg'); let its = JSON.parse(JSON.stringify(items || [])), kind = !its.length ? (date ? 'none' : 'fly') : its[0].t;
  const blank = () => { const p = its.filter(x => x.t === 'fly').pop(); return {t: 'fly', no: '', from: p ? p.to : 'HKG', to: p ? 'HKG' : '', ac: '', ds: '', dep: '', depOff: 0, arr: '', arrOff: 0, de: '', deOff: 0, est: [], sd: ''}; };
  if (kind === 'fly' && !its.length) its = [blank()];
  const grab = () => { its = its.map((x, i) => { const g = n => { const e = d.querySelector(`[name="${n}${i}"]`); return e ? (e.type === 'checkbox' ? +e.checked : e.value.trim()) : x[n]; }; return x.t !== 'fly' ? x : {...x, no: 'CX' + String(g('no')).replace(/\D/g, ''), from: g('from').toUpperCase(), to: g('to').toUpperCase(), ds: g('ds'), dep: g('dep'), depOff: g('depOff'), arr: g('arr'), arrOff: g('arrOff'), de: g('de'), deOff: g('deOff'), est: (x.est || []).filter(k => x[k] === g(k))}; }); if ($('e-date')) date = $('e-date').value; };
  const paintD = msg => {
    d.innerHTML = `<form method="dialog"><h2 style="font-size:28px">${date ? '하루 고치기' : '하루 추가'}</h2><div class="g2"><label>날짜<input type="date" id="e-date" value="${esc(date)}" ${items && items.length || date ? 'disabled' : ''}></label><label>종류<select id="e-kind">${[['fly', '비행'], ['off', '휴무'], ['leave', '휴가'], ['none', '비워 두기'], ['etc', '다른 근무']].map(([v, n]) => `<option value="${v}" ${v === kind ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    ${kind === 'etc' ? `<label>근무 코드<input id="e-code" maxlength="6" value="${esc((its[0] || {}).code || '')}"></label>` : ''}
    ${kind === 'fly' ? its.map((x, i) => { const f = (n, l, t, m) => `<label>${l}<input name="${n}${i}" type="${t || 'text'}" value="${esc(x[n])}" ${m ? `maxlength="${m}"` : ''} autocapitalize="characters"></label>`, c = (n, l) => `<label class="chk"><input type="checkbox" name="${n}${i}" ${x[n] ? 'checked' : ''}>${l}</label>`; return `<fieldset><legend>비행 ${i + 1}</legend><div class="g3">${f('no', '편명', '', 6)}${f('from', '출발 공항', '', 3)}${f('to', '도착 공항', '', 3)}</div><div class="g2">${f('ds', '출근', 'time')}${f('de', '퇴근', 'time')}${f('dep', '이륙', 'time')}${f('arr', '도착', 'time')}</div><div style="display:flex;flex-wrap:wrap;gap:0 16px">${c('depOff', '이륙이 다음 날')}${c('arrOff', '도착이 다음 날')}${c('deOff', '퇴근이 다음 날')}</div>${its.length > 1 ? `<button type="button" class="text" data-x="${i}" style="justify-self:start">이 비행 빼기</button>` : ''}</fieldset>`; }).join('') + '<p class="soft" style="font-size:14px">시각은 모두 현지 시각이에요. 이륙과 도착을 비우면 출퇴근 시각으로 계산해요.</p><button type="button" class="text" id="e-more" style="justify-self:start">같은 날 비행 추가</button>' : ''}
    <p class="late" role="alert">${esc(msg || '')}</p><div style="display:flex;gap:8px"><button type="button" class="btn" id="e-ok">저장</button><button type="button" class="btn line" id="e-no">닫기</button></div></form>`;
    $('e-kind').onchange = e => { grab(); kind = e.target.value; its = kind === 'fly' ? (its[0] && its[0].t === 'fly' ? its : [blank()]) : its; paintD(); };
    if ($('e-more')) $('e-more').onclick = () => { grab(); its.push(blank()); paintD(); };
    d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { grab(); its.splice(+b.dataset.x, 1); paintD(); });
    $('e-no').onclick = () => d.close();
    $('e-ok').onclick = async () => {
      const code = $('e-code') && $('e-code').value.trim().toUpperCase(); grab(); if (!date) return paintD('날짜를 골라 주세요.');
      let r = kind === 'none' ? [] : kind === 'off' ? [{t: 'off', code: 'G'}] : kind === 'leave' ? [{t: 'leave', code: 'LP'}] : kind === 'etc' ? [{t: 'etc', code: code || '기타'}] : its;
      if (kind === 'fly') { r = r.filter(x => x.t === 'fly'); if (r.some(x => !/^CX\d{1,4}$/.test(x.no) || !/^[A-Z]{3}$/.test(x.from) || !/^[A-Z]{3}$/.test(x.to))) return paintD('편명은 숫자로, 공항은 HKG처럼 세 글자로 넣어 주세요.'); r.forEach(x => x.date = date); fillTimes(r, city, block); r.forEach(x => delete x.date); if (r.some(x => !x.dep || !x.arr)) return paintD('출근이나 이륙 시각 중 하나는 있어야 해요.'); }
      $('e-ok').disabled = true; try { await done(r, date); d.close(); } catch (e) { if (WEB && !S.pin) { d.close(); location.hash = '#input'; renderInput(true); } else paintD(why(e)); }
    };
  };
  paintD(); d.showModal();
}

// ── 사용법 ──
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
    WEB ? ['<div class="glock"><svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z"/></svg></div>', '스케줄 고치기', `${tab('수정')}에서 비밀번호를 넣으면 고칠 수 있어요. 비밀번호를 몰라도 보는 건 모두 할 수 있어요.`] :
      ['<div class="glock"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7"/></svg></div>', '스케줄 넣기', `${tab('입력')}에 스케줄 캡처를 올리면 Claude가 읽어요. 저장하면 공유 링크에도 나와요.`]];
  if (WEB) rows.push(['<div class="ghome"><img src="icon.png" alt=""></div>', '앱처럼 쓰기', '아이폰은 Safari의 공유 메뉴에서, 안드로이드는 Chrome 메뉴에서 "홈 화면에 추가"를 누르면 아이콘이 생겨요. 카카오톡에서 열었다면 먼저 Safari나 Chrome으로 열어 주세요.']);
  g.innerHTML = `<div class="ghead"><h2 id="g-title" tabindex="-1" autofocus>사용법</h2><button class="gx" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><ul>${rows.map(([v, t, d]) => `<li><div class="gv" aria-hidden="true">${v}</div><div><h3>${t}</h3><p>${d}</p></div></li>`).join('')}</ul><p class="gend"><button class="btn">알겠어요</button></p>`;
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
}
function render() { V.name === 'now' ? renderNow() : V.name === 'plan' ? renderPlan() : V.name === 'city' ? renderCity(V.code) : renderInput(); }
const ro1 = new ResizeObserver(() => { if (lastMap && V.name === 'now') { paint(lastMap); if ($('roads')) drawRoads($('roads'), skyRoads); } }); ro1.observe($('hero'));
landReady.then(() => { if (lastMap && V.name === 'now') { paint(lastMap); if ($('roads')) drawRoads($('roads'), skyRoads); } }); if (document.fonts) document.fonts.ready.then(() => { if (lastMap && V.name === 'now') paint(lastMap); });
const tick = () => { if (!document.hidden) { if (V.name === 'now' || V.name === 'plan' || (V.name === 'city' && !V.code)) render(); if ((WEB || store.get('live') === '1') && Date.now() - S.at > (S.loaded ? 4 : .8) * MIN) pull().then(auto); else auto(); fresh(); } };
setTimeout(() => { tick(); setInterval(tick, 60000); }, 60000 - Date.now() % 60000 + 50);
document.addEventListener('visibilitychange', tick);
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
