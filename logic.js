// 시각 계산, 턴/레이오버 구분, 지금 상태 판단. 화면과 무관한 순수 함수만 둔다.
const BASE = 'HKG', MIN = 60000, HOUR = 3600000, DAY = 86400000;
const pad = n => String(n).padStart(2, '0');

const CLOCK = {}; // 시간대마다 하나만 만들어 두고 쓴다. 매번 만들면 화면을 그리는 시간의 절반이 넘게 든다
function tzOffset(tz, ms) {
  const p = {}, f = CLOCK[tz] || (CLOCK[tz] = new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'}));
  for (const x of f.formatToParts(ms)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}
// '2025-03-04' + '16:50' + 날짜 넘김(0/1) → UTC ms
function toUTC(date, hm, off, tz) {
  if (!date || !/^\d{1,2}:\d{2}$/.test(hm || '')) return null;
  const [y, m, d] = date.split('-').map(Number), [h, mi] = hm.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d + (off || 0), h, mi);
  const guess = wall - tzOffset(tz, wall);
  return wall - tzOffset(tz, guess);
}
function parts(ms, tz) {
  const d = new Date(ms + tzOffset(tz, ms));
  return {y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), w: d.getUTCDay()};
}
const dateKey = (ms, tz) => { const p = parts(ms, tz); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
const hm = (ms, tz) => { const p = parts(ms, tz); return `${pad(p.h)}:${pad(p.mi)}`; };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const mdw = (ms, tz) => { const p = parts(ms, tz); return `${p.m}월 ${p.d}일 ${WD[p.w]}`; };
const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

function span(ms) {
  const t = Math.max(0, Math.round(ms / MIN)), d = Math.floor(t / 1440), h = Math.floor((t % 1440) / 60), m = t % 60;
  if (d >= 2) return `${d}일${h ? ' ' + h + '시간' : ''}`;
  const H = d * 24 + h;
  return H ? `${H}시간${m ? ' ' + m + '분' : ''}` : `${m}분`;
}
// 받침에 따른 조사
function josa(w, a, b) {
  const c = w.charCodeAt(w.length - 1) - 0xAC00;
  if (c < 0 || c > 11171) return w + b;
  const f = c % 28;
  if (a === '으로') return w + (f === 0 || f === 8 ? '로' : '으로');
  return w + (f ? a : b);
}
const ro = w => josa(w, '으로', '로');

const RAD = Math.PI / 180;
function distKm(a, b) { // [lat, lon]
  const s = Math.sin((b[0] - a[0]) * RAD / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin((b[1] - a[1]) * RAD / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, s)));
}

// 저장된 달들 → 비행 구간 목록
function buildLegs(days, city) {
  const out = [];
  for (const date of Object.keys(days).sort()) (days[date] || []).forEach((it, i) => {
    if (it.t !== 'fly') return;
    const a = city(it.from), b = city(it.to);
    const g = {...it, date, i, id: `${it.no}_${date}`, a, b,
      dep: toUTC(date, it.dep, it.depOff, a.tz), arr: toUTC(date, it.arr, it.arrOff, b.tz),
      ds: toUTC(date, it.ds, 0, a.tz), de: toUTC(date, it.de, it.deOff, b.tz)};
    if (g.dep == null || g.arr == null) return;
    out.push(g);
  });
  return out.sort((x, y) => x.dep - y.dep);
}
// 홍콩을 떠나 돌아올 때까지를 한 여정으로 묶고, 현지 체류로 턴/레이오버를 나눈다.
function buildTrips(legs) {
  const trips = []; let cur = null;
  for (const l of legs) {
    if (!cur || l.from === BASE || cur.legs[cur.legs.length - 1].to !== l.from) { cur = {legs: [], stops: []}; trips.push(cur); }
    const prev = cur.legs[cur.legs.length - 1];
    if (prev) {
      const gap = l.dep - prev.arr, lay = gap >= 8 * HOUR;
      cur.stops.push({code: l.from, kind: lay ? 'layover' : 'turn', from: lay ? (prev.de || prev.arr) : prev.arr, to: lay ? (l.ds || l.dep) : l.dep});
    }
    cur.legs.push(l); l.trip = cur;
    if (l.to === BASE) { cur.closed = true; cur = null; }
  }
  for (const t of trips) {
    const last = t.legs[t.legs.length - 1];
    if (!t.stops.length) t.stops.push({code: last.to === BASE ? last.from : last.to, kind: 'open', from: last.de || last.arr, to: null});
    const main = t.stops.reduce((x, s) => ((s.to || 0) - s.from > (x.to || 0) - x.from ? s : x), t.stops[0]);
    t.main = main; t.code = main.code; t.kind = main.kind; t.stay = main.to ? main.to - main.from : null;
    t.start = t.legs[0].ds || t.legs[0].dep; t.end = last.de || last.arr; t.id = t.legs[0].id;
  }
  return trips;
}

