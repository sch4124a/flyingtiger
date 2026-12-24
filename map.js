// 지구본: 항로, 실제 지나온 길, 낮과 밤을 캔버스에 그린다.
let LAND = null;
const landReady = fetch('land.json').then(r => r.json()).then(j => { LAND = j; }).catch(() => {});

function antiSun(ms) {
  const d = ms / 86400000 - 10957.5, g = (357.529 + .98560028 * d) * RAD, q = 280.459 + .98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / RAD, dec = Math.asin(Math.sin(e) * Math.sin(L)) / RAD;
  const gmst = (18.697374558 + 24.06570982441908 * d) * 15;
  return [((ra - gmst + 180) % 360 + 540) % 360 - 180, -dec];
}
// o: {a, b (도시), frac, pos, trail, now, plane} / box: 캔버스 안에서 항로가 놓일 자리
function drawMap(cv, box, o) {
  const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H || !window.d3) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const A = o.a && [o.a.lon, o.a.lat], B = o.b && [o.b.lon, o.b.lat], both = A && B && (A[0] !== B[0] || A[1] !== B[1]);
  const mid = both ? d3.geoInterpolate(A, B)(.5) : (B || A || [114, 22]);
  const ang = both ? Math.max(.1, d3.geoDistance(A, B)) : .5;
  const fit = Math.min(box.w, box.h * 1.25);
  const R = Math.min(3200, Math.max(Math.min(box.w, box.h) * .5, .34 * fit / Math.sin(Math.min(ang, 3) / 2)));
  const pr = d3.geoOrthographic().rotate([-mid[0], -mid[1]]).scale(R).translate([box.x + box.w / 2, box.y + box.h / 2]).clipAngle(90).clipExtent([[-20, -20], [W + 20, H + 20]]).precision(.4);
  const path = d3.geoPath(pr, c), P = g => { c.beginPath(); path(g); };
  P({type: 'Sphere'}); c.fillStyle = '#005453'; c.fill();
  c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 1; P(d3.geoGraticule().step(R > 1200 ? [5, 5] : [15, 15])()); c.stroke();
  if (LAND) { P(LAND); c.fillStyle = '#5e967e'; c.fill(); c.strokeStyle = 'rgba(220,211,188,.55)'; c.lineWidth = .8; c.stroke(); }
  P(d3.geoCircle().center(antiSun(o.now)).radius(90)()); c.fillStyle = 'rgba(0,20,28,.42)'; c.fill();
  P(d3.geoCircle().center(antiSun(o.now)).radius(78)()); c.fillStyle = 'rgba(0,20,28,.25)'; c.fill();
  const line = (pts, col, w, dash) => { c.setLineDash(dash || []); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; P({type: 'LineString', coordinates: pts}); c.stroke(); c.setLineDash([]); };
  let at = null, dir = null;
  if (both) {
    const f = d3.geoInterpolate(A, B);
    if (o.pos) { at = [o.pos.lon, o.pos.lat]; line([A, ...(o.trail || []).map(t => [t[2], t[1]])], '#fff', 3); line([at, B], 'rgba(255,255,255,.7)', 2, [2, 7]); dir = d3.geoInterpolate(at, B)(.02); }
    else if (o.frac != null) { at = f(o.frac); line([A, at], '#fff', 3); line([at, B], 'rgba(255,255,255,.7)', 2, [2, 7]); dir = f(Math.min(1, o.frac + .02)); }
    else line([A, B], '#fff', 2.5);
  }
  const dot = (g, city, other) => {
    const p = pr(g); if (!p) return;
    c.beginPath(); c.arc(p[0], p[1], 6, 0, 7); c.fillStyle = '#fff'; c.fill(); c.beginPath(); c.arc(p[0], p[1], 3, 0, 7); c.fillStyle = '#006564'; c.fill();
    c.font = '700 15px "Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    const q = other && pr(other), below = !q || p[1] >= q[1], w = c.measureText(city.name).width;
    const x = Math.max(8, Math.min(W - w - 8, p[0] - w / 2)), y = p[1] + (below ? 26 : -14);
    c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,26,26,.75)'; c.strokeText(city.name, x, y); c.fillStyle = '#fff'; c.fillText(city.name, x, y);
  };
  if (A) dot(A, o.a, both && B); if (B && (both || !A)) dot(B, o.b, both && A);
  if (at) {
    const p = pr(at), q = pr(dir); if (p && q) {
      const r = Math.atan2(q[1] - p[1], q[0] - p[0]);
      c.save(); c.translate(p[0], p[1]); c.beginPath(); c.arc(0, 0, 21, 0, 7); c.fillStyle = '#c2262e'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke();
      c.rotate(r); c.scale(1.25, 1.25); c.fillStyle = '#fff'; c.beginPath();
      c.moveTo(11, 0); c.quadraticCurveTo(10, -1.8, 6, -1.8); c.lineTo(3, -1.8); c.lineTo(-2, -9.5); c.lineTo(-4.4, -9.5); c.lineTo(-2, -1.8); c.lineTo(-6, -1.6); c.lineTo(-8, -4); c.lineTo(-9.6, -4); c.lineTo(-8.4, 0);
      c.lineTo(-9.6, 4); c.lineTo(-8, 4); c.lineTo(-6, 1.6); c.lineTo(-2, 1.8); c.lineTo(-4.4, 9.5); c.lineTo(-2, 9.5); c.lineTo(3, 1.8); c.lineTo(6, 1.8); c.quadraticCurveTo(10, 1.8, 11, 0); c.fill(); c.restore();
    }
  }
}

