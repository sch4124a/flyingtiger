// 근무표 캡처를 읽는다. 사진은 이 기기 안에서만 처리하고 어디로도 보내지 않는다.
// 회사 앱 달력 화면과 PDF 표 두 가지를 안다. 글자 읽기는 Tesseract(Apache-2.0)를 쓴다.
const READ = (() => {
  let known = new Set(); // 아는 공항
  const MON = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '), WKD = 'SUN MON TUE WED THU FRI SAT'.split(' ');
  const P2 = n => String(n).padStart(2, '0'), key = t => new Date(t).toISOString().slice(0, 10), DAYMS = 864e5;
  let made = null, eng = null, wl = null;
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no({code: 'load'}); document.head.append(s); });
  const base = () => new URL('ocr', new URL('.', location.href)).href;
  function start() {
    if (!made) made = (async () => {
      if (!window.Tesseract) await load(base() + '/tesseract.min.js');
      return eng = await Tesseract.createWorker('eng', 1, {workerPath: base() + '/worker.min.js', corePath: base(), langPath: base(), workerBlobURL: false, errorHandler: () => {}});
    })().catch(e => { made = null; throw {code: 'load', e}; });
    return made;
  }
  async function stop() { const w = eng; made = eng = wl = null; if (w) await w.terminate().catch(() => {}); }
  async function ocr(cv, psm, list, blocks) {
    const k = psm + '|' + list; if (k !== wl) { await eng.setParameters({tessedit_pageseg_mode: psm, tessedit_char_whitelist: list}); wl = k; }
    return (await eng.recognize(cv, {}, blocks ? {text: true, blocks: true} : {text: true})).data;
  }

  // ── 그림 준비: 흑백으로 바꾸고, 어두운 화면이면 뒤집는다 ──
  async function picture(file) {
    const bmp = await createImageBitmap(file).catch(() => { throw {code: 'image'}; }), big = Math.max(1, 1100 / bmp.width), k = Math.min(big, 2.5, Math.sqrt(12e6 / (bmp.width * bmp.height)));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    const g = cv.getContext('2d', {willReadFrequently: true}); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
    const d = g.getImageData(0, 0, cv.width, cv.height), a = d.data, n = cv.width * cv.height, G = new Uint8ClampedArray(n), h = new Uint32Array(256);
    for (let i = 0, j = 0; i < n; i++, j += 4) { const v = (a[j] * 77 + a[j + 1] * 150 + a[j + 2] * 29) >> 8; G[i] = v; h[v]++; }
    let m = 0, s = 0; while (s < n / 2) s += h[m++];
    // 사진 앱에서 다시 캡처하면 위아래가 검다. 밝은 띠가 있으면 그 부분만 쓴다
    const W = cv.width, H = cv.height, lit = y => { let q = 0; for (let x = 0; x < W; x += 4) if (G[y * W + x] > 170) q++; return q > W / 4 * .55; }; let run = 0, end = 0, len = 0;
    for (let y = 0, off = 0; y < H; y++) { if (lit(y)) { run += off + 1; off = 0; if (run > len) { len = run; end = y + 1; } } else if (++off > 40) { run = 0; off = 0; } else if (!run) off = 0; }
    const band = len > H * .2 && len < H * .97; if (m < 110 && !band) for (let i = 0; i < n; i++) G[i] = 255 - G[i];
    for (let i = 0, j = 0; i < n; i++, j += 4) { a[j] = a[j + 1] = a[j + 2] = G[i]; a[j + 3] = 255; } g.putImageData(d, 0, 0);
    if (band) { const y0 = end - len, c2 = document.createElement('canvas'); c2.width = W; c2.height = len; c2.getContext('2d').drawImage(cv, 0, -y0); cv.width = 0; return {cv: c2, G: G.slice(y0 * W, end * W), W, H: len, ink: 150, small: k > 1.25}; }
    return {cv, G, W, H, ink: 150, small: k > 1.25};
  }
  const dark = (im, x, y) => im.G[y * im.W + x] < im.ink;
  const clip = (im, b) => [Math.max(0, Math.round(b[0])), Math.max(0, Math.round(b[1])), Math.min(im.W, Math.round(b[2])), Math.min(im.H, Math.round(b[3]))];
  // 상자 안에서 글자가 있는 가로줄 묶음. 표의 선은 뺀다
  function lines(im, box, gap = 0) {
    const [x0, y0, x1, y1] = clip(im, box), out = []; let st = -1, last = -1;
    for (let y = y0; y <= y1; y++) {
      let n = 0; if (y < y1) for (let x = x0; x < x1; x++) if (dark(im, x, y)) n++;
      const on = n > 0 && n < (x1 - x0) * .85;
      if (on) { if (st < 0) st = y; last = y; } else if (st >= 0 && (y - last > gap || y === y1)) { out.push([st, last + 1]); st = -1; }
    }
    return out;
  }
  // 한 줄 안의 글자 덩어리
  function glyphs(im, box) {
    const [x0, y0, x1, y1] = clip(im, box), out = []; let st = -1, t = 1e9, b = 0;
    for (let x = x0; x <= x1; x++) {
      let on = false; if (x < x1) for (let y = y0; y < y1; y++) if (dark(im, x, y)) { on = true; if (y < t) t = y; if (y + 1 > b) b = y + 1; }
      if (on) { if (st < 0) st = x; } else if (st >= 0) { out.push({x: st, r: x, t, b, h: b - t, w: x - st}); st = -1; t = 1e9; b = 0; }
    }
    return out;
  }
  // 글자가 있는 만큼만 잘라 크게 키워서 읽는다
  async function cell(im, box, list, psm = '7', size = 38) {
    const g = glyphs(im, box); if (!g.length) return '';
    const x0 = g[0].x, x1 = g[g.length - 1].r, y0 = Math.min(...g.map(q => q.t)), y1 = Math.max(...g.map(q => q.b)), h = y1 - y0; if (h < 4) return '';
    const k = Math.min(5, size / h), pad = 16, c = document.createElement('canvas'); c.width = Math.round((x1 - x0) * k) + pad * 2; c.height = Math.round(h * k) + pad * 2;
    const q = c.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, c.width, c.height); q.imageSmoothingQuality = 'high'; q.filter = 'none';
    const m = 1.5; q.drawImage(im.cv, x0 - m, y0 - m, x1 - x0 + 2 * m, h + 2 * m, pad - m * k, pad - m * k, (x1 - x0 + 2 * m) * k, (h + 2 * m) * k);
    const d = q.getImageData(0, 0, c.width, c.height), a = d.data; for (let i = 0; i < a.length; i += 4) { const v = Math.max(0, Math.min(255, (a[i] - 70) * 2.1)); a[i] = a[i + 1] = a[i + 2] = v; } q.putImageData(d, 0, 0);
    return (await ocr(c, psm, list)).text.trim().replace(/\s+/g, ' ');
  }
  const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', N = '0123456789';
  const time = s => { const m = String(s).replace(/[^\d]/g, '').match(/^(\d\d)(\d\d)$/); return m && +m[1] < 24 && +m[2] < 60 ? `${m[1]}:${m[2]}` : ''; };
  // 기종은 숫자 두 개와 글자 하나. 8과 B처럼 닮은 글자를 자리로 바로잡는다
  const plane = s => { const c = s.replace(/[^A-Z0-9]/g, '').replace(/^1(\d\d[A-Z])$/, '$1').replace(/^(\d\d)T([A-Z])$/, '$1$2'); if (c.length !== 3) return c; const D = {O: 0, Q: 0, I: 1, L: 1, Z: 2, S: 5, G: 6, T: 7, B: 8}, L = {0: 'Q', O: 'Q', 1: 'I', 2: 'Z', 5: 'S', 6: 'G', 8: 'B'}; return [...c].map((x, i) => i < 2 ? (x in D ? D[x] : x) : (x in L ? L[x] : x)).join(''); };
  // 화면 전체를 읽은 것과 칸만 읽은 것이 다르면 표시한다
  const again = async (im, box, list, got) => (await cell(im, box, list, '7', 56)).replace(/[^A-Z0-9]/g, '') === got || (await cell(im, box, list, '8', 30)).replace(/[^A-Z0-9]/g, '') === got;
  // 지난 비행은 실제 시각(07:46처럼)이 적힌다. 5분 단위가 아니면 두 번 더 읽어서 모두 같을 때만 믿는다
  const twice = async (im, box, list, ok) => ok((await cell(im, box, list, '7', 56)).replace(/[^A-Z0-9]/g, '')) && ok((await cell(im, box, list, '8', 30)).replace(/[^A-Z0-9]/g, ''));
  const twin = (words, x0, x1, y0, y1, re, got) => { const m = (y0 + y1) / 2, t = words.filter(w => w.t < m && w.b > m && Math.min(w.r, x1) - Math.max(w.x, x0) > (x1 - x0) * .5).map(w => w.text.replace(/[^A-Za-z0-9+]/g, '')).join('').match(re); return !t || t[1] === got; };
  const good = t => /^\d\d[A-Z]$/.test(t) ? t : ''; // 기종은 못 읽었으면 비워 둔다
  const monthOf = s => MON.indexOf(String(s).slice(0, 3).toUpperCase());

  // 날짜는 하루도 빠지지 않고 이어진다. 요일, 일, 달을 가장 많이 맞히는 첫날을 찾는다
  function solve(rows, near) {
    const from = near - 500 * DAYMS; let best = null, next = 0;
    for (let i = 0; i < 1000; i++) {
      const t0 = from + i * DAYMS; let s = 0;
      rows.forEach((r, j) => { const d = new Date(t0 + j * DAYMS); if (r.d && r.d === d.getUTCDate()) s += 2; if (r.w && WKD[d.getUTCDay()].startsWith(r.w)) s += r.w.length === 3 ? 2 : 1; if (r.m >= 0) s += r.m === d.getUTCMonth() ? 2 : -2; if (r.y) s += r.y === d.getUTCFullYear() ? 2 : -3; });
      s -= Math.abs(t0 - near) / DAYMS / 1e4; if (!best || s > best.s) { next = best ? best.s : 0; best = {s, t0}; } else if (s > next) next = s;
    }
    const max = rows.reduce((n, r) => n + (r.d ? 2 : 0) + (r.w ? (r.w.length === 3 ? 2 : 1) : 0) + (r.m >= 0 ? 2 : 0) + (r.y ? 2 : 0), 0);
    return best && {t0: best.t0, fit: best.s / Math.max(1, max), lead: best.s - next};
  }

  // ── 회사 앱 달력 화면 ──
  async function app(im, words, near) {
    const W = im.W, find = (re, y) => words.find(w => re.test(w.text) && (y == null || Math.abs(w.y - y) < W * .03)), sec = find(/^sector$/i);
    const hy = sec ? sec.y : null, ac = sec && find(/^A\/?C$/i, hy), duties = sec ? words.filter(w => /^duty$/i.test(w.text) && Math.abs(w.y - hy) < W * .03).sort((a, b) => a.x - b.x) : [], sd = sec && words.find(w => /^SD/i.test(w.text) && Math.abs(w.y - hy) < W * .03);
    const X = {duty: duties[0] && duties[0].x < W * .3 ? duties[0].x : W * .132, sec: sec ? sec.x : W * .279, ac: ac ? ac.x : W * .526, st: duties[1] ? duties[1].x : W * .616, sd: sd ? sd.x : W * .897}, u = W / 924;
    const tabs = words.filter(w => /^(home|calendar|ses|notifications?|profile)$/i.test(w.text) && w.y > im.H * .7).sort((a, b) => a.y - b.y);
    let top = hy ? sec.b + 6 * u : 0, bottom = im.H; if (tabs.length >= 2 || tabs.length && tabs[0].y > im.H * .88) { const y = tabs[0].t - 88 * u; bottom = y; }
    // 달 제목
    const heads = [], title = async (x0, y0, y1) => { for (const [a, b] of lines(im, [x0, y0, W * .56, y1], 1)) { if (b - a < 34 * u || b - a > 90 * u) continue; const m = (await cell(im, [x0, a - 1, W * .56, b + 1], AZ + AZ.toLowerCase() + N)).replace(/ /g, '').match(/^([A-Za-z]{3})(20\d\d)/); if (m && monthOf(m[1]) >= 0) heads.push({y: (a + b) / 2, m: monthOf(m[1]), yr: +m[2]}); } };
    if (hy) await title(W * .03, 0, sec.t - 10 * u); await title(X.duty - 24 * u, top, bottom);
    heads.sort((a, b) => a.y - b.y);
    // 날짜 칸: 작은 요일과 굵은 숫자
    const left = [W * .012, X.duty - 22 * u], dl = lines(im, [left[0], top, left[1], bottom], 1).filter(l => l[1] - l[0] > 10 * u), days = [];
    for (let i = 0; i < dl.length; i++) {
      const [a, b] = dl[i], cut = a <= top + 1 || b >= bottom - 1, t = (await cell(im, [left[0], a - 1, left[1], b + 1], AZ + N)).replace(/ /g, ''), h = b - a;
      const digits = h > 21 * u || (/^\d+$/.test(t));
      if (/^[A-Z]{3}$/.test(t) && WKD.includes(t) && h < 26 * u) days.push({w: t, d: 0, y: a + 53 * u, cut});
      else if (/TOTA/.test(t) || MON.includes(t)) { if (/TOTA/.test(t)) days.push({total: 1, y: (a + b) / 2}); }
      else if (digits && h > 18 * u) { const c = (a + b) / 2, d = +(await cell(im, [left[0], a - 1, left[1], b + 1], N)).replace(/\D/g, ''), p = days[days.length - 1]; if (cut && !(p && !p.total && Math.abs(p.y - c) < 25 * u)) { continue; } if (p && !p.total && !p.d && Math.abs(p.y - c) < 25 * u) { p.d = cut ? 0 : d; p.y = c; } else days.push({w: '', d: cut ? 0 : d, y: c, cut}); }
      else if (h < 26 * u && !cut) { const w = WKD.find(k => [...k].filter((q, j) => t[j] === q).length >= 2); if (w) days.push({w, d: 0, y: a + 53 * u}); }
    }
    const real = days.filter(d => !d.total);
    // 근무 칸
    const rows = lines(im, [X.duty - 6 * u, top, X.sec - 14 * u, bottom], 1).filter(l => l[1] - l[0] > 14 * u && l[1] - l[0] < 40 * u && l[0] > top + 1 && l[1] < bottom - 1).map(([a, b]) => ({a, b, y: (a + b) / 2})).filter(r => !days.some(d => d.total && Math.abs(d.y - r.y) < 30 * u) && !words.some(w => /^total$/i.test(w.text) && Math.abs(w.y - r.y) < 12 * u && w.x > X.duty - 20 * u));
    // 근무 칸 글자가 흐려서 줄을 놓쳤으면 구간 칸에서 줄을 찾는다
    for (const [a, b] of lines(im, [X.sec - 6 * u, top, X.ac - 14 * u, bottom], 1)) if (b - a > 14 * u && b - a < 40 * u && a > top + 1 && b < bottom - 1 && !rows.some(q => q.a < b && q.b > a)) rows.push({a, b, y: (a + b) / 2}); rows.sort((p, q) => p.y - q.y);
    if (!real.length && !rows.length) return null;
    real.forEach(d => { const h = heads.filter(q => q.y < d.y).pop(); if (h) { d.m = h.m; d.yr = h.yr; } });
    const at = solve(real.map(d => ({d: d.d, w: d.w, m: d.m ?? -1, y: d.yr})), near); if (!at || at.fit < .6 || real.filter(d => d.w).length < (sec ? 1 : 3)) return null;
    const out = real.map((d, i) => ({date: key(at.t0 + i * DAYMS), items: [], y: d.y})), before = {date: key(at.t0 - DAYMS), items: [], y: -1, part: 1};
    for (const r of rows) {
      const box = (x0, x1) => [x0, r.a - 3 * u, x1, r.b + 5 * u], raw = (await cell(im, box(X.duty - 6 * u, X.sec - 10 * u), AZ + N)).replace(/ /g, ''), day = out.filter(d => d.y < r.y + 58 * u).pop() || before; if (/^TOTA/.test(raw)) continue;
      const w = X.ac - X.sec, bad = [];
      // 편명이 안 읽혀도 공항 두 곳이 또렷하면 비행이다
      const cx = /^[CGO]X[0-9A-Z]{2,4}$/.test(raw), two = cx || !glyphs(im, box(X.sec - 6 * u, X.sec + w * .41)).length ? [] : [await cell(im, box(X.sec - 6 * u, X.sec + w * .41), AZ), await cell(im, box(X.sec + w * .56, X.ac - 6 * u), AZ)].map(v => v.replace(/ /g, ''));
      const fly = cx || two.length && two[0] !== two[1] && two.every(v => known.has(v)); if (!fly && (!raw || two.length)) { day.miss = 1; continue; }
      if (fly) {
        const g = glyphs(im, box(X.duty - 6 * u, X.sec - 10 * u)), no = !cx ? '' : g.length >= 4 ? (await cell(im, [g[2].x - 1, r.a - 3 * u, X.sec - 10 * u, r.b + 5 * u], N)).replace(/\D/g, '') : raw.slice(2).replace(/\D/g, '');
        const G = glyphs(im, box(X.sec - 8 * u, X.st - 10 * u)), cap = r.b - r.a, tk = []; for (const q of G) { const z = tk[tk.length - 1]; if (z && q.x - z.r < cap * .42) z.r = q.r; else tk.push({x: q.x, r: q.r}); }
        const three = tk.length === 3, part = (i, x0, x1) => three ? box(tk[i].x - 1, tk[i].r + 1) : box(x0, x1);
        const from = (await cell(im, part(0, X.sec - 6 * u, X.sec + w * .41), AZ)).replace(/ /g, ''), to = (await cell(im, part(1, X.sec + w * .56, X.ac - 6 * u), AZ)).replace(/ /g, ''), type = plane((await cell(im, part(2, X.ac - 6 * u, X.st - 10 * u), AZ + N)).replace(/ /g, ''));
        const t = await clock(im, box(X.st - 6 * u, W - 26 * u), words, X, bad);
        if (!/^\d{3,4}$/.test(no)) bad.push('편명'); else if (no !== raw.slice(2) && !twin(words, X.duty, X.sec - 20 * u, r.a, r.b, /X(\d{3,4})$/, no) && !await again(im, [g[2].x - 1, r.a - 3 * u, X.sec - 10 * u, r.b + 5 * u], N, no)) bad.push('편명');
        if (!twin(words, X.sec, X.sec + w * .32, r.a, r.b, /^([A-Z]{3})$/, from) && !await again(im, part(0, X.sec - 6 * u, X.sec + w * .41), AZ, from) || !twin(words, X.sec + w * .61, X.sec + w * .93, r.a, r.b, /^([A-Z]{3})$/, to) && !await again(im, part(1, X.sec + w * .56, X.ac - 6 * u), AZ, to)) bad.push('공항');
        day.items.push({type: 'flight', no: /^\d{3,4}$/.test(no) ? 'CX' + no : '', from, to, ac: good(type), sd: t.sd, dutyStart: t.a, dutyEnd: t.b, dutyEndPlus: t.plus, dep: '', depPlus: 0, arr: '', arrPlus: 0, bad});
      } else if (day.items.length) day.miss = 1; else day.items.push({type: 'code', code: raw.slice(0, 6), bad: /^[A-Z][A-Z0-9]{0,5}$/.test(raw) ? bad : ['근무 약자']});
    }
    if (out.length && !out[0].items.length && out[0].y - 40 * u < top) out.shift(); if (out.length) { const z = out[out.length - 1]; z.last = 1; if (!z.items.length && z.y + 22 * u > bottom) out.pop(); }
    return {kind: 'app', sure: at.fit > .8 && at.lead > 2, days: before.items.length ? [before, ...out] : out};
  }
  // 출근과 퇴근 시각. 큰 숫자 묶음이 시각이고, 뒤에 붙은 작은 글자가 L과 +1이다
  async function clock(im, box, words, X, bad) {
    const g = glyphs(im, box).filter(q => q.h > 3), o = {a: '', b: '', plus: 0, sd: ''}; if (!g.length) return o;
    const cap = Math.max(...g.map(q => q.h)), t0 = Math.min(...g.map(q => q.t)), small = q => (q.t - t0) / cap > .4, run = []; let cur = null;
    for (const q of g) { const s = small(q); if (!cur || cur.s !== s || q.x - cur.r > cap * .6) run.push(cur = {s, x: q.x, r: q.r, n: 1}); else { cur.r = q.r; cur.n++; } }
    for (let i = 0; i < run.length; i++) {
      const q = run[i], mid = (q.x + q.r) / 2; if (q.s) continue;
      if (q.r - q.x > cap * 1.9 && mid < X.sd) {
        const raw = await cell(im, [q.x - 1, box[1], q.r + 1, box[3]], N + ':'), t = time(raw), end = mid > (X.st + X.sd) / 2, n = run[i + 1]; const hit = v => v === t.replace(':', ''); if (!t || (+t[4] % 5 ? !end || !await twice(im, [q.x - 1, box[1], q.r + 1, box[3]], N + ':', hit) : !twin(words, q.x, q.r, box[1], box[3], /^(\d{4})/, t.replace(':', '')) && !await again(im, [q.x - 1, box[1], q.r + 1, box[3]], N + ':', t.replace(':', '')))) bad.push(end ? '퇴근 시각' : '출근 시각');
        if (end) { o.b = t; if (n && n.s && n.x - q.r < cap && n.r - n.x > cap * .7) { const p = (await cell(im, [n.x - 1, box[1], n.r + 1, box[3]], '+12L')).match(/\+?([12])/); o.plus = p ? +p[1] : 1; } } else o.a = t;
      } else if (q.x > X.sd - cap * .5) { o.sd = (await cell(im, [q.x - 1, box[1], q.r + 1, box[3]], AZ + N)).replace(/ /g, '').slice(0, 5); if (!await again(im, [q.x - 1, box[1], q.r + 1, box[3]], AZ + N, o.sd)) bad.push('SD 약자'); }
    }
    return o;
  }

  // ── PDF 표 ──
  async function table(im, words, near) {
    const hd = (re, y) => words.filter(w => re.test(w.text) && (y == null || Math.abs(w.y - y) < im.W * .035)).sort((a, b) => a.x - b.x), dates = words.filter(w => /^[O0-9]{1,2}[-–.]?[A-Za-z]{3}[-–.]?\d\d$/.test(w.text));
    const date = hd(/^date$/i)[0], y = date ? date.y : null, sector = date && hd(/^sec/i, y)[0], duty = date ? hd(/^[dp]u[tl]y$/i, y) : [], dep = date && hd(/^dep$/i, y)[0], arr = date && hd(/^arr$/i, y)[0], sd = date && hd(/^sd$/i, y)[0], ac = date && hd(/^ac$/i, y)[0];
    let X;
    if (date && sector && dep && arr && ac && duty.length >= 1) {
      const k = (arr.x - date.x) / 718; X = {date: date.x, w: date.x + 80 * k, duty: date.x + 119 * k, sd: sd ? sd.x : date.x + 239 * k, sec: sector.x, ac: ac.x, ds: ac.x + 80 * k, dep: dep.x, arr: arr.x, de: arr.x + 80 * k, dp: arr.x + 160 * k, k, top: Math.max(date.b, arr.b) + 22 * k};
    } else if (dates.length > 1) {
      // 제목 줄이 잘렸으면 날짜 글자 너비로 칸 자리를 짐작한다
      const w = dates.map(q => q.r - q.x).sort((a, b) => a - b)[dates.length >> 1], k = w / 70, x = Math.min(...dates.map(q => q.x)); X = {date: x, w: x + 80 * k, duty: x + 119 * k, sd: x + 239 * k, sec: x + 362 * k, ac: x + 478 * k, ds: x + 558 * k, dep: x + 638 * k, arr: x + 718 * k, de: x + 798 * k, dp: x + 878 * k, k, top: 0};
    } else return null;
    im.ink = 185; const k = X.k, rows = lines(im, [X.date - 3 * k, X.top, X.sd - 8 * k, im.H], 0).filter(l => l[1] - l[0] > 6 * k && l[1] - l[0] < 24 * k), days = [], list = [];
    for (const [a, b] of rows) {
      const box = (x0, x1) => [x0 - 4 * k, a - 2 * k, x1 - 6 * k, b + 2 * k], d = await cell(im, box(X.date, X.w), AZ + AZ.toLowerCase() + N + '-'); if (/total|block/i.test(d)) break; if (d && !/\d/.test(d)) continue;
      const m = d.replace(/\s/g, '').match(/^([0-9O]{1,2})-?([A-Za-z0-9]{3})-?(\d\d)$/), wd = (await cell(im, box(X.w, X.duty), 'MTWFS', '10')).slice(0, 1);
      if (d) days.push({d: m ? +m[1].replace(/O/g, 0) : 0, m: m ? monthOf(m[2]) : -1, y: m ? 2000 + +m[3] : 0, w: wd});
      list.push({a, b, box, i: days.length - 1});
    }
    if (!days.length) return null;
    const at = solve(days, near); if (at.fit < .6 || days.filter(d => d.d && d.m >= 0).length < 2) return null; const out = days.map((d, i) => ({date: key(at.t0 + i * DAYMS), items: []})), before = {date: key(at.t0 - DAYMS), items: [], part: 1};
    const cols = ['duty', 'sd', 'sec', 'ac', 'ds', 'dep', 'arr', 'de', 'dp', 'bh'].map(c => [c, X[c] ?? X.dp + 80 * k]), up = v => v.replace(/ /g, '');
    for (const r of list) {
      const g = glyphs(im, [X.duty - 14 * k, r.a - 2 * k, X.dp + 180 * k, r.b + 2 * k]), cap = Math.max(...g.map(q => q.h), 1), C = {}; let cur = null;
      for (const q of g) { if (!cur || q.x - cur.r > cap * 1.15) { cur = {x: q.x, r: q.r}; const c = cols.reduce((m, v) => Math.abs(v[1] - q.x) < Math.abs(m[1] - q.x) ? v : m)[0]; if (C[c]) C[c].r = q.r, cur = C[c]; else C[c] = cur; } else cur.r = q.r; }
      const get = async (c, l) => C[c] ? up(await cell(im, [C[c].x - 1, r.a - 2 * k, C[c].r + 1, r.b + 2 * k], l)) : '', redo = async (c, l, ok) => ok((await cell(im, [C[c].x - 1, r.a - 2 * k, C[c].r + 1, r.b + 2 * k], l, '7', 56)).replace(/[^A-Z0-9]/g, '')), same = (c, re, got) => twin(words, C[c].x, C[c].r, r.a, r.b, re, got);
      const code = await get('duty', AZ + N); if (/^[DP]U[TL]Y$/.test(code)) continue;
      const day = r.i < 0 ? before : out[r.i], bad = []; const sect = await get('sec', AZ), two = sect.length === 6 && known.has(sect.slice(0, 3)) && known.has(sect.slice(3)); if (!code && !two) { if (C.duty || C.sec) day.miss = 1; continue; }
      if (C.sec) {
        const T = async (c, name) => { if (!C[c]) return ['', 0]; const B = [C[c].x - 1, r.a - 2 * k, C[c].r + 1, r.b + 2 * k]; let v = await get(c, N + 'L+'); for (const [mode, size] of [['7', 56], ['8', 30], ['7', 46]]) if (!/^\d{4}/.test(v) || !time(v.slice(0, 4))) v = up(await cell(im, B, N + 'L+', mode, size)); if (!v) { bad.push(name); return ['', 0]; } const m = v.match(/^(\d{4})(.*)$/), hit = q => q.slice(0, 4) === m[1], t = m ? time(m[1]) : '', p = m && m[2].match(/\+\D?([12])$/); if (!t || (+t[4] % 5 ? c === 'ds' || !await twice(im, B, N, hit) : !same(c, /^(\d{4})/, m[1]) && !await redo(c, N, hit))) bad.push(name); return [t, p ? +p[1] : 0]; };
        const no = (await get('duty', N)).replace(/^0+/, ''), a = await T('ds', '출근 시각'), b = await T('dep', '이륙 시각'), c = await T('arr', '도착 시각'), e = await T('de', '퇴근 시각'), type = plane(await get('ac', AZ + N));
        if (sect.length !== 6 || !same('sec', /^([A-Z]{6})$/, sect) && !await redo('sec', AZ, v => v === sect)) bad.push('공항'); if (!/^\d{2,4}$/.test(no) || !same('duty', /^0*(\d+)$/, no) && !await redo('duty', N, v => v.replace(/^0+/, '') === no)) bad.push('편명');
        day.items.push({type: 'flight', no: /^\d{2,4}$/.test(no) ? 'CX' + no : '', from: sect.slice(0, 3), to: sect.slice(3, 6), ac: good(type), sd: (await get('sd', AZ + N)).slice(0, 5), dutyStart: a[0], dep: b[0], depPlus: b[1], arr: c[0], arrPlus: c[1], dutyEnd: e[0], dutyEndPlus: e[1], bad});
      } else day.items.push({type: 'code', code: code.slice(0, 6), bad: /^[A-Z][A-Z0-9]{0,5}$/.test(code) ? bad : ['근무 약자']});
    }
    if (out.length) out[out.length - 1].last = 1;
    return {kind: 'table', sure: at.fit > .8 && at.lead > 2, days: before.items.length ? [before, ...out] : out};
  }

  async function one(file, near) {
    const im = await picture(file), d = await ocr(im.cv, '6', '', true), words = [];
    for (const b of d.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) words.push({text: w.text, x: w.bbox.x0, r: w.bbox.x1, t: w.bbox.y0, b: w.bbox.y1, y: (w.bbox.y0 + w.bbox.y1) / 2});
    const isTable = words.filter(w => /^[O0-9]{1,2}[-–.]?[A-Za-z]{3}[-–.]?\d\d$/.test(w.text)).length >= 2, r = isTable ? await table(im, words, near) : await app(im, words, near);
    if (r) r.small = im.small; im.cv.width = 0; return r;
  }

  // 여러 장을 한 달력으로 합친다. 같은 날이 겹치면 더 많이 읽힌 쪽을 쓰고, 화면 끝에 잘린 두 번째 비행은 이어 붙인다
  function join(pages) {
    const all = {};
    for (const p of pages) for (const d of p.days) (all[d.date] = all[d.date] || []).push({...d, kind: p.kind, sure: p.sure});
    const score = d => d.items.reduce((n, i) => n + (i.type === 'flight' ? 3 + ['dutyStart', 'dep', 'arr', 'dutyEnd'].filter(k => i[k]).length : 1) - (i.bad.length ? 2 : 0), 0) + (d.part ? -1 : 0);
    const keep = Object.keys(all).sort(), z = keep.length && keep[keep.length - 1].slice(0, 7), tail = keep.filter(k => k.startsWith(z)); // 아직 안 나온 다음 달의 빈 칸은 넣지 않는다
    if (tail.length < keep.length && tail.every(k => all[k].every(d => !d.items.length && !d.miss))) keep.length -= tail.length;
    return keep.map(date => {
      const l = all[date].sort((a, b) => score(b) - score(a)), top = l[0], items = [...top.items];
      l.slice(1).forEach(d => d.items.forEach(i => { if (i.type === 'flight' && items.every(q => q.type === 'flight') && !items.some(q => q.no === i.no)) d.part || (d.kind === top.kind && d.items.length > top.items.length) ? items.push(i) : 0; }));
      return {date, items, miss: top.miss, sure: top.sure, open: l.every(d => d.part || d.last), part: l.every(d => d.part)};
    });
  }
  // 앞뒤가 맞는지 본다: 아는 공항인지, 도착한 곳에서 다시 떠나는지, 뒤 비행이 잘렸는지
  const near1 = (a, b) => { if (a === b || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const [p, q] = a.length > b.length ? [a, b] : [b, a]; return a.length === b.length ? a.slice(i + 1) === b.slice(i + 1) : p.slice(i + 1) === q.slice(i); };
  function check(days, ports, sds, hop) {
    const known = c => ports.includes(c);
    for (const d of days) for (const i of d.items) if (i.type === 'flight') {
      for (const k of ['from', 'to']) if (!known(i[k])) { const c = ports.filter(q => near1(i[k], q)); if (c.length === 1) { i[k] = c[0]; i.bad.push('공항'); } }
      if (i.sd && !sds.includes(i.sd) && !i.bad.includes('SD 약자')) i.bad.push('SD 약자');
    }
    let at = '', last = ''; const M = t => +t.slice(0, 2) * 60 + +t.slice(3), fit = (gap, want) => [0, 1, 2].map(p => [Math.abs(gap + p * 1440 - want), p]).sort((a, b) => a[0] - b[0])[0];
    for (const d of days) {
      const why = new Set(); if (last && Date.parse(d.date) - Date.parse(last) > DAYMS) at = ''; last = d.date; if (!d.sure) why.add('날짜'); if (d.part) why.add('앞쪽이 잘렸어요'); if (d.miss) why.add('근무');
      // +1 표시는 작아서 놓치기 쉽다. 비행시간과 시차로 맞는 날짜를 정한다
      const fl = d.items.filter(i => i.type === 'flight'), H = fl.map(i => known(i.from) && known(i.to) ? hop(i.from, i.to, d.date) : null);
      if (fl.length && H.every(Boolean)) {
        const z = fl.length - 1, a = fl[0], b = fl[z]; 
        if (a.dutyStart && b.dutyEnd) { const want = H.reduce((n, h) => n + h.min + h.dz, 0) + 115 + 65 * z, f = fit(M(b.dutyEnd) - M(a.dutyStart), want); b.dutyEndPlus = f[1]; if (f[0] > 210) b.bad.push('출퇴근 시각'); }
        fl.forEach((i, n) => {
          if (n === 0 && i.dutyStart && i.dep) { const f = fit(M(i.dep) - M(i.dutyStart), 80); i.depPlus = f[1]; if (f[0] > 60) i.bad.push('이륙 시각'); }
          if (n > 0 && i.dep && fl[n - 1].arr) { const q = fl[n - 1], f = fit(M(i.dep) - M(q.arr) - q.arrPlus * 1440, 120); i.depPlus = f[1]; if (f[0] > 300) i.bad.push('이륙 시각'); }
          if (i.dep && i.arr) { const f = fit(M(i.arr) - M(i.dep) - i.depPlus * 1440, H[n].min + H[n].dz); i.arrPlus = f[1]; if (f[0] > 150) i.bad.push('도착 시각'); }
          if (i.arr && i.dutyEnd) { const f = fit(M(i.dutyEnd) - M(i.arr) - i.arrPlus * 1440, 30); i.dutyEndPlus = f[1]; if (f[0] > 45) i.bad.push('퇴근 시각'); }
        });
      }
      d.items.forEach((i, n) => {
        i.bad.forEach(b => why.add(b)); if (i.type !== 'flight') return;
        for (const c of [i.from, i.to]) if (!known(c)) why.add(`공항 ${c || '?'}`);
        if (at && i.from !== at) why.add('출발 공항'); at = i.to;
        if (n === 0 && !i.dutyStart && !i.dep) why.add('출근 시각'); if (n === d.items.length - 1 && !i.dutyEnd && !i.arr) why.add(d.open ? '뒤에 비행이 더 있을 수 있어요' : '퇴근 시각');
        delete i.bad;
      });
      d.why = [...why];
    }
    return days;
  }
  async function files(list, {say = () => {}, ports = [], sds = [], hop = () => null, now = Date.now()} = {}) {
    known = new Set(ports);
    await start(); const pages = []; let miss = 0;
    for (let i = 0; i < list.length; i++) { say(i); const r = await one(list[i], now); if (r && r.days.length) pages.push(r); else miss++; }
    if (!pages.length) throw {code: 'none'};
    const days = check(join(pages), ports, sds, hop), guess = days.length && days.every(d => !d.sure) ? [...new Set(days.map(d => d.date.slice(0, 7)))] : null; if (guess) days.forEach(d => d.why = d.why.filter(w => w !== '날짜'));
    return {days, miss, guess, small: pages.some(p => p.small)};
  }
  return {files, start, stop};
})();