// 홍콩공항 상태 문구 → {k: 종류, ms, ko}
function parseHk(row, isDep) {
  if (!row || !row.status) return null;
  const s = row.status, m = s.match(/(\d{1,2}:\d{2})(?:\s*\((\d{2})\/(\d{2})\/(\d{4})\))?/);
  const ms = m ? toUTC(m[2] ? `${m[4]}-${m[3]}-${m[2]}` : row.day, pad(m[1].split(':')[0]) + ':' + m[1].split(':')[1], 0, 'Asia/Hong_Kong') : null;
  const t = m ? m[1] : '';
  if (/^dep/i.test(s)) return {k: 'off', ms, ko: `${t} 이륙`};
  if (/^at gate/i.test(s)) return {k: 'in', ms, ko: `${t} 탑승구 도착`};
  if (/^landed/i.test(s)) return {k: 'on', ms, ko: `${t} 착륙`};
  if (/^est/i.test(s)) return {k: 'est', ms, ko: `${t} ${isDep ? '출발' : '도착'} 예상`};
  if (/cancel/i.test(s)) return {k: 'cancel', ko: '결항'};
  const L = [[/final call/i, '마지막 탑승 안내'], [/boarding soon/i, '곧 탑승 시작'], [/boarding/i, '탑승 중'], [/gate closed/i, '탑승 마감'], [/delay/i, '지연'], [/divert/i, '회항 또는 목적지 변경']].find(x => x[0].test(s));
  return {k: 'text', ko: L ? L[1] : s};
}

// 예정 시각에 실제 기록을 덧씌운다. live = {hk, hkAt, trail, at}
function effective(l, live, now) {
  const e = {dep: l.dep, arr: l.arr, depReal: false, arrReal: false, depWhy: '', arrWhy: '', pos: null, cancel: false, hk: null};
  if (!live) return finish(e, l);
  if (live.hk) {
    const isDep = l.from === BASE, h = parseHk(live.hk, isDep); e.hk = h;
    if (h && h.k === 'cancel') e.cancel = true;
    if (h && h.ms) {
      if (isDep) { e.dep = h.ms; e.depReal = h.k === 'off'; e.depWhy = 'hk'; }
      else { e.arr = h.ms; e.arrReal = h.k === 'in' || h.k === 'on'; e.arrWhy = 'hk'; }
    }
  }
  const tr = (live.trail || []).map(f => ({at: f[0] * 1000, lat: f[1], lon: f[2], alt: f[3], gs: f[4], trk: f[5], ground: f[6]}));
  const air = tr.filter(f => !f.ground && f.alt > 1500), last = tr[tr.length - 1];
  if (air.length && !e.depReal && l.dep > air[0].at) e.dep = air[0].at - 15 * MIN, e.depWhy = 'adsb';
  if (air.length && !e.depReal) e.airborne = true;
  if (last) {
    const left = distKm([last.lat, last.lon], [l.b.lat, l.b.lon]);
    e.pos = {...last, left, fresh: now - last.at < 40 * MIN};
    if (last.ground && left < 30) { if (!e.arrReal) { e.arr = last.at; e.arrReal = true; e.arrWhy = 'adsb'; } }
    else if (!e.arrWhy && last.gs > 200) { e.arr = last.at + left * 1.06 / (last.gs * 1.852) * HOUR + 22 * MIN; e.arrWhy = 'adsb'; }
  }
  if (!e.arrWhy && e.depWhy) { const late = e.dep - l.dep - 18 * MIN; if (late > 0) { e.arr = l.arr + late; e.arrWhy = 'shift'; } }
  return finish(e, l);
}
function finish(e, l) {
  e.arrLate = Math.round((e.arr - l.arr) / MIN); e.depLate = Math.round((e.dep - l.dep) / MIN);
  return e;
}