// 한 달 동안 다닌 길을 한 장에 그린다. rs: [{a, b, done}]
function drawRoads(cv, rs) {
  const W = cv && cv.clientWidth, H = cv && cv.clientHeight; if (!W || !H || !window.d3 || !rs) return;
  rs = rs.filter(r => r.a.lat != null && r.b.lat != null); if (!rs.length) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pts = rs.flatMap(r => { const f = d3.geoInterpolate([r.a.lon, r.a.lat], [r.b.lon, r.b.lat]); return Array.from({length: 9}, (_, i) => f(i / 8)); });
  const near = pts.map(p => ((p[0] - 114 + 540) % 360) - 180), mid = 114 + (Math.min(...near) + Math.max(...near)) / 2, all = {type: 'MultiPoint', coordinates: pts};
  const px = Math.min(56, W * .12), pr = d3.geoNaturalEarth1().rotate([-mid, 0]).fitExtent([[px, 34], [W - px, H - 40]], all);
  if (pr.scale() > 900) { pr.scale(900).translate([0, 0]); const b = d3.geoPath(pr).bounds(all); pr.translate([W / 2 - (b[0][0] + b[1][0]) / 2, H / 2 - (b[0][1] + b[1][1]) / 2]); }
  pr.clipExtent([[-20, -20], [W + 20, H + 20]]);
  const path = d3.geoPath(pr, c); c.fillStyle = '#005453'; c.fillRect(0, 0, W, H);
  c.beginPath(); path(d3.geoGraticule().step([15, 15])()); c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 1; c.stroke();
  if (LAND) { c.beginPath(); path(LAND); c.fillStyle = '#3f7f70'; c.fill(); c.strokeStyle = 'rgba(220,211,188,.4)'; c.lineWidth = .7; c.stroke(); }
  c.lineCap = 'round';
  for (const done of [false, true]) for (const r of rs) if (r.done === done) { c.beginPath(); path({type: 'LineString', coordinates: [[r.a.lon, r.a.lat], [r.b.lon, r.b.lat]]}); c.setLineDash(done ? [] : [1, 6]); c.strokeStyle = done ? '#fff' : 'rgba(255,255,255,.8)'; c.lineWidth = done ? 2.4 : 2.6; c.stroke(); }
  c.setLineDash([]);
  const towns = new Map(); rs.forEach(r => [r.a, r.b].forEach(t => towns.set(t.code, t))); const used = [], list = [...towns.values()].sort((a, b) => (b.code === 'HKG') - (a.code === 'HKG'));
  const dots = list.map(t => ({t, p: pr([t.lon, t.lat])})); dots.forEach(({p}) => used.push([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6]));
  c.font = '700 14px "Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif'; c.lineJoin = 'round';
  for (const {t, p} of dots) {
    const base = t.code === 'HKG'; c.beginPath(); c.arc(p[0], p[1], base ? 6 : 5, 0, 7); c.fillStyle = base ? '#c2262e' : '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke();
    const w = c.measureText(t.name).width, spots = [[p[0] - w / 2, p[1] + 22], [p[0] - w / 2, p[1] - 12], [p[0] + 11, p[1] + 5], [p[0] - w - 11, p[1] + 5]].map(([x, y]) => [Math.max(6, Math.min(W - w - 6, x)), y]);
    const hit = ([x, y]) => y < 14 || y > H - 6 || used.some(u => x - 2 < u[2] && x + w + 2 > u[0] && y - 13 < u[3] && y + 4 > u[1]), at = spots.find(s => !hit(s)); if (!at) continue;
    used.push([at[0], at[1] - 13, at[0] + w, at[1] + 4]); c.lineWidth = 4; c.strokeStyle = 'rgba(0,40,40,.8)'; c.strokeText(t.name, ...at); c.fillStyle = '#fff'; c.fillText(t.name, ...at);
  }
}
