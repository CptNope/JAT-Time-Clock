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
  const MARK = '<svg class="mark" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="13" fill="var(--accent-track)"/><circle cx="14" cy="14" r="8" fill="var(--accent)" stroke="#fff" stroke-width="2"/><path d="M14 10v4.2l2.6 1.6" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const NAV = {
    office: [['today', 'Today'], ['timesheets', 'Timesheets'], ['requests', 'Requests'], ['sites', 'Job sites'], ['settings', 'Settings']],
    crew: [['clock', 'Clock'], ['hours', 'My hours'], ['my-requests', 'My requests']],
  };
  const NAV_ICON = { 'my-requests': 'requests' };

  // ---------- shared pieces ----------
  // each person keeps the same initials and pale tint everywhere; neighbours in the list are at least 60 degrees apart
  const HUES = [205, 25, 150, 330, 85, 0, 180, 50, 300, 120];
  const avatar = (p) => `<span class="av" style="--h:${HUES[T.PEOPLE.indexOf(p) % HUES.length]}" aria-hidden="true">${p.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>`;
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
    return ll ? `<a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${ll.lat.toFixed(6)},${ll.lng.toFixed(6)}">Map</a>` : '';
  }

  // The job site as a circle, each punch a dot at its true bearing and distance from the site.
  // Inside the circle the scale is linear; beyond it distance is compressed so a punch miles away still fits.
  function plot(points, R, size) {
    size = size || 220;
    const c = size / 2, inner = c * 0.44, outer = c * 0.9, maxD = 6000;
    const sc = (d) => (d <= R ? (d / R) * inner : inner + Math.min(1, Math.log(d / R) / Math.log(maxD / R)) * (outer - inner));
    const mile = sc(1609.344);
    let dots = '';
    const sorted = points.slice().sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0));
    for (const p of sorted) {
      const d = Math.hypot(p.dx, p.dy) || 0.001, s = sc(d);
      const x = c + (p.dx / d) * s, y = c - (p.dy / d) * s;
      dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${p.me ? 6 : 4.5}" fill="var(${p.off ? '--negative' : '--accent'})" stroke="#fff" stroke-width="1.5"><title>${esc(p.label)}</title></circle>`;
    }
    const on = points.filter((p) => !p.off).length, off = points.length - on;
    return `<svg class="plot" viewBox="0 0 ${size} ${size}" role="img" aria-label="Punch locations around the job site: ${on} on site, ${off} off site">
      <circle cx="${c}" cy="${c}" r="${mile.toFixed(1)}" fill="none" stroke="var(--grid)" stroke-dasharray="3 3"/>
      <circle cx="${c}" cy="${c}" r="${inner.toFixed(1)}" fill="var(--accent-soft)" stroke="var(--accent-track)"/>
      <rect x="${c - 2}" y="${c - 2}" width="4" height="4" fill="var(--text)"/>
      <text x="${c}" y="${(c - inner - 5).toFixed(1)}" text-anchor="middle">${fmtDist(R)}</text>
      <text x="${c}" y="${(c - mile - 5).toFixed(1)}" text-anchor="middle">1 mi</text>${dots}</svg>`;
  }
  // A real map when the job site has coordinates and the map library has loaded; the scale drawing otherwise.
  function where(points, site) {
    const s = T.siteLatLng(site);
    if (!s || !window.L) return `<div class="plot-wrap">${plot(points, T.radiusM(site))}</div>`;
    const data = { site: { lat: s.lat, lng: s.lng, r: T.radiusM(site), name: site.name }, pts: points.map((p) => Object.assign(T.moveBy(s, p.dx, p.dy), { off: !!p.off, me: !!p.me, label: p.label })) };
    return `<div class="map" data-map="${esc(JSON.stringify(data))}" role="img" aria-label="Map of punches around ${esc(site.name)}"></div>`;
  }
  const plotLegend = (on, off) => `<p class="legend"><span><i class="dot"></i>On site ${on}</span><span><i class="dot neg"></i>Off site ${off}</span></p>`;

  function weekNav(ui, base) {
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
    const title = (NAV[role].find(([id]) => id === ui.route) || [0, ui.route === 'person' ? 'Timesheets' : ''])[1];
    return `<div class="shell role-${role}">
      <header class="topbar"><a class="brand" href="#/" aria-label="JAT Time Clock home">${MARK}</a><span class="topbar-title">${esc(state.settings.company)}</span>
        <button class="btn icon" data-action="menu" aria-label="Menu" aria-expanded="${ui.menu ? 'true' : 'false'}">${icon(ui.menu ? 'close' : 'menu')}</button></header>
      <aside class="side${ui.menu ? ' is-open' : ''}">
        <a class="brand" href="#/">${MARK}<span>JAT Time Clock</span></a>
        <p class="scope"><strong>${esc(state.settings.company)}</strong><span>Sample company</span></p>
        <nav aria-label="Main">${items}</nav>
        <div class="side-foot">
          <span class="lbl" id="view-lbl">Demo view</span>
          <div class="seg" role="group" aria-labelledby="view-lbl">
            <button data-action="role" data-role="crew" aria-pressed="${role === 'crew'}">Crew</button>
            <button data-action="role" data-role="office" aria-pressed="${role === 'office'}">Office</button>
          </div>${who}
        </div>
      </aside>
      <main class="canvas" id="main">${state.banner ? `<p class="notice">This is a demo with a sample crew. Your own punches use your real location and are saved only on this device. <button class="link" data-action="banner">Got it</button></p>` : ''}${inner}</main>
      ${role === 'crew' ? `<nav class="tabbar" aria-label="Main">${NAV.crew.map(([id, label]) => `<a href="#/${id}" class="${ui.route === id ? 'is-active' : ''}" ${ui.route === id ? 'aria-current="page"' : ''}>${icon(NAV_ICON[id] || id)}<span>${label}</span></a>`).join('')}</nav>` : ''}
    </div>`;
  };

  // ---------- crew: clock ----------
  V.clock = (ctx) => {
    const { state, ui, now } = ctx, me = T.emp(state.me), today = dayKey(now);
    const ws = dayKey(T.weekStartOf(new Date(now), state.settings.weekStart));
    const week = T.entriesInRange(ws, dayKey(addDays(fromKey(ws), 6)), now).filter((e) => e.empId === me.id);
    const open = ctx.openEntry, site = open ? T.siteById(open.siteId) : null;
    const last = week.filter((e) => e.day === today).slice(-1)[0];
    const weekTotal = week.reduce((s, e) => s + T.hundredths(e, now), 0);
    const geo = ui.geoError ? `<div class="alert" role="alert"><strong>${esc(ui.geoError.title)}</strong><p>${esc(ui.geoError.body)}</p>
        <button class="btn" data-action="new-request" data-day="${today}">Send a note to the office instead</button></div>` : '';
    const status = open
      ? `<div class="status is-on"><p class="state"><i class="dot live"></i>On the clock</p><p class="big num" data-since="${open.in.t}">${fmtHM((now - open.in.t) / T.MIN)}</p>
         <p class="state-sub">Since ${fmtTime(open.in.t)}${site ? ` at ${esc(site.name)}` : ''}</p><p class="state-sub">${locPill(open.in, site)}</p></div>`
      : `<div class="status"><p class="state">Clocked out</p><p class="big num" data-clock>${fmtTime(now)}</p>
         <p class="state-sub"><span class="num">${fmtDec(weekTotal)}</span> paid hours this pay week${last && last.out ? ` · last out ${fmtTime(last.out.t)} today` : ''}</p></div>`;
    const siteField = open ? '' : `<label class="field"><span class="lbl">Job site</span><select data-change="site-choice">
        <option value="">Nearest to me</option>${T.sites().map((s) => `<option value="${s.id}" ${ui.siteChoice === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`;
    let lastCard = '';
    const shown = open || last;
    if (shown) {
      const s = T.siteById(shown.siteId), p = shown.out || shown.in, st = T.punchStatus(p, s);
      lastCard = `<section class="card"><div class="card-head"><h2>Your last punch</h2><span class="muted num">${fmtTime(p.t)}</span></div>
        ${st === 'none' ? '<p class="empty">This time was added by the office and has no location.</p>' : `${where([{ dx: p.dx, dy: p.dy, off: st === 'off', me: true, label: 'You, ' + fmtDist(p.dist) + ' from the site' }], s)}
        <dl class="kv"><div><dt>Job site</dt><dd>${esc(s ? s.name : '–')}</dd></div><div><dt>Distance from site</dt><dd class="num">${fmtDist(p.dist)}</dd></div><div><dt>GPS accuracy</dt><dd class="num">within ${fmtDist(p.acc)}</dd></div></dl>`}</section>`;
    }
    return `<header class="title-row"><div><h1 class="with-av">${avatar(me)}Clock</h1><p class="sub">${esc(me.name)} · ${fmtDay(now, true)}</p></div></header>
      <div class="crew-grid">
        <section class="card clock-card" aria-live="polite">${status}${siteField}
          <label class="field"><span class="lbl">Note for the office (optional)</span><textarea data-input="note" rows="2" placeholder="Anything the office should know about this punch">${esc(ui.note || '')}</textarea></label>
          ${geo}
          <button class="btn primary xl" data-action="punch" ${ui.punching ? 'disabled' : ''}>${ui.punching ? 'Getting your location…' : open ? 'Clock out' : 'Clock in'}</button>
          <p class="fine">Your location is recorded when you clock in and when you clock out. It is not tracked in between or off the clock.</p>
        </section>
        ${lastCard}
        <section class="card"><div class="card-head"><h2>This pay week</h2><a class="link" href="#/hours">All my hours</a></div>
          <dl class="kv">${Array.from({ length: 7 }, (_, i) => dayKey(addDays(fromKey(ws), i))).filter((k) => k <= today).map((k) => { const es = week.filter((e) => e.day === k); return `<div><dt>${fmtDay(fromKey(k))}</dt><dd class="num">${es.length ? fmtDec(es.reduce((s, e) => s + T.hundredths(e, now), 0)) : '<span class="dash">–</span>'}</dd></div>`; }).join('')}
            <div class="sum"><dt>Paid hours so far</dt><dd class="num">${fmtDec(weekTotal)}</dd></div></dl></section>
      </div>`;
  };

  // ---------- crew: my hours ----------
  V.hours = (ctx) => {
    const { state, ui, now } = ctx, me = T.emp(state.me);
    const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(fromKey(ui.week), i)));
    const list = T.entriesInRange(days[0], days[6], now).filter((e) => e.empId === me.id);
    const total = list.reduce((s, e) => s + T.hundredths(e, now), 0);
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
    return `<header class="title-row"><div><h1>My hours</h1><p class="sub">${esc(me.name)} · <span class="num">${fmtDec(total)}</span> paid hours this pay week</p></div>${weekNav(ui)}</header>
      <section class="card flush"><ul class="rows">${rows || '<li class="empty">Nothing in this week yet.</li>'}
        <li class="row hrow total"><span class="c-day">Total</span><span class="c-meta muted">${state.settings.lunchMin}-minute unpaid lunch taken off shifts of ${state.settings.lunchAfterH} hours or more</span><span class="c-hrs num">${fmtDec(total)}</span><span class="c-act"></span></li></ul></section>`;
  };

  function describeReq(q, e) {
    const wasIn = e && e.edited && e.edited.reqId === q.id ? e.edited.was.in : e ? e.in.t : null;
    const wasOut = e && e.edited && e.edited.reqId === q.id ? e.edited.was.out : e && e.out ? e.out.t : null;
    const parts = [];
    if (q.propIn != null) parts.push(wasIn ? `Clock in ${fmtTime(wasIn)} → ${fmtTime(q.propIn)}` : `Clock in at ${fmtTime(q.propIn)}`);
    if (q.propOut != null) parts.push(wasOut ? `Clock out ${fmtTime(wasOut)} → ${fmtTime(q.propOut)}` : `Clock out at ${fmtTime(q.propOut)} (none recorded)`);
    return parts.join(' · ') || 'Note only';
  }
  const statusPill = (s) => `<span class="pill ${s === 'approved' ? 'pos' : s === 'denied' ? 'neg' : 'warn'}">${s === 'pending' ? 'Waiting on the office' : s === 'approved' ? 'Approved' : 'Denied'}</span>`;

  function reqRows(ctx, list, office) {
    const { now } = ctx;
    if (!list.length) return '<li class="empty">No requests here.</li>';
    const days = list.map((q) => q.day).sort();
    const entries = T.entriesInRange(days[0], days[days.length - 1], now);
    return list.map((q) => {
      const e = entries.find((x) => x.id === q.entryId) || entries.find((x) => x.empId === q.empId && x.day === q.day);
      const act = office && q.status === 'pending'
        ? `<span class="c-act"><button class="btn sm" data-action="decide" data-id="${q.id}" data-status="denied">Deny</button><button class="btn sm primary" data-action="decide" data-id="${q.id}" data-status="approved">Approve</button></span>`
        : `<span class="c-act">${office ? statusPill(q.status).replace('Waiting on the office', 'Pending') : statusPill(q.status)}</span>`;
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

  // ---------- office: today ----------
  V.today = (ctx) => {
    const { ui, now } = ctx, k = ui.day, isToday = k === dayKey(now);
    const entries = T.entriesInRange(k, k, now);
    const open = entries.filter((e) => T.isOpen(e, now)), flagged = entries.filter((e) => T.entryFlags(e, now).length);
    const off = entries.reduce((s, e) => s + ['in', 'out'].filter((w) => T.punchStatus(e[w], T.siteById(e.siteId)) === 'off').length, 0);
    const hours = entries.reduce((s, e) => s + T.hundredths(e, now), 0);
    const worked = new Set(entries.map((e) => e.empId)).size;
    const pend = ctx.pendingList;
    const tab = ui.todayTab, shown = tab === 'open' ? open : tab === 'flag' ? flagged : entries;
    const finding = !entries.length ? 'No one has clocked in.' : [
      isToday ? `${open.length} of ${T.PEOPLE.length} on the clock right now` : `${worked} of ${T.PEOPLE.length} worked`,
      off ? `${off} punch${off === 1 ? '' : 'es'} off site` : 'every punch on site',
      pend.length ? `${pend.length} request${pend.length === 1 ? '' : 's'} waiting on you` : 'no requests waiting',
    ].join(' · ');
    const rows = shown.map((e) => {
      const p = T.emp(e.empId), s = T.siteById(e.siteId), miss = T.isMissing(e, now);
      const outCell = e.out ? fmtTime(e.out.t) : miss ? '<span class="pill neg">No clock out</span>' : '<span class="muted">on the clock</span>';
      const worst = T.punchStatus(e.out, s) === 'off' ? e.out : e.in;
      return `<li class="row prow"><a class="c-who has-av" href="#/timesheets/${p.id}">${avatar(p)}<strong>${esc(p.name)}</strong><span class="muted">${p.role}</span></a>
        <span class="c-site">${esc(s ? s.name : 'Added by the office')}</span><span class="c-in num">${fmtTime(e.in.t)}</span><span class="c-out num">${outCell}</span>
        <span class="c-meta muted"><span class="num">${fmtTime(e.in.t)} – ${e.out ? fmtTime(e.out.t) : miss ? 'no clock out' : 'now'}</span> · ${esc(s ? s.name : 'Added by the office')}</span>
        <span class="c-hrs num">${miss ? '<span class="dash">–</span>' : fmtDec(T.hundredths(e, now))}</span><span class="c-loc">${locPill(worst, s)}</span></li>`;
    }).join('');
    // signature element: where the day's punches landed relative to the chosen job site
    const siteId = ui.plotSite && entries.some((e) => e.siteId === ui.plotSite) ? ui.plotSite : (entries.find((e) => e.siteId) || {}).siteId;
    const site = T.siteById(siteId), pts = [];
    for (const e of entries.filter((x) => x.siteId === siteId)) for (const w of ['in', 'out']) {
      const st = T.punchStatus(e[w], site);
      if (st === 'on' || st === 'off') pts.push({ dx: e[w].dx, dy: e[w].dy, off: st === 'off', label: `${T.emp(e.empId).name}, clock ${w} ${fmtTime(e[w].t)}, ${fmtDist(e[w].dist)} from the site` });
    }
    const usedSites = T.sites().filter((s) => entries.some((e) => e.siteId === s.id));
    const plotCard = site ? `<section class="card"><div class="card-head"><h2>Where they clocked</h2>
        <select data-change="plot-site" aria-label="Job site">${usedSites.map((s) => `<option value="${s.id}" ${s.id === siteId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        ${where(pts, site)}${plotLegend(pts.filter((p) => !p.off).length, pts.filter((p) => p.off).length)}
        <p class="fine">The shaded circle is the job site (${fmtDist(T.radiusM(site))} around it). Each dot is one clock in or out, placed where the phone was.</p></section>` : '';
    const reqCard = `<section class="card flush"><div class="card-head pad"><h2>Waiting on you</h2><a class="link" href="#/requests">View all</a></div>
        <ul class="rows compact">${pend.length ? reqRows(ctx, pend.slice(0, 3), true) : '<li class="empty">No requests are waiting.</li>'}</ul></section>`;
    return `<header class="title-row"><div><h1>${isToday ? 'Today' : fmtDay(fromKey(k), true)}</h1><p class="sub">${finding}</p></div>
        <div class="title-actions"><div class="stepper" role="group" aria-label="Day"><button class="btn icon" data-action="day" data-step="-1" aria-label="Previous day">‹</button><span class="num">${fmtDay(fromKey(k))}</span><button class="btn icon" data-action="day" data-step="1" aria-label="Next day" ${isToday ? 'disabled' : ''}>›</button></div>
</div></header>
      ${pend.length ? `<a class="summary-link" href="#/requests"><span>${pend.length} request${pend.length === 1 ? '' : 's'} waiting on you</span><span>Review</span></a>` : ''}
      <div class="board">
        <div class="main-col">
          <section class="card kpis"><div><p class="lbl">${isToday ? 'On the clock now' : 'Worked'}</p><p class="kpi num">${isToday ? open.length : worked} <span class="unit">of ${T.PEOPLE.length}</span></p></div>
            <div><p class="lbl">Paid hours ${isToday ? 'so far' : ''}</p><p class="kpi num">${fmtDec(hours)}</p></div>
            <div><p class="lbl">Punches off site</p><p class="kpi num${off ? ' neg' : ''}">${off}</p></div>
            <div><p class="lbl">No punch ${isToday ? 'yet' : ''}</p><p class="kpi num">${T.PEOPLE.length - worked}</p></div></section>
          <section class="card flush">
            <div class="tabs" role="tablist">${[['all', 'Everyone', entries.length], ['open', 'On the clock', open.length], ['flag', 'Needs a look', flagged.length]].map(([id, l, n]) => `<button role="tab" aria-selected="${tab === id}" data-action="today-tab" data-tab="${id}">${l} <span class="muted num">${n}</span></button>`).join('')}
              <span class="stamp">Updated ${fmtTime(now)} <button class="link" data-action="refresh">Refresh</button></span></div>
            <ul class="rows"><li class="row prow head"><span class="c-who">Name</span><span class="c-site">Job site</span><span class="c-in num">In</span><span class="c-out num">Out</span><span class="c-hrs num">Hours</span><span class="c-loc">Location</span></li>
            ${rows || `<li class="empty">${tab === 'flag' ? 'Nothing needs a look.' : tab === 'open' ? 'Nobody is on the clock.' : 'No punches on this day.'}</li>`}</ul>
          </section>
        </div>
        <div class="rail">${plotCard}${reqCard}</div>
      </div>`;
  };

  // ---------- office: timesheets ----------
  V.timesheets = (ctx) => {
    const { ui, now, state } = ctx, w = T.weekSummary(ui.week, now), daily = ui.tsView === 'daily';
    const names = w.days.map((k) => fromKey(k).toLocaleDateString('en-US', { weekday: 'short' }));
    const cell = (v, workedFlag) => (v ? fmtDec(v) : workedFlag ? '0.00' : '<span class="dash">–</span>');
    let body;
    if (!daily) {
      body = `<div class="table-wrap"><table class="grid"><thead><tr><th>Name</th>${names.map((n, i) => `<th class="num">${n}<span class="muted"> ${fromKey(w.days[i]).getDate()}</span></th>`).join('')}<th class="num">Total</th><th class="num">Regular</th><th class="num">Overtime</th><th class="num">Flags</th></tr></thead>
        <tbody>${w.rows.map((r) => `<tr><th scope="row"><a href="#/timesheets/${r.emp.id}">${esc(r.emp.name)}</a></th>${r.byDay.map((v, i) => `<td class="num">${cell(v, r.worked[i])}</td>`).join('')}<td class="num strong">${fmtDec(r.total)}</td><td class="num">${fmtDec(r.reg)}</td><td class="num${r.ot ? ' strong' : ''}">${r.ot ? fmtDec(r.ot) : '<span class="dash">–</span>'}</td><td class="num">${r.flags ? `<span class="pill neg">${r.flags}</span>` : '<span class="dash">–</span>'}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Total</th>${w.totals.byDay.map((v) => `<td class="num">${fmtDec(v)}</td>`).join('')}<td class="num strong">${fmtDec(w.totals.total)}</td><td class="num">${fmtDec(w.totals.reg)}</td><td class="num">${fmtDec(w.totals.ot)}</td><td class="num">${w.totals.flags}</td></tr></tfoot></table></div>
        <ul class="rows only-phone">${w.rows.map((r) => `<li class="row"><a class="c-who has-av" href="#/timesheets/${r.emp.id}">${avatar(r.emp)}<strong>${esc(r.emp.name)}</strong><span class="muted num">Regular ${fmtDec(r.reg)} · Overtime ${fmtDec(r.ot)}${r.flags ? ` · ${r.flags} flag${r.flags === 1 ? '' : 's'}` : ''}</span></a><span class="c-hrs num strong">${fmtDec(r.total)}</span></li>`).join('')}
          <li class="row total"><span class="c-who"><strong>Total</strong><span class="muted num">Regular ${fmtDec(w.totals.reg)} · Overtime ${fmtDec(w.totals.ot)}</span></span><span class="c-hrs num strong">${fmtDec(w.totals.total)}</span></li></ul>`;
    } else {
      const k = w.days.includes(ui.tsDay) ? ui.tsDay : w.days.filter((d) => d <= dayKey(now)).slice(-1)[0] || w.days[0];
      const es = w.entries.filter((e) => e.day === k);
      body = `<div class="daytabs" role="tablist">${w.days.map((d, i) => `<button role="tab" aria-selected="${d === k}" data-action="ts-day" data-day="${d}">${names[i]} ${fromKey(d).getDate()}</button>`).join('')}</div>
        <ul class="rows"><li class="row prow head"><span class="c-who">Name</span><span class="c-site">Job site</span><span class="c-in num">In</span><span class="c-out num">Out</span><span class="c-hrs num">Hours</span><span class="c-loc">Location</span></li>
        ${es.map((e) => { const p = T.emp(e.empId), s = T.siteById(e.siteId), miss = T.isMissing(e, now); const worst = T.punchStatus(e.out, s) === 'off' ? e.out : e.in;
          return `<li class="row prow"><a class="c-who has-av" href="#/timesheets/${p.id}">${avatar(p)}<strong>${esc(p.name)}</strong><span class="muted">${e.note ? '“' + esc(e.note) + '”' : p.role}</span></a><span class="c-site">${esc(s ? s.name : 'Added by the office')}</span><span class="c-in num">${fmtTime(e.in.t)}</span><span class="c-out num">${e.out ? fmtTime(e.out.t) : miss ? '<span class="pill neg">No clock out</span>' : '<span class="muted">on the clock</span>'}</span>
            <span class="c-meta muted"><span class="num">${fmtTime(e.in.t)} – ${e.out ? fmtTime(e.out.t) : miss ? 'no clock out' : 'now'}</span> · ${esc(s ? s.name : 'Added by the office')}</span><span class="c-hrs num">${miss ? '<span class="dash">–</span>' : fmtDec(T.hundredths(e, now))}</span><span class="c-loc">${locPill(worst, s)}</span></li>`; }).join('') || '<li class="empty">No punches on this day.</li>'}</ul>`;
    }
    const open = ctx.pendingList.filter((q) => q.day >= w.days[0] && q.day <= w.days[6]).length;
    return `<header class="title-row"><div><h1>Timesheets</h1><p class="sub"><span class="num">${fmtDec(w.totals.total)}</span> paid hours · <span class="num">${fmtDec(w.totals.ot)}</span> overtime (over ${state.settings.otAfter} h) · ${w.totals.flags} flag${w.totals.flags === 1 ? '' : 's'}${open ? ` · ${open} open request${open === 1 ? '' : 's'} in this week` : ''}</p></div>
        <div class="title-actions">${weekNav(ui)}<div class="seg" role="group" aria-label="View"><button data-action="ts-view" data-view="weekly" aria-pressed="${!daily}">Weekly</button><button data-action="ts-view" data-view="daily" aria-pressed="${daily}">Daily</button></div>
        <button class="btn" data-action="export">Export CSV</button></div></header>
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
        ${punchLine('In', e.in, s)}${punchLine('Out', e.out, s, miss ? '' : '<span class="muted">on the clock</span>')}
        ${e.note ? `<p class="note"><span class="lbl">Note</span> “${esc(e.note)}”</p>` : ''}
        ${e.edited ? `<p class="note"><span class="lbl">Adjusted</span> ${e.edited.was.in && e.edited.was.in !== e.in.t ? `In was ${fmtTime(e.edited.was.in)}. ` : ''}${e.edited.was.out && e.out && e.edited.was.out !== e.out.t ? `Out was ${fmtTime(e.edited.was.out)}. ` : ''}${!e.edited.was.out && e.out ? 'No clock out was recorded. ' : ''}Approved request: “${esc(e.edited.why)}”</p>` : ''}</li>`;
    }).join('');
    return `<header class="title-row"><div><p class="crumb"><a href="#/timesheets">Timesheets</a> /</p><h1 class="with-av">${avatar(p)}${esc(p.name)}</h1><p class="sub">${p.role} · <span class="num">${fmtDec(r.total)}</span> paid hours · <span class="num">${fmtDec(r.reg)}</span> regular · <span class="num">${fmtDec(r.ot)}</span> overtime</p></div>
        <div class="title-actions">${weekNav(ui)}</div></header>
      <div class="board"><ul class="day-list">${cards || '<li class="empty card">No punches in this pay week.</li>'}</ul>
        <section class="card"><div class="card-head"><h2>This pay week</h2></div>
          <dl class="kv">${w.days.map((k, i) => `<div><dt>${fmtDay(fromKey(k))}</dt><dd class="num">${r.byDay[i] ? fmtDec(r.byDay[i]) : r.worked[i] ? '0.00' : '<span class="dash">–</span>'}</dd></div>`).join('')}
            <div><dt>Regular</dt><dd class="num">${fmtDec(r.reg)}</dd></div><div><dt>Overtime</dt><dd class="num">${fmtDec(r.ot)}</dd></div>
            <div class="sum"><dt>Total paid hours</dt><dd class="num">${fmtDec(r.total)}</dd></div></dl>
          <p class="fine">${r.flags ? `${r.flags} flag${r.flags === 1 ? '' : 's'} this week. A day with no clock out pays nothing until it is fixed.` : 'No flags this week.'}</p></section></div>`;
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
    const week = T.entriesInRange(ws, dayKey(now), now);
    return `<header class="title-row"><div><h1>Job sites</h1><p class="sub">A punch counts as on site within the site's radius. ${state.anchor ? '' : 'The sample sites get placed around this device the first time it clocks in.'}</p></div>
        <button class="btn primary" data-action="add-site" ${ui.punching ? 'disabled' : ''}>${ui.punching ? 'Getting your location…' : 'Add a site where I am'}</button></header>
      ${ui.geoError ? `<div class="alert" role="alert"><strong>${esc(ui.geoError.title)}</strong><p>${esc(ui.geoError.body)}</p></div>` : ''}
      <section class="card flush narrow"><ul class="rows"><li class="row srow head"><span>Site</span><span class="num">Radius</span><span class="num">Punches this week</span></li>
        ${T.sites().map((s) => { const ll = T.siteLatLng(s); const n = week.filter((e) => e.siteId === s.id).reduce((c, e) => c + 1 + (e.out ? 1 : 0), 0);
          return `<li class="row srow"><span class="c-who"><strong>${esc(s.name)}</strong><span class="muted num">${ll ? `${ll.lat.toFixed(4)}, ${ll.lng.toFixed(4)}` : 'Not placed yet'}</span></span><span class="num">${fmtDist(T.radiusM(s))}</span><span class="num">${n}</span></li>`; }).join('')}</ul></section>`;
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

  V.describeReq = describeReq;
  V.plot = plot;
})();
