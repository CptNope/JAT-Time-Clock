/* JAT Time Clock — screens. Each function returns HTML for one screen from the data layer. */
(() => {
  'use strict';
  const T = window.TC, V = (T.views = {});
  const { esc, fmtTime, fmtDay, fmtShort, fmtHM, fmtDec, fmtDist, dayKey, fromKey, addDays } = T;

  const ICONS = {
    clock: '<circle cx="8" cy="8" r="6.25"/><path d="M8 4.5V8l2.25 1.5"/>',
    hours: '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5 1.75v2.5M11 1.75v2.5"/>',
    today: '<path d="M6 4h8M6 8h8M6 12h8M2.5 4h.5M2.5 8h.5M2.5 12h.5"/>',
    timesheets: '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 6.25h12M6.25 6.25v7.25"/>',
    requests: '<path d="M2 9.5l1.55-5.4A1.5 1.5 0 0 1 5 3h6a1.5 1.5 0 0 1 1.45 1.1L14 9.5v2A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5v-2zm0 0h3.25l.75 1.5h4l.75-1.5H14"/>',
    sites: '<path d="M8 14s4.5-4.2 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 9.8 8 14 8 14z"/><circle cx="8" cy="6.5" r="1.6"/>',
    settings: '<path d="M2 4.5h6.5M12.5 4.5H14M2 11.5h1.5M7.5 11.5H14"/><circle cx="10.5" cy="4.5" r="1.75"/><circle cx="5.5" cy="11.5" r="1.75"/>',
    menu: '<path d="M2 4.5h12M2 8h12M2 11.5h12"/>',
    close: '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>',
  };
  const icon = (n) => `<svg class="ic" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
  const MARK = '<svg class="mark" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="13" fill="var(--accent-track)"/><circle cx="14" cy="14" r="8" fill="var(--accent)" stroke="var(--ground)" stroke-width="2"/><path d="M14 10v4.2l2.6 1.6" fill="none" stroke="var(--ground)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const NAV = {
    office: [['today', 'Today'], ['timesheets', 'Timesheets'], ['requests', 'Requests'], ['sites', 'Job sites'], ['settings', 'Settings']],
    crew: [['clock', 'Clock'], ['hours', 'My hours'], ['my-requests', 'My requests']],
  };
  const NAV_ICON = { 'my-requests': 'requests' };

  // ---------- shared pieces ----------
  // each person keeps the same initials and tint everywhere; neighbours in the list are at least 60 degrees apart
  const HUES = [205, 25, 150, 330, 85, 0, 180, 50, 300, 120];
  const hueOf = (p) => HUES[T.PEOPLE.indexOf(p) % HUES.length];
  const initials = (p) => p.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
  const avatar = (p) => `<span class="av" style="--h:${hueOf(p)}" aria-hidden="true">${initials(p)}</span>`;

  function locPill(p, site) {
    const s = T.punchStatus(p, site);
    if (!s) return '<span class="dash">–</span>';
    if (s === 'none') return '<span class="pill neutral">No location</span>';
    if (s === 'on') return `<span class="loc"><i class="dot"></i>On site <span class="muted">${fmtDist(p.dist)}</span></span>`;
    return `<span class="pill neg">Off site ${fmtDist(p.dist)}</span>`;
  }
  function mapLink(p, site) {
    if (!p || p.noLoc) return '';
    let ll = p.lat != null ? { lat: p.lat, lng: p.lng } : null;
    if (!ll) { const s = T.siteLatLng(site); if (s && p.dx != null) ll = T.moveBy(s, p.dx, p.dy); }
    return ll ? `<a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${ll.lat.toFixed(6)},${ll.lng.toFixed(6)}">Open in Maps</a>` : '';
  }

  // A map of job sites (circles at their on-site radius) and punches (pins with the person's initials).
  // mode "site": one site close up, every punch a pin. mode "all": every site with its counts, and only off-site punches as pins.
  function mapBlock(o) {
    const sites = o.sites.filter((s) => T.siteLatLng(s));
    if (!sites.length || !window.L) return '<p class="empty">The map could not load on this device.</p>';
    const data = {
      mode: o.mode,
      sites: sites.map((s) => { const mine = o.pts.filter((p) => p.site === s); return { lat: s.lat, lng: s.lng, r: T.radiusM(s), name: s.name, on: mine.filter((p) => !p.off).length, off: mine.filter((p) => p.off).length }; }),
      pts: o.pts.filter((p) => T.siteLatLng(p.site)).map((p) => Object.assign(T.moveBy(T.siteLatLng(p.site), p.dx, p.dy), { off: !!p.off, label: p.label, ini: p.emp ? initials(p.emp) : '', h: p.emp ? hueOf(p.emp) : 205 })),
    };
    return `<div class="map ${o.cls || ''}" data-map="${esc(JSON.stringify(data))}" role="img" aria-label="${esc(o.aria)}"></div>`;
  }
  const mapLegend = (on, off) => `<p class="legend"><span><i class="dot"></i>On site <span class="num">${on}</span></span><span><i class="dot neg"></i>Off site <span class="num">${off}</span></span></p>`;
  function punchPoints(entries) {
    const pts = [];
    for (const e of entries) { const site = T.siteById(e.siteId), emp = T.emp(e.empId); for (const w of ['in', 'out']) {
      const st = T.punchStatus(e[w], site);
      if (st === 'on' || st === 'off') pts.push({ site, emp, dx: e[w].dx, dy: e[w].dy, off: st === 'off', label: `${emp.name}, clock ${w} ${fmtTime(e[w].t)}, ${fmtDist(e[w].dist)} from ${site.name}` });
    } }
    return pts;
  }

  // Bars for hours: values in hundredths of an hour, three or four quiet gridlines with round ticks, one bar may carry the accent.
  function bars(vals, labels, hi, aria) {
    const max = Math.max.apply(null, vals.concat([100])) / 100, raw = max / 3, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw);
    let top = Math.ceil(max / step) * step; if (top <= max) top += step;
    const ticks = []; for (let t = step; t <= top + 1e-9; t += step) ticks.push(t);
    return `<div class="bars" role="img" aria-label="${esc(aria)}"><div class="bars-plot" style="--n:${vals.length}">
      ${ticks.map((t) => `<i class="gl" style="bottom:${((t / top) * 100).toFixed(2)}%"><span class="num">${t}</span></i>`).join('')}
      ${vals.map((v, i) => `<b class="bar${i === hi ? ' is-hi' : ''}" style="height:${((v / 100 / top) * 100).toFixed(2)}%" title="${esc(labels[i])}: ${fmtDec(v)} h">${i === hi && v ? `<span class="num">${fmtDec(v)}</span>` : ''}</b>`).join('')}
    </div><div class="bars-x" style="--n:${vals.length}">${labels.map((l, i) => `<span class="${i === hi ? 'is-hi' : ''}">${esc(l)}</span>`).join('')}</div></div>`;
  }
  const dayNames = (days) => days.map((k) => fromKey(k).toLocaleDateString('en-US', { weekday: 'short' }));

  function weekNav(ui) {
    const ws = fromKey(ui.week), we = addDays(ws, 6);
    const isThis = ui.week === dayKey(T.weekStartOf(new Date(), T.state.settings.weekStart));
    return `<div class="stepper" role="group" aria-label="Pay week"><button class="btn icon" data-action="week" data-step="-1" aria-label="Previous week">‹</button>
      <span class="num">${fmtShort(ws)} – ${fmtShort(we)}</span>
      <button class="btn icon" data-action="week" data-step="1" aria-label="Next week" ${isThis ? 'disabled' : ''}>›</button></div>`;
  }

  // ---------- shell ----------
  V.shell = (ctx, inner) => {
    const { state, ui, pending } = ctx, role = state.role;
    const items = NAV[role].map(([id, label]) => {
      const active = ui.route === id || (id === 'timesheets' && ui.route === 'person');
      const count = id === 'requests' && pending ? `<span class="count">${pending}</span>` : '';
      return `<a class="nav-item${active ? ' is-active' : ''}" href="#/${id}" ${active ? 'aria-current="page"' : ''}>${icon(NAV_ICON[id] || id)}<span>${label}</span>${count}</a>`;
    }).join('');
    const who = role === 'crew' ? `<label class="field"><span class="lbl">Clocking in as</span><select data-change="me">${T.PEOPLE.map((p) => `<option value="${p.id}" ${p.id === state.me ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : '';
    return `<div class="shell role-${role}">
      <header class="topbar"><a class="brand" href="#/" aria-label="JAT Time Clock home">${MARK}</a><span class="topbar-title">${esc(state.settings.company)}</span>
        <button class="btn icon" data-action="menu" aria-label="Menu" aria-expanded="${ui.menu ? 'true' : 'false'}">${icon(ui.menu ? 'close' : 'menu')}</button></header>
      <aside class="side${ui.menu ? ' is-open' : ''}">
        <a class="brand" href="#/">${MARK}<span>JAT Time Clock</span></a>
        <p class="scope"><strong>${esc(state.settings.company)}</strong><span>Sample · Canyon Lake, TX</span></p>
        <nav aria-label="Main">${items}</nav>
        <div class="side-foot">
          <span class="lbl" id="view-lbl">Demo view</span>
          <div class="seg" role="group" aria-labelledby="view-lbl">
            <button data-action="role" data-role="crew" aria-pressed="${role === 'crew'}">Crew</button>
            <button data-action="role" data-role="office" aria-pressed="${role === 'office'}">Office</button>
          </div>${who}
        </div>
      </aside>
      <main class="canvas" id="main">${state.banner ? `<p class="notice">This is a demo with a sample crew around Canyon Lake. Your own punches use your real location and are saved only on this device. <button class="link" data-action="banner">Got it</button></p>` : ''}${inner}</main>
      ${role === 'crew' ? `<nav class="tabbar" aria-label="Main">${NAV.crew.map(([id, label]) => `<a href="#/${id}" class="${ui.route === id ? 'is-active' : ''}" ${ui.route === id ? 'aria-current="page"' : ''}>${icon(NAV_ICON[id] || id)}<span>${label}</span></a>`).join('')}</nav>` : ''}
    </div>`;
  };

  // ---------- crew: clock ----------
  V.clock = (ctx) => {
    const { state, ui, now } = ctx, me = T.emp(state.me), today = dayKey(now);
    const ws = dayKey(T.weekStartOf(new Date(now), state.settings.weekStart));
    const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(fromKey(ws), i)));
    const week = T.entriesInRange(days[0], days[6], now).filter((e) => e.empId === me.id);
    const open = ctx.openEntry, site = open ? T.siteById(open.siteId) : null;
    const last = week.filter((e) => e.day === today).slice(-1)[0];
    const byDay = days.map((k) => week.filter((e) => e.day === k).reduce((s, e) => s + T.hundredths(e, now), 0));
    const weekTotal = byDay.reduce((s, v) => s + v, 0);
    const C = 2 * Math.PI * 96, pct = open ? Math.min(1, (now - open.in.t) / (8 * 3600000)) : 0;
    const geo = ui.geoError ? `<div class="alert" role="alert"><strong>${esc(ui.geoError.title)}</strong><p>${esc(ui.geoError.body)}</p>
        ${ui.geoTries >= 2 ? `<p>Still not working? Keep working. Send the office the time and they will add it.</p><button class="btn" data-action="geo-note">Send the office my time instead</button>` : ''}</div>` : '';
    const missed = week.filter((e) => T.isMissing(e, now)).slice(-1)[0];
    const long = open && now - open.in.t > 10 * 3600000;
    const nudge = missed ? `<div class="alert" role="alert"><strong>You did not clock out on ${fmtDay(fromKey(missed.day))}</strong><p>That shift is not counted until the office knows when you left.</p><button class="btn" data-action="new-request" data-day="${missed.day}" data-entry="${missed.id}">Tell the office when I left</button></div>`
      : long ? `<div class="alert warn" role="status"><strong>Still working?</strong><p>You have been on the clock for ${fmtHM((now - open.in.t) / T.MIN)}. If you forgot to clock out, clock out now and send the office your real end time.</p><button class="btn" data-action="new-request" data-day="${open.day}" data-entry="${open.id}">Send my real end time</button></div>` : '';
    // the ring fills over an 8-hour day while on the clock
    const ring = `<div class="ring${open ? ' is-on' : ''}">
        <svg viewBox="0 0 220 220" aria-hidden="true"><circle class="ring-track" cx="110" cy="110" r="96"/><circle class="ring-fill" cx="110" cy="110" r="96" transform="rotate(-90 110 110)" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}" ${open ? `data-ring="${open.in.t}"` : ''}/></svg>
        <div class="ring-in"><p class="state">${open ? '<i class="dot live"></i>On the clock' : 'Clocked out'}</p>
          <p class="big num" ${open ? `data-since="${open.in.t}"` : 'data-clock'}>${open ? fmtHM((now - open.in.t) / T.MIN) : fmtTime(now)}</p>
          <p class="state-sub">${open ? `since ${fmtTime(open.in.t)}` : fmtDay(now)}</p></div></div>`;
    const under = open
      ? `<p class="where-line">${esc(site ? site.name : '')}</p><p class="where-line">${locPill(open.in, site)}</p>`
      : `<p class="where-line muted"><span class="num">${fmtDec(weekTotal)}</span> paid hours this pay week${last && last.out ? ` · last out ${fmtTime(last.out.t)}` : ''}</p>`;
    // the nearest job site is picked automatically; the list only appears when someone asks for it
    const siteField = open ? '' : ui.pickSite || ui.siteChoice ? `<label class="field"><span class="lbl">Job site</span><select data-change="site-choice">
        <option value="">Nearest to me</option>${T.sites().map((s) => `<option value="${s.id}" ${ui.siteChoice === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`
      : '<p class="where-line"><button class="link" data-action="pick-site">Not at the nearest job site? Choose one</button></p>';
    let lastCard = '';
    const shown = open || last;
    if (shown) {
      const s = T.siteById(shown.siteId), p = shown.out || shown.in, st = T.punchStatus(p, s);
      lastCard = `<section class="card"><div class="card-head"><h2>Your last punch</h2><span class="muted num">${fmtTime(p.t)}</span></div>
        ${st === 'none' ? '<p class="empty">This time was added by the office and has no location.</p>' : `${mapBlock({ mode: 'site', sites: [s], pts: [{ site: s, emp: me, dx: p.dx, dy: p.dy, off: st === 'off', label: 'You, ' + fmtDist(p.dist) + ' from the site' }], aria: 'Map of your last punch at ' + s.name })}
        <dl class="kv"><div><dt>Job site</dt><dd>${esc(s ? s.name : '–')}</dd></div><div><dt>Distance from site</dt><dd class="num">${fmtDist(p.dist)}</dd></div><div><dt>GPS accuracy</dt><dd class="num">within ${fmtDist(p.acc)}</dd></div></dl>`}</section>`;
    }
    return `<header class="title-row"><div><h1 class="with-av">${avatar(me)}Clock</h1><p class="sub">${esc(me.name)} · ${fmtDay(now, true)}</p></div></header>
      <div class="crew-grid">
        <section class="card clock-card" aria-live="polite">${nudge}${ring}${under}${siteField}
          <label class="field"><span class="lbl">Note for the office (optional)</span><textarea data-input="note" rows="2" placeholder="Anything the office should know about this punch">${esc(ui.note || '')}</textarea></label>
          ${geo}
          <button class="btn primary xl" data-action="punch" ${ui.punching ? 'disabled' : ''}>${ui.punching ? 'Getting your location…' : open ? 'Clock out' : 'Clock in'}</button>
          <p class="fine">Your location is recorded when you clock in and when you clock out. It is not tracked in between or off the clock.</p>
        </section>
        ${lastCard}
        <section class="card"><div class="card-head"><h2>This pay week</h2><a class="link" href="#/hours">All my hours</a></div>
          <p class="kpi num">${fmtDec(weekTotal)} <span class="unit">paid hours so far</span></p>
          ${bars(byDay, dayNames(days), days.indexOf(today), `Your paid hours by day this pay week, ${fmtDec(weekTotal)} in total`)}</section>
      </div>`;
  };

  // ---------- crew: my hours ----------
  V.hours = (ctx) => {
    const { state, ui, now } = ctx, me = T.emp(state.me);
    const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(fromKey(ui.week), i)));
    const list = T.entriesInRange(days[0], days[6], now).filter((e) => e.empId === me.id);
    const byDay = days.map((k) => list.filter((e) => e.day === k).reduce((s, e) => s + T.hundredths(e, now), 0));
    const total = byDay.reduce((s, v) => s + v, 0);
    const rows = days.filter((k) => k <= dayKey(now)).map((k) => {
      const es = list.filter((e) => e.day === k);
      if (!es.length) return `<li class="row hrow"><span class="c-day">${fmtDay(fromKey(k))}</span><span class="c-meta muted">No punches</span><span class="c-hrs num dash">–</span><button class="link c-act" data-action="new-request" data-day="${k}">Request a change</button></li>`;
      return es.map((e) => {
        const s = T.siteById(e.siteId), flags = T.entryFlags(e, now);
        return `<li class="row hrow"><span class="c-day">${fmtDay(fromKey(k))}</span>
          <span class="c-meta"><span class="num">${fmtTime(e.in.t)} – ${e.out ? fmtTime(e.out.t) : T.isOpen(e, now) ? 'now' : 'no clock out'}</span><span class="muted"> · ${esc(s ? s.name : 'Added by the office')}</span>${e.edited ? ' <span class="pill neutral">Adjusted</span>' : ''}${flags.includes('No clock out') ? ' <span class="pill neg">No clock out</span>' : ''}</span>
          <span class="c-hrs num">${fmtDec(T.hundredths(e, now))}</span><button class="link c-act" data-action="new-request" data-day="${k}" data-entry="${e.id}">Request a change</button></li>`;
      }).join('');
    }).join('');
    return `<header class="title-row"><div><h1 class="with-av">${avatar(me)}My hours</h1><p class="sub">${esc(me.name)} · <span class="num">${fmtDec(total)}</span> paid hours this pay week</p></div>${weekNav(ui)}</header>
      <div class="board">
        <section class="card flush"><ul class="rows">${rows || '<li class="empty">Nothing in this week yet.</li>'}
          <li class="row hrow total"><span class="c-day">Total</span><span class="c-meta muted">${state.settings.lunchMin}-minute unpaid lunch taken off shifts of ${state.settings.lunchAfterH} hours or more</span><span class="c-hrs num">${fmtDec(total)}</span><span class="c-act"></span></li></ul></section>
        <section class="card"><div class="card-head"><h2>Hours by day</h2></div>${bars(byDay, dayNames(days), days.indexOf(dayKey(now)), `Your paid hours by day, ${fmtDec(total)} in total`)}</section>
      </div>`;
  };

  function describeReq(q, e) {
    const wasIn = e && e.edited && e.edited.reqId === q.id ? e.edited.was.in : e ? e.in.t : null;
    const wasOut = e && e.edited && e.edited.reqId === q.id ? e.edited.was.out : e && e.out ? e.out.t : null;
    const parts = [];
    if (q.propIn != null) parts.push(wasIn ? `Clock in ${fmtTime(wasIn)} → ${fmtTime(q.propIn)}` : `Clock in at ${fmtTime(q.propIn)}`);
    if (q.propOut != null) parts.push(wasOut ? `Clock out ${fmtTime(wasOut)} → ${fmtTime(q.propOut)}` : `Clock out at ${fmtTime(q.propOut)} (none recorded)`);
    return parts.join(' · ') || 'Note only';
  }
  const statusPill = (s, office) => `<span class="pill ${s === 'approved' ? 'pos' : s === 'denied' ? 'neg' : 'warn'}">${s === 'pending' ? (office ? 'Pending' : 'Waiting on the office') : s === 'approved' ? 'Approved' : 'Denied'}</span>`;

  function reqRows(ctx, list, office) {
    const { now } = ctx;
    if (!list.length) return '<li class="empty">No requests here.</li>';
    const days = list.map((q) => q.day).sort();
    const entries = T.entriesInRange(days[0], days[days.length - 1], now);
    return list.map((q) => {
      const e = entries.find((x) => x.id === q.entryId) || entries.find((x) => x.empId === q.empId && x.day === q.day);
      const act = office && q.status === 'pending'
        ? `<span class="c-act"><button class="btn sm" data-action="decide" data-id="${q.id}" data-status="denied">Deny</button><button class="btn sm primary" data-action="decide" data-id="${q.id}" data-status="approved">Approve</button></span>`
        : `<span class="c-act">${statusPill(q.status, office)}</span>`;
      return `<li class="row rrow">${office ? `<span class="c-who has-av">${avatar(T.emp(q.empId))}<strong>${esc(T.emp(q.empId).name)}</strong><span class="muted">${fmtDay(fromKey(q.day))}</span></span>` : `<span class="c-who"><strong>${fmtDay(fromKey(q.day))}</strong></span>`}
        <span class="c-what"><span class="num">${describeReq(q, e)}</span><span class="muted note">“${esc(q.note)}”</span></span>${act}</li>`;
    }).join('');
  }

  V['my-requests'] = (ctx) => {
    const mine = T.recentRequests(ctx.now).filter((q) => q.empId === ctx.state.me);
    return `<header class="title-row"><div><h1>My requests</h1><p class="sub">Ask the office to fix a time, or explain a punch you missed.</p></div>
        <button class="btn primary" data-action="new-request" data-day="${dayKey(ctx.now)}">New request</button></header>
      <section class="card flush"><ul class="rows">${reqRows(ctx, mine, false)}</ul></section>`;
  };

  const punchRow = (e, now, showNote) => {
    const p = T.emp(e.empId), s = T.siteById(e.siteId), miss = T.isMissing(e, now);
    const outCell = e.out ? fmtTime(e.out.t) : miss ? '<span class="pill neg">No clock out</span>' : '<span class="on-now"><i class="dot live"></i>on the clock</span>';
    const worst = T.punchStatus(e.out, s) === 'off' ? e.out : e.in;
    return `<li class="row prow"><a class="c-who has-av" href="#/timesheets/${p.id}">${avatar(p)}<strong>${esc(p.name)}</strong><span class="muted">${showNote && e.note ? '“' + esc(e.note) + '”' : p.role}</span></a>
      <span class="c-site">${esc(s ? s.name : 'Added by the office')}</span><span class="c-in num">${fmtTime(e.in.t)}</span><span class="c-out num">${outCell}</span>
      <span class="c-meta muted"><span class="num">${fmtTime(e.in.t)} – ${e.out ? fmtTime(e.out.t) : miss ? 'no clock out' : 'now'}</span> · ${esc(s ? s.name : 'Added by the office')}</span>
      <span class="c-hrs num">${miss ? '<span class="dash">–</span>' : fmtDec(T.hundredths(e, now))}</span><span class="c-loc">${locPill(worst, s)}</span></li>`;
  };
  const PROW_HEAD = '<li class="row prow head"><span class="c-who">Name</span><span class="c-site">Job site</span><span class="c-in num">In</span><span class="c-out num">Out</span><span class="c-hrs num">Hours</span><span class="c-loc">Location</span></li>';

  // ---------- office: today ----------
  V.today = (ctx) => {
    const { ui, now, state } = ctx, k = ui.day, isToday = k === dayKey(now);
    const entries = T.entriesInRange(k, k, now);
    const open = entries.filter((e) => T.isOpen(e, now)), flagged = entries.filter((e) => T.entryFlags(e, now).length);
    const allPts = punchPoints(entries), off = allPts.filter((p) => p.off).length;
    const hours = entries.reduce((s, e) => s + T.hundredths(e, now), 0);
    const worked = new Set(entries.map((e) => e.empId)).size;
    const pend = ctx.pendingList;
    const tab = ui.todayTab, shown = tab === 'open' ? open : tab === 'flag' ? flagged : entries;
    const finding = !entries.length ? 'No one has clocked in.' : [
      isToday ? `${open.length} of ${T.PEOPLE.length} on the clock right now` : `${worked} of ${T.PEOPLE.length} worked`,
      off ? `${off} punch${off === 1 ? '' : 'es'} off site` : 'every punch on site',
      pend.length ? `${pend.length} request${pend.length === 1 ? '' : 's'} waiting on you` : 'no requests waiting',
    ].join(' · ');
    // the map: every job site with its counts, or one site close up with each punch as a pin
    const usedSites = T.sites().filter((s) => entries.some((e) => e.siteId === s.id));
    const one = usedSites.find((s) => s.id === ui.plotSite);
    const pts = one ? allPts.filter((p) => p.site === one) : allPts;
    const mapCard = usedSites.length ? `<section class="card flush map-card"><div class="card-head pad"><h2>Where they clocked</h2>
        <select data-change="plot-site" aria-label="Job site"><option value="">All job sites</option>${usedSites.map((s) => `<option value="${s.id}" ${one === s ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        ${mapBlock({ mode: one ? 'site' : 'all', cls: 'tall', sites: one ? [one] : usedSites, pts, aria: 'Map of where the crew clocked in and out' })}
        <div class="map-foot">${mapLegend(pts.filter((p) => !p.off).length, pts.filter((p) => p.off).length)}<p class="fine">Each circle is a job site at its on-site radius. ${one ? 'Each pin is one clock in or out, placed where the phone was.' : 'Pick a site to see every punch as a pin.'}</p></div></section>` : '';
    // hours by day for the pay week this day falls in
    const wk = T.weekSummary(dayKey(T.weekStartOf(fromKey(k), state.settings.weekStart)), now);
    const chartCard = `<section class="card"><div class="card-head"><h2>Paid hours this pay week</h2><a class="link" href="#/timesheets">Timesheets</a></div>
        <p class="kpi num">${fmtDec(wk.totals.total)} <span class="unit">hours · ${fmtDec(wk.totals.ot)} overtime</span></p>
        ${bars(wk.totals.byDay, dayNames(wk.days), wk.days.indexOf(k), `Crew paid hours by day, ${fmtDec(wk.totals.total)} in total`)}</section>`;
    const reqCard = `<section class="card flush"><div class="card-head pad"><h2>Waiting on you</h2><a class="link" href="#/requests">View all</a></div>
        <ul class="rows compact">${pend.length ? reqRows(ctx, pend.slice(0, 3), true) : '<li class="empty">No requests are waiting.</li>'}</ul></section>`;
    return `<header class="title-row"><div><h1>${isToday ? 'Today' : fmtDay(fromKey(k), true)}</h1><p class="sub">${finding}</p></div>
        <div class="title-actions"><div class="stepper" role="group" aria-label="Day"><button class="btn icon" data-action="day" data-step="-1" aria-label="Previous day">‹</button><span class="num">${fmtDay(fromKey(k))}</span><button class="btn icon" data-action="day" data-step="1" aria-label="Next day" ${isToday ? 'disabled' : ''}>›</button></div></div></header>
      ${pend.length ? `<a class="summary-link" href="#/requests"><span>${pend.length} request${pend.length === 1 ? '' : 's'} waiting on you</span><span>Review</span></a>` : ''}
      <section class="card kpis"><div><p class="lbl">${isToday ? 'On the clock now' : 'Worked'}</p><p class="kpi num">${isToday && open.length ? '<i class="dot live"></i>' : ''}${isToday ? open.length : worked} <span class="unit">of ${T.PEOPLE.length}</span></p></div>
        <div><p class="lbl">Paid hours ${isToday ? 'so far' : ''}</p><p class="kpi num">${fmtDec(hours)}</p></div>
        <div><p class="lbl">Punches off site</p><p class="kpi num${off ? ' neg' : ''}">${off}</p></div>
        <div><p class="lbl">No punch ${isToday ? 'yet' : ''}</p><p class="kpi num">${T.PEOPLE.length - worked}</p></div></section>
      <div class="board">
        <div class="main-col">${mapCard}
          <section class="card flush">
            <div class="tabs" role="tablist">${[['all', 'Everyone', entries.length], ['open', 'On the clock', open.length], ['flag', 'Needs a look', flagged.length]].map(([id, l, n]) => `<button role="tab" aria-selected="${tab === id}" data-action="today-tab" data-tab="${id}">${l} <span class="muted num">${n}</span></button>`).join('')}
              <span class="stamp">Updated ${fmtTime(now)} <button class="link" data-action="refresh">Refresh</button></span></div>
            <ul class="rows">${PROW_HEAD}${shown.map((e) => punchRow(e, now)).join('') || `<li class="empty">${tab === 'flag' ? 'Nothing needs a look.' : tab === 'open' ? 'Nobody is on the clock.' : 'No punches on this day.'}</li>`}</ul>
          </section>
        </div>
        <div class="rail">${chartCard}${reqCard}</div>
      </div>`;
  };

  // ---------- office: timesheets ----------
  V.timesheets = (ctx) => {
    const { ui, now, state } = ctx, w = T.weekSummary(ui.week, now), daily = ui.tsView === 'daily';
    const names = dayNames(w.days), today = dayKey(now);
    const cell = (v, workedFlag) => (v ? fmtDec(v) : workedFlag ? '0.00' : '<span class="dash">–</span>');
    const ot = w.rows.filter((r) => r.ot).sort((a, b) => b.ot - a.ot).slice(0, 6), otMax = ot.length ? ot[0].ot : 1;
    const charts = `<div class="chart-row">
        <section class="card"><div class="card-head"><h2>Paid hours by day</h2><span class="muted num">${fmtDec(w.totals.total)} h</span></div>${bars(w.totals.byDay, names, w.days.indexOf(today), `Crew paid hours by day, ${fmtDec(w.totals.total)} in total`)}</section>
        <section class="card"><div class="card-head"><h2>Overtime</h2><span class="muted num">${fmtDec(w.totals.ot)} h over ${state.settings.otAfter}</span></div>
          ${ot.length ? `<ul class="barlist">${ot.map((r) => `<li><a class="who" href="#/timesheets/${r.emp.id}">${avatar(r.emp)}<span>${esc(r.emp.name)}</span></a><span class="track"><i style="width:${((r.ot / otMax) * 100).toFixed(1)}%"></i></span><span class="num">${fmtDec(r.ot)}</span></li>`).join('')}</ul>` : '<p class="empty">Nobody is over ' + state.settings.otAfter + ' hours in this pay week.</p>'}</section></div>`;
    // what stands between this week and payroll, each with the place to fix it
    const missing = w.entries.filter((e) => T.isMissing(e, now));
    const offsite = w.entries.filter((e) => T.entryFlags(e, now).some((f) => f.includes('off site')));
    const unverified = w.entries.filter((e) => T.entryFlags(e, now).includes('Time not GPS-verified'));
    const openReqs = ctx.pendingList.filter((q) => q.day >= w.days[0] && q.day <= w.days[6]);
    const who = (list) => Array.from(new Set(list.map((e) => e.empId))).slice(0, 4).map((id) => `<a class="link" href="#/timesheets/${id}">${esc(T.emp(id).name)}</a>`).join(', ') + (new Set(list.map((e) => e.empId)).size > 4 ? ' and others' : '');
    const todo = [
      openReqs.length ? `<li><span class="pill warn">${openReqs.length}</span><span>change request${openReqs.length === 1 ? '' : 's'} waiting for your answer</span><a class="btn sm primary" href="#/requests">Review</a></li>` : '',
      missing.length ? `<li><span class="pill neg">${missing.length}</span><span>shift${missing.length === 1 ? '' : 's'} with no clock out, paid nothing until fixed: ${who(missing)}</span></li>` : '',
      offsite.length ? `<li><span class="pill neg">${offsite.length}</span><span>shift${offsite.length === 1 ? '' : 's'} with a punch away from the job site: ${who(offsite)}</span></li>` : '',
      unverified.length ? `<li><span class="pill neutral">${unverified.length}</span><span>time${unverified.length === 1 ? '' : 's'} added by request, with no location: ${who(unverified)}</span></li>` : '',
    ].filter(Boolean);
    const checklist = `<section class="card checklist"><div class="card-head"><h2>Before you run payroll</h2>${todo.length ? '' : '<span class="pill pos">Ready</span>'}</div>
        ${todo.length ? `<ul>${todo.join('')}</ul>` : '<p class="muted">Nothing to fix in this pay week. Export when you are ready.</p>'}</section>`;
    let body;
    if (!daily) {
      body = `<div class="table-wrap"><table class="grid"><thead><tr><th>Name</th>${names.map((n, i) => `<th class="num">${n}<span class="muted"> ${fromKey(w.days[i]).getDate()}</span></th>`).join('')}<th class="num">Total</th><th class="num">Regular</th><th class="num">Overtime</th><th class="num">Flags</th></tr></thead>
        <tbody>${w.rows.map((r) => `<tr><th scope="row"><a class="who" href="#/timesheets/${r.emp.id}">${avatar(r.emp)}<span>${esc(r.emp.name)}</span></a></th>${r.byDay.map((v, i) => `<td class="num">${cell(v, r.worked[i])}</td>`).join('')}<td class="num strong">${fmtDec(r.total)}</td><td class="num">${fmtDec(r.reg)}</td><td class="num${r.ot ? ' ot' : ''}">${r.ot ? fmtDec(r.ot) : '<span class="dash">–</span>'}</td><td class="num">${r.flags ? `<span class="pill neg">${r.flags}</span>` : '<span class="dash">–</span>'}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Total</th>${w.totals.byDay.map((v) => `<td class="num">${fmtDec(v)}</td>`).join('')}<td class="num strong">${fmtDec(w.totals.total)}</td><td class="num">${fmtDec(w.totals.reg)}</td><td class="num">${fmtDec(w.totals.ot)}</td><td class="num">${w.totals.flags}</td></tr></tfoot></table></div>
        <ul class="rows only-phone">${w.rows.map((r) => `<li class="row"><a class="c-who has-av" href="#/timesheets/${r.emp.id}">${avatar(r.emp)}<strong>${esc(r.emp.name)}</strong><span class="muted num">Regular ${fmtDec(r.reg)} · Overtime ${fmtDec(r.ot)}${r.flags ? ` · ${r.flags} flag${r.flags === 1 ? '' : 's'}` : ''}</span></a><span class="c-hrs num strong">${fmtDec(r.total)}</span></li>`).join('')}
          <li class="row total"><span class="c-who"><strong>Total</strong><span class="muted num">Regular ${fmtDec(w.totals.reg)} · Overtime ${fmtDec(w.totals.ot)}</span></span><span class="c-hrs num strong">${fmtDec(w.totals.total)}</span></li></ul>`;
    } else {
      const k = w.days.includes(ui.tsDay) ? ui.tsDay : w.days.filter((d) => d <= today).slice(-1)[0] || w.days[0];
      const es = w.entries.filter((e) => e.day === k);
      body = `<div class="daytabs" role="tablist">${w.days.map((d, i) => `<button role="tab" aria-selected="${d === k}" data-action="ts-day" data-day="${d}">${names[i]} ${fromKey(d).getDate()}</button>`).join('')}</div>
        <ul class="rows">${PROW_HEAD}${es.map((e) => punchRow(e, now, true)).join('') || '<li class="empty">No punches on this day.</li>'}</ul>`;
    }
    const open = ctx.pendingList.filter((q) => q.day >= w.days[0] && q.day <= w.days[6]).length;
    return `<header class="title-row"><div><h1>Timesheets</h1><p class="sub"><span class="num">${fmtDec(w.totals.total)}</span> paid hours · <span class="num">${fmtDec(w.totals.ot)}</span> overtime (over ${state.settings.otAfter} h) · ${w.totals.flags} flag${w.totals.flags === 1 ? '' : 's'}${open ? ` · ${open} open request${open === 1 ? '' : 's'} in this week` : ''}</p></div>
        <div class="title-actions">${weekNav(ui)}<div class="seg" role="group" aria-label="View"><button data-action="ts-view" data-view="weekly" aria-pressed="${!daily}">Weekly</button><button data-action="ts-view" data-view="daily" aria-pressed="${daily}">Daily</button></div>
        <button class="btn" data-action="export">Export CSV</button></div></header>
      ${checklist}
      ${charts}
      <section class="card flush">${body}</section>`;
  };

  // ---------- office: one person's week ----------
  V.person = (ctx) => {
    const { ui, now } = ctx, p = T.emp(ui.person);
    if (!p) return '<header class="title-row"><h1>Timesheets</h1></header><p class="empty">That person is not on the crew list.</p>';
    const w = T.weekSummary(ui.week, now), r = w.rows.find((x) => x.emp.id === p.id), es = w.entries.filter((e) => e.empId === p.id);
    const punchLine = (label, pch, s, extra) => `<div class="punch"><span class="lbl">${label}</span><span class="num t">${pch ? fmtTime(pch.t) : '<span class="dash">–</span>'}</span>${pch ? locPill(pch, s) : extra || ''}${pch && !pch.noLoc ? `<span class="muted num">GPS within ${fmtDist(pch.acc)}</span>` : ''}${mapLink(pch, s)}</div>`;
    const cards = es.map((e) => {
      const s = T.siteById(e.siteId), miss = T.isMissing(e, now);
      return `<li class="day-card"><div class="day-head"><strong>${fmtDay(fromKey(e.day), true)}</strong><span class="muted">${esc(s ? s.name : 'Added by the office')}</span><span class="num strong hrs">${miss ? '<span class="pill neg">No clock out</span>' : fmtDec(T.hundredths(e, now)) + ' h'}</span></div>
        ${punchLine('In', e.in, s)}${punchLine('Out', e.out, s, miss ? '' : '<span class="on-now"><i class="dot live"></i>on the clock</span>')}
        ${e.note ? `<p class="note"><span class="lbl">Note</span> “${esc(e.note)}”</p>` : ''}
        ${e.edited ? `<p class="note"><span class="lbl">Adjusted</span> ${e.edited.was.in && e.edited.was.in !== e.in.t ? `In was ${fmtTime(e.edited.was.in)}. ` : ''}${e.edited.was.out && e.out && e.edited.was.out !== e.out.t ? `Out was ${fmtTime(e.edited.was.out)}. ` : ''}${!e.edited.was.out && e.out ? 'No clock out was recorded. ' : ''}Approved request: “${esc(e.edited.why)}”</p>` : ''}</li>`;
    }).join('');
    const pts = punchPoints(es), sites = T.sites().filter((s) => es.some((e) => e.siteId === s.id));
    return `<header class="title-row"><div><p class="crumb"><a href="#/timesheets">Timesheets</a> /</p><h1 class="with-av">${avatar(p)}${esc(p.name)}</h1><p class="sub">${p.role} · <span class="num">${fmtDec(r.total)}</span> paid hours · <span class="num">${fmtDec(r.reg)}</span> regular · <span class="num">${fmtDec(r.ot)}</span> overtime</p></div>
        <div class="title-actions">${weekNav(ui)}</div></header>
      <div class="board"><ul class="day-list">${cards || '<li class="empty card">No punches in this pay week.</li>'}</ul>
        <div class="rail">
          ${sites.length ? `<section class="card flush map-card"><div class="card-head pad"><h2>Where ${esc(p.name.split(' ')[0])} clocked</h2></div>${mapBlock({ mode: sites.length === 1 ? 'site' : 'all', sites, pts, aria: 'Map of this week’s punches for ' + p.name })}<div class="map-foot">${mapLegend(pts.filter((x) => !x.off).length, pts.filter((x) => x.off).length)}</div></section>` : ''}
          <section class="card"><div class="card-head"><h2>This pay week</h2><span class="muted num">${fmtDec(r.total)} h</span></div>
            ${bars(r.byDay, dayNames(w.days), w.days.indexOf(dayKey(now)), `${p.name}'s paid hours by day, ${fmtDec(r.total)} in total`)}
            <dl class="kv"><div><dt>Regular</dt><dd class="num">${fmtDec(r.reg)}</dd></div><div><dt>Overtime</dt><dd class="num">${fmtDec(r.ot)}</dd></div><div class="sum"><dt>Total paid hours</dt><dd class="num">${fmtDec(r.total)}</dd></div></dl>
            <p class="fine">${r.flags ? `${r.flags} flag${r.flags === 1 ? '' : 's'} this week. A day with no clock out pays nothing until it is fixed.` : 'No flags this week.'}</p></section>
        </div></div>`;
  };

  // ---------- office: requests ----------
  V.requests = (ctx) => {
    const all = T.recentRequests(ctx.now), tab = ctx.ui.reqTab;
    const pend = all.filter((q) => q.status === 'pending'), done = all.filter((q) => q.status !== 'pending');
    return `<header class="title-row"><div><h1>Requests</h1><p class="sub">${pend.length ? `${pend.length} waiting on you. Approving one changes the timesheet and keeps the original time on record.` : 'Nothing is waiting on you.'}</p></div></header>
      <section class="card flush"><div class="tabs" role="tablist"><button role="tab" aria-selected="${tab === 'pending'}" data-action="req-tab" data-tab="pending">Waiting <span class="muted num">${pend.length}</span></button><button role="tab" aria-selected="${tab === 'done'}" data-action="req-tab" data-tab="done">Decided <span class="muted num">${done.length}</span></button></div>
        <ul class="rows">${reqRows(ctx, tab === 'pending' ? pend : done.slice(0, 30), true)}</ul></section>`;
  };

  // ---------- office: job sites ----------
  V.sites = (ctx) => {
    const { now, state, ui } = ctx, ws = dayKey(T.weekStartOf(new Date(now), state.settings.weekStart));
    const week = T.entriesInRange(ws, dayKey(now), now), all = T.sites();
    return `<header class="title-row"><div><h1>Job sites</h1><p class="sub">${all.length} sites. A punch counts as on site within the site's radius.</p></div>
        <button class="btn primary" data-action="add-site" ${ui.punching ? 'disabled' : ''}>${ui.punching ? 'Getting your location…' : 'Add a site where I am'}</button></header>
      ${ui.geoError ? `<div class="alert" role="alert"><strong>${esc(ui.geoError.title)}</strong><p>${esc(ui.geoError.body)}</p></div>` : ''}
      <div class="board sites-board">
        <section class="card flush map-card">${mapBlock({ mode: 'all', cls: 'tall', sites: all, pts: punchPoints(week), aria: 'Map of all job sites' })}</section>
        <section class="card flush"><ul class="rows"><li class="row srow head"><span>Site</span><span class="num">Radius</span><span class="num">This week</span></li>
          ${all.map((s) => { const n = week.filter((e) => e.siteId === s.id).reduce((c, e) => c + 1 + (e.out ? 1 : 0), 0);
            return `<li class="row srow"><span class="c-who"><strong>${esc(s.name)}</strong><span class="muted num">${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}</span></span><span class="num">${fmtDist(T.radiusM(s))}</span><span class="num">${n}</span></li>`; }).join('')}</ul></section>
      </div>`;
  };

  // ---------- office: settings ----------
  V.settings = (ctx) => {
    const s = ctx.state.settings;
    const sel = (name, opts, val) => `<select data-setting="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<header class="title-row"><div><h1>Settings</h1><p class="sub">Changes save as you make them and apply to every timesheet.</p></div></header>
      <div class="settings">
        <section class="set-row"><div class="set-label"><h2>Company</h2><p>Shown at the top of the app and on exports.</p></div>
          <div class="panel"><label class="field"><span class="lbl">Company name</span><input type="text" data-setting="company" value="${esc(s.company)}" maxlength="60" autocomplete="organization"></label></div></section>
        <section class="set-row"><div class="set-label"><h2>Location</h2><p>Every clock in and clock out records where the phone is. If a phone will not share its location, the punch is refused and the person sends a note instead.</p></div>
          <div class="panel"><div class="switch-row"><div><strong>Require location to punch</strong> <span class="pill pos">Always on</span><p class="muted">Crew cannot turn this off. That is the point of the app.</p></div><span class="toggle" role="img" aria-label="On, locked"></span></div>
            <label class="field"><span class="lbl">On-site radius</span>${sel('radiusFt', [[250, '250 ft'], [500, '500 ft'], [1000, '1,000 ft'], [2640, 'Half a mile']], s.radiusFt)}</label></div></section>
        <section class="set-row"><div class="set-label"><h2>Pay rules</h2><p>Current values: week starts ${['Sunday', 'Monday'][s.weekStart] || 'Monday'}, overtime after ${s.otAfter} hours, ${s.lunchMin ? s.lunchMin + '-minute unpaid lunch' : 'no lunch deduction'}.</p></div>
          <div class="panel"><label class="field"><span class="lbl">Pay week starts on</span>${sel('weekStart', [[1, 'Monday'], [0, 'Sunday']], s.weekStart)}</label>
            <label class="field"><span class="lbl">Overtime after</span>${sel('otAfter', [[40, '40 hours a week'], [44, '44 hours a week'], [48, '48 hours a week']], s.otAfter)}</label>
            <label class="field"><span class="lbl">Unpaid lunch on shifts of ${s.lunchAfterH} hours or more</span>${sel('lunchMin', [[0, 'None'], [30, '30 minutes'], [60, '60 minutes']], s.lunchMin)}</label></div></section>
        <section class="set-row"><div class="set-label"><h2>Demo data</h2><p>Clears the punches, requests and settings saved on this device. The sample crew stays.</p></div>
          <div class="panel"><button class="btn danger" data-action="reset">Reset this device's demo data</button></div></section>
      </div>`;
  };
})();