// 턴에서 앞 비행이 늦게 도착하면 돌아오는 비행도 그만큼 밀린다고 본다(정비·탑승 45분).
function effWith(l, liveOf, now) {
  const e = effective(l, liveOf(l), now), i = l.trip ? l.trip.legs.indexOf(l) : 0;
  if (i > 0 && l.trip.stops[i - 1].kind === 'turn' && !e.depWhy && !e.arrWhy && !e.airborne) {
    const min = effWith(l.trip.legs[i - 1], liveOf, now).arr + 45 * MIN;
    if (min > e.dep) { e.arr += min - e.dep; e.dep = min; e.depWhy = e.arrWhy = 'turn'; finish(e, l); }
  }
  return e;
}

// 쉬는 날에 놀러 가거나 한국에 가는 일정. 시각이 비어 있으면 그날 하루 종일 그 도시에 있는 것으로 본다.
function buildPlans(raw, city) {
  return (raw || []).map(p => { const c = city(p.code), d0 = toUTC(p.a, '00:00', 0, c.tz), d1 = toUTC(p.z, '00:00', 1, c.tz); return {...p, c, d0, d1, from: toUTC(p.a, p.at, 0, c.tz) || d0, to: toUTC(p.z, p.zt, 0, c.tz) || d1, kr: c.country === '대한민국', key: `p:${p.code}_${p.a}_${p.z}`}; }).filter(p => p.to > p.from).sort((x, y) => x.from - y.from);
}

