/* JAT Time Clock — data layer.
   Sample crew data is generated from the calendar (same people, same punches for a given day, on any device),
   and everything a person does in the app (real punches, requests, approvals, settings) is saved on top of it
   in this browser's localStorage. There is no server in this demo. */
(() => {
  'use strict';
  const TC = (window.TC = {});
  const KEY = 'jat-time-clock-v2';
  const MIN = 60000;

  // ---------- sample company ----------
  const PEOPLE = [
    ['e01', 'Marcus Bell', 'Foreman'], ['e02', 'Danny Ortiz', 'Journeyman'], ['e03', 'Luis Herrera', 'Journeyman'],
    ['e04', 'Kevin Walsh', 'Apprentice'], ['e05', 'Tyrell Brooks', 'Journeyman'], ['e06', 'Sam Nguyen', 'Foreman'],
    ['e07', 'Pete Kowalski', 'Journeyman'], ['e08', 'Andre Silva', 'Apprentice'], ['e09', 'Josh Tanner', 'Journeyman'],
    ['e10', 'Ray Dominguez', 'Journeyman'], ['e11', 'Chris Lombardi', 'Foreman'], ['e12', 'Mike Sullivan', 'Journeyman'],
    ['e13', 'Eddie Park', 'Apprentice'], ['e14', 'Travis Greer', 'Journeyman'], ['e15', 'Omar Haddad', 'Journeyman'],
    ['e16', 'Ben Fischer', 'Apprentice'], ['e17', 'Nick Russo', 'Journeyman'], ['e18', 'Cody Marsh', 'Apprentice'],
    ['e19', 'Will Okafor', 'Journeyman'], ['e20', 'Jamal Reed', 'Apprentice'],
  ].map(([id, name, role], i) => ({ id, name, role, crew: i % 4 }));

  // Sample job sites around Canyon Lake, Texas. The job names are made up; the places are real localities.
  const SITES = [
    { id: 's1', name: 'Startzville upgrade', lat: 29.8437, lng: -98.2712 },
    { id: 's2', name: 'Sattler retail fit-out', lat: 29.846, lng: -98.179 },
    { id: 's3', name: 'Fischer barn rewire', lat: 29.9756, lng: -98.2653 },
    { id: 's4', name: 'Spring Branch build', lat: 29.89, lng: -98.4253 },
    { id: 's5', name: 'Shop, New Braunfels', lat: 29.703, lng: -98.1245 },
  ];

  const NOTES = [
    'Rode in with the foreman, same truck.',
    'Inspection ran long.',
    'Stayed to finish pulling wire on the second floor.',
    'Left a few minutes early, cleared with the office.',
  ];

  // ---------- small utilities ----------
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const at = (d, minutes) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes).getTime();
  const weekStartOf = (d, ws) => { const x = fromKey(dayKey(d)); return addDays(x, -((x.getDay() - ws + 7) % 7)); };
  const isHoliday = (d) => (d.getMonth() === 11 && d.getDate() === 25) || (d.getMonth() === 0 && d.getDate() === 1) || (d.getMonth() === 6 && d.getDate() === 4);
  const isWorkday = (d) => d.getDay() >= 1 && d.getDay() <= 5 && !isHoliday(d);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // deterministic random numbers from a string, so sample data is the same on every device
  function rng(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    let a = (h ^ (h >>> 16)) >>> 0;
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------- formatting ----------
  const fmtTime = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const fmtDay = (d, long) => new Date(d).toLocaleDateString('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' });
  const fmtShort = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const fmtHM = (mins) => { mins = Math.max(0, Math.round(mins)); return `${Math.floor(mins / 60)} h ${pad(mins % 60)} m`; };
  const fmtDec = (hundredths) => (hundredths / 100).toFixed(2);
  const fmtDist = (m) => { const ft = m * 3.28084; return ft < 1000 ? `${Math.round(ft / 5) * 5 || 5} ft` : `${(m / 1609.344).toFixed(1)} mi`; };
  const hhmm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

  // ---------- geometry ----------
  const toRad = (x) => (x * Math.PI) / 180;
  function offsetMetres(a, b) { // b relative to a, in metres east/north
    const dy = (b.lat - a.lat) * 111320;
    const dx = (b.lng - a.lng) * 111320 * Math.cos(toRad((a.lat + b.lat) / 2));
    return { dx, dy, dist: Math.hypot(dx, dy) };
  }
  const moveBy = (a, dx, dy) => ({ lat: a.lat + dy / 111320, lng: a.lng + dx / (111320 * Math.cos(toRad(a.lat))) });

  // ---------- saved state ----------
  const defaults = () => ({
    v: 1,
    settings: { company: 'Northgate Electric', weekStart: 1, otAfter: 40, lunchMin: 30, lunchAfterH: 6, radiusFt: 500 },
    role: null, me: 'e03', anchor: null, consent: {}, entries: [], over: {}, requests: [], decisions: {}, sitesAdded: [], banner: true,
  });
  let state = defaults();
  function load() {
    try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && raw.v === 1) state = Object.assign(defaults(), raw, { settings: Object.assign(defaults().settings, raw.settings) }); } catch (e) { /* private mode or bad data: start fresh */ }
    return state;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; } }
  function reset() { state = defaults(); try { localStorage.removeItem(KEY); } catch (e) { /* nothing to clear */ } return state; }

  // ---------- sites ----------
  const sites = () => SITES.concat(state.sitesAdded);
  const siteById = (id) => sites().find((s) => s.id === id) || null;
  const radiusM = (site) => ((site && site.radiusFt) || state.settings.radiusFt) / 3.28084;
  const siteLatLng = (site) => (site && site.lat != null ? { lat: site.lat, lng: site.lng } : null);
  function nearestSite(pos) {
    let best = null;
    for (const s of sites()) { const ll = siteLatLng(s); if (!ll) continue; const o = offsetMetres(ll, pos); if (!best || o.dist < best.dist) best = { site: s, ...o }; }
    return best;
  }

  // ---------- sample generator ----------
  const planCache = new Map();
  function dayPlan(d) { // who has something for the office to look at on this day
    if (!isWorkday(d)) return null;
    const k = dayKey(d);
    if (planCache.has(k)) return planCache.get(k);
    const r = rng('plan' + k);
    const pick = (not) => { let p; do { p = PEOPLE[Math.floor(r() * PEOPLE.length)].id; } while (not.includes(p)); return p; };
    const adjust = pick([]);
    const adjustKind = r() < 0.55 ? 'in' : 'out';
    const missed = r() < 0.45 ? pick([adjust]) : null;
    const off = pick([adjust, missed]);
    const plan = { adjust, adjustKind, adjustBy: 15 + Math.floor(r() * 4) * 5, missed, off, offDist: 500 + r() * 2100, offNote: r() < 0.5 };
    planCache.set(k, plan);
    return plan;
  }

  function sampleDay(d, now) {
    const k = dayKey(d), plan = dayPlan(d), dow = d.getDay();
    const entries = [], requests = [];
    if (isHoliday(d) || dow === 0 || at(d, 0) > now) return { entries, requests };
    const weekIdx = Math.round(weekStartOf(d, 1).getTime() / (7 * 86400000));
    for (const emp of PEOPLE) {
      const r = rng(emp.id + k);
      const u = Array.from({ length: 14 }, r); // fixed draws, so a day never changes as time passes
      const flagged = plan && (plan.adjust === emp.id || plan.missed === emp.id || plan.off === emp.id);
      if (dow === 6) { if (u[0] > 0.14) continue; } else if (!flagged && u[0] < 0.06) continue;
      const inMin = 405 + (emp.role === 'Foreman' ? -15 : 0) + Math.floor(u[1] * 40);
      const len = dow === 6 ? 240 + Math.floor(u[2] * 120) : 505 + Math.floor(u[2] * 70);
      const inT = at(d, inMin), outT = at(d, inMin + len);
      if (inT > now) continue;
      const site = u[3] < 0.06 ? SITES[4] : SITES[(emp.crew + weekIdx) % 4];
      const isOff = plan && plan.off === emp.id;
      const inDist = isOff ? plan.offDist : u[4] < 0.03 ? 350 + u[5] * 1500 : 8 + u[5] * 110;
      const punch = (t, dist, a, accSeed, wide) => ({ t, dx: Math.sin(a * 6.2832) * dist, dy: Math.cos(a * 6.2832) * dist, dist, acc: Math.round(wide ? 70 + accSeed * 120 : 5 + accSeed * 25) });
      const missed = plan && plan.missed === emp.id;
      const e = {
        id: `${emp.id}_${k}`, empId: emp.id, siteId: site.id, day: k, sample: true,
        in: punch(inT, inDist, u[6], u[8], u[7] < 0.04),
        out: missed || outT > now ? null : punch(outT, 8 + u[9] * 110, u[10], u[11], false),
        note: isOff && plan.offNote ? 'Picked up conduit at the supply house and clocked in from there.' : u[12] < 0.05 ? NOTES[Math.floor(u[13] * NOTES.length)] : '',
      };
      entries.push(e);
      if (missed && outT + 180 * MIN <= now) {
        const prop = at(d, Math.round((inMin + len) / 5) * 5);
        requests.push({ id: `q_${e.id}_m`, empId: emp.id, day: k, entryId: e.id, propIn: null, propOut: prop, createdAt: outT + 180 * MIN, sample: true,
          note: `Forgot to clock out. Left at ${fmtTime(prop)} with the rest of the crew.` });
      }
      if (plan && plan.adjust === emp.id && outT + 20 * MIN <= now) {
        if (plan.adjustKind === 'in') {
          const prop = inT - plan.adjustBy * MIN;
          requests.push({ id: `q_${e.id}_a`, empId: emp.id, day: k, entryId: e.id, propIn: prop, propOut: null, createdAt: outT + 20 * MIN, sample: true,
            note: `Got to the site at ${fmtTime(prop)} but had no signal in the basement until I came back up.` });
        } else {
          const prop = outT + (plan.adjustBy + 15) * MIN;
          requests.push({ id: `q_${e.id}_a`, empId: emp.id, day: k, entryId: e.id, propIn: null, propOut: prop, createdAt: prop + 10 * MIN, sample: true,
            note: `Clocked out by mistake before cleanup. Stayed until ${fmtTime(prop)} to finish labeling the panel.` });
        }
      }
    }
    return { entries, requests };
  }

  function pendingCutoff(now) { // sample requests from the last two workdays are still waiting; older ones were handled
    let d = addDays(fromKey(dayKey(now)), -1), n = 0;
    while (true) { if (isWorkday(d) && ++n === 2) return dayKey(d); d = addDays(d, -1); }
  }

  function resolveStatus(q, now, cutoff) {
    const dec = state.decisions[q.id];
    if (dec) return Object.assign({}, q, { status: dec.status, decidedAt: dec.at });
    if (!q.sample) return Object.assign({}, q, { status: 'pending' });
    if (q.day >= cutoff) return Object.assign({}, q, { status: 'pending' });
    return Object.assign({}, q, { status: rng('dec' + q.id)() < 0.85 ? 'approved' : 'denied', decidedAt: q.createdAt + 14 * 60 * MIN });
  }

  function requestsInRange(fromK, toK, now) {
    const cutoff = pendingCutoff(now), out = [];
    for (let d = fromKey(fromK); dayKey(d) <= toK; d = addDays(d, 1)) for (const q of sampleDay(d, now).requests) out.push(resolveStatus(q, now, cutoff));
    for (const q of state.requests) if (q.day >= fromK && q.day <= toK) out.push(resolveStatus(q, now, cutoff));
    return out.sort((a, b) => b.createdAt - a.createdAt);
  }
  const recentRequests = (now) => requestsInRange(dayKey(addDays(new Date(now), -28)), dayKey(now), now);

  function entriesInRange(fromK, toK, now) {
    const list = [];
    for (let d = fromKey(fromK); dayKey(d) <= toK; d = addDays(d, 1)) for (const e of sampleDay(d, now).entries) list.push(e);
    for (const e of state.entries) if (e.day >= fromK && e.day <= toK) list.push(JSON.parse(JSON.stringify(e)));
    for (const e of list) { const o = state.over[e.id]; if (o) { if (o.out) e.out = o.out; if (o.note) e.note = [e.note, o.note].filter(Boolean).join(' '); } }
    for (const q of requestsInRange(fromK, toK, now)) {
      if (q.status !== 'approved') continue;
      let e = list.find((x) => x.id === q.entryId) || list.find((x) => x.empId === q.empId && x.day === q.day);
      if (!e) {
        if (q.propIn == null || q.propOut == null) continue;
        e = { id: 'a_' + q.id, empId: q.empId, siteId: null, day: q.day, in: { t: q.propIn, noLoc: true }, out: { t: q.propOut, noLoc: true }, note: '' };
        e.edited = { reqId: q.id, was: { in: null, out: null }, at: q.decidedAt, why: q.note };
        list.push(e); continue;
      }
      const was = { in: e.in.t, out: e.out ? e.out.t : null };
      if (q.propIn != null) e.in = Object.assign({}, e.in, { t: q.propIn });
      if (q.propOut != null) e.out = e.out ? Object.assign({}, e.out, { t: q.propOut }) : { t: q.propOut, noLoc: true };
      e.edited = { reqId: q.id, was, at: q.decidedAt, why: q.note };
    }
    return list.sort((a, b) => a.in.t - b.in.t);
  }

  // ---------- pay maths (all totals are sums of the hundredths shown on screen) ----------
  function paidMinutes(e, now) {
    if (isMissing(e, now)) return 0; // no clock out: nothing is paid until it is fixed
    const end = e.out ? e.out.t : now;
    const raw = Math.max(0, Math.floor((end - e.in.t) / MIN));
    return raw >= state.settings.lunchAfterH * 60 ? raw - state.settings.lunchMin : raw;
  }
  const hundredths = (e, now) => Math.round((paidMinutes(e, now) / 60) * 100);
  const OPEN_LIMIT = 16 * 60 * MIN; // a real shift still open after 16 hours is treated as a forgotten clock-out
  const isOpen = (e, now) => !e.out && (e.sample ? e.day === dayKey(now) : now - e.in.t < OPEN_LIMIT);
  const isMissing = (e, now) => !e.out && !isOpen(e, now);

  function punchStatus(p, site) { // 'on' | 'off' | 'none'
    if (!p) return null;
    if (p.noLoc || p.dist == null) return 'none';
    return p.dist <= radiusM(site) ? 'on' : 'off';
  }
  function entryFlags(e, now) {
    const site = siteById(e.siteId), f = [];
    if (punchStatus(e.in, site) === 'off') f.push('Clocked in off site');
    if (punchStatus(e.out, site) === 'off') f.push('Clocked out off site');
    if (isMissing(e, now)) f.push('No clock out');
    if (punchStatus(e.in, site) === 'none' || punchStatus(e.out, site) === 'none') f.push('Time not GPS-verified');
    return f;
  }

  function weekSummary(weekStartKey, now) {
    const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(fromKey(weekStartKey), i)));
    const entries = entriesInRange(days[0], days[6], now);
    const otLimit = state.settings.otAfter * 100;
    const rows = PEOPLE.map((p) => {
      const mine = entries.filter((e) => e.empId === p.id);
      const byDay = days.map((k) => mine.filter((e) => e.day === k).reduce((s, e) => s + hundredths(e, now), 0));
      const total = byDay.reduce((s, v) => s + v, 0);
      return { emp: p, byDay, total, reg: Math.min(total, otLimit), ot: Math.max(0, total - otLimit), flags: mine.reduce((s, e) => s + entryFlags(e, now).length, 0), worked: days.map((k) => mine.some((e) => e.day === k)) };
    });
    const sum = (f) => rows.reduce((s, r) => s + f(r), 0);
    const totals = { byDay: days.map((_, i) => sum((r) => r.byDay[i])), total: sum((r) => r.total), reg: sum((r) => r.reg), ot: sum((r) => r.ot), flags: sum((r) => r.flags) };
    console.assert(totals.reg + totals.ot === totals.total, 'regular + overtime must equal the total');
    console.assert(totals.byDay.reduce((s, v) => s + v, 0) === totals.total, 'day columns must add up to the total');
    return { days, rows, totals, entries };
  }

  Object.assign(TC, {
    PEOPLE, MIN, esc, rng, dayKey, fromKey, addDays, at, weekStartOf, isWorkday,
    fmtTime, fmtDay, fmtShort, fmtHM, fmtDec, fmtDist, hhmm,
    offsetMetres, moveBy, load, save, reset,
    sites, siteById, radiusM, siteLatLng, nearestSite,
    entriesInRange, requestsInRange, recentRequests, paidMinutes, hundredths, isOpen, isMissing, punchStatus, entryFlags, weekSummary,
    emp: (id) => PEOPLE.find((p) => p.id === id),
  });
  // a live getter: load() and reset() replace the state object, and every reader must see the current one
  Object.defineProperty(TC, 'state', { get: () => state });
})();