// 이 시각에 그녀는 무엇을 하고 있나
function whereNow(now, legs, trips, days, liveOf, plans) {
  const eff = l => effWith(l, liveOf, now), grounded = (t, i) => t.legs.slice(0, i).some(x => eff(x).cancel); // 앞 비행이 결항이면 그 뒤 비행과 머무는 일정도 없다
  for (const l of legs) {
    const e = eff(l), ds = l.ds || l.dep - HOUR, st = l.trip.stops[l.trip.legs.indexOf(l) - 1];
    const out = {leg: l, eff: e, trip: l.trip};
    if (grounded(l.trip, l.trip.legs.indexOf(l))) continue;
    if (e.cancel) { if (now >= (st && st.kind === 'turn' ? eff(l.trip.legs[l.trip.legs.indexOf(l) - 1]).arr : ds) && now < l.trip.end) return {...out, s: 'cancel', code: l.from}; continue; }
    const started = e.depReal || e.airborne || now >= e.dep;
    if (st && st.kind === 'turn') { const p = l.trip.legs[l.trip.legs.indexOf(l) - 1], pe = eff(p); if (now >= pe.arr && !started) return {...out, s: 'turn', code: l.from}; }
    if (now >= ds && !started) return {...out, s: 'duty', code: l.from};
    if (started && now < e.arr && !e.arrReal) return {...out, s: 'air', code: l.to, frac: fraction(l, e, now)};
    const next = l.trip.legs[l.trip.legs.indexOf(l) + 1], de = Math.max(l.de || 0, e.arr + 30 * MIN);
    if (started && now < de && !(next && l.trip.stops[l.trip.legs.indexOf(l)].kind === 'turn')) return {...out, s: 'after', code: l.to};
  }
  for (const t of trips) for (let i = 0; i < t.stops.length; i++) {
    const s = t.stops[i], n = t.legs[i + 1];
    if (s.kind === 'layover' && now >= s.from && now < s.to && !grounded(t, i + 1)) return {s: 'stay', code: s.code, trip: t, stop: s, leg: n, eff: n && eff(n)};
  }
  const next = legs.find(l => (l.ds || l.dep) > now && !grounded(l.trip, l.trip.legs.indexOf(l) + 1)) || null;
  const p = (plans || []).find(x => now >= x.d0 && now < x.d1);
  if (p) return {s: now < p.from ? 'go' : now < p.to ? 'away' : 'back', code: now < p.to ? p.code : BASE, plan: p, next};
  const today = days[dateKey(now, 'Asia/Hong_Kong')], it = today && today[0];
  const known = today !== undefined, sameDay = x => dateKey(x, 'Asia/Hong_Kong') === dateKey(now, 'Asia/Hong_Kong'), fly = known && (!it || it.t === 'fly');
  // 집에 있어도 비행이 있는 날(soon)과 오늘 비행을 마친 날(done)은 비행 없는 날과 다르다
  const day = fly && next && sameDay(next.ds || next.dep) ? 'soon' : fly && legs.some(l => { const e = eff(l); return l.to === BASE && e.arr <= now && sameDay(e.arr) && !grounded(l.trip, l.trip.legs.indexOf(l) + 1); }) ? 'done' : '';
  return {s: it && it.t === 'leave' ? 'leave' : it && it.t === 'off' ? 'off' : it && it.t === 'etc' ? 'etc' : known ? 'home' : 'none', day, code: BASE, item: it, leg: next, trip: next && next.trip, eff: next && eff(next)};
}
function fraction(l, e, now) {
  const all = distKm([l.a.lat, l.a.lon], [l.b.lat, l.b.lon]);
  if (e.pos && e.pos.fresh && !e.pos.ground) return Math.min(.99, Math.max(.01, 1 - e.pos.left / all));
  return Math.min(.99, Math.max(.01, (now - e.dep) / (e.arr - e.dep)));
}

// 캡처에 이착륙 시각이 없을 때: 1월 표에서 확인한 규칙으로 채운다.
function fillTimes(items, city, block) {
  const shift = (h, o, min) => { const [a, b] = h.split(':').map(Number); let t = a * 60 + b + min + (o || 0) * 1440; const d = Math.floor(t / 1440); t -= d * 1440; return [`${pad(Math.floor(t / 60))}:${pad(t % 60)}`, d]; };
  const f = items.filter(x => x.t === 'fly');
  f.forEach(l => {
    l.est = l.est || [];
    if (!l.dep && l.ds) { [l.dep, l.depOff] = shift(l.ds, 0, l.from === BASE ? 85 : 60); if (l.from !== BASE) l.est.push('dep'); }
    if (!l.arr && l.de) { [l.arr, l.arrOff] = shift(l.de, l.deOff, -30); if (l.to !== BASE) l.est.push('arr'); }
  });
  f.forEach(l => {
    const a = city(l.from), b = city(l.to), m = block(l.from, l.to), z = x => tzOffset(b.tz, Date.parse(l.date)) - tzOffset(a.tz, Date.parse(l.date));
    const dz = z() / MIN;
    if (!l.arr && l.dep) { [l.arr, l.arrOff] = shift(l.dep, l.depOff, m + dz); l.est.push('arr'); }
    if (!l.dep && l.arr) { [l.dep, l.depOff] = shift(l.arr, l.arrOff, -m - dz); l.est.push('dep'); }
  });
  return items;
}
if (typeof module !== 'undefined') module.exports = {toUTC, tzOffset, hm, mdw, dateKey, addDays, dayDiff, span, ro, josa, distKm, buildLegs, buildTrips, buildPlans, parseHk, effective, effWith, whereNow, fillTimes, fraction, parts};
