/* JAT Time Clock — routing, actions, location, dialogs. */
(() => {
  'use strict';
  const T = window.TC, V = T.views, { esc, dayKey, fromKey, addDays, fmtTime, fmtDist, fmtDec } = T;
  const app = document.getElementById('app');
  let state = T.load();
  const ROLE_OF = { clock: 'crew', hours: 'crew', 'my-requests': 'crew', today: 'office', timesheets: 'office', person: 'office', requests: 'office', sites: 'office', settings: 'office' };
  const HOME = { crew: 'clock', office: 'today' };
  if (!state.role) state.role = window.innerWidth < 760 ? 'crew' : 'office';

  const thisWeek = () => dayKey(T.weekStartOf(new Date(), state.settings.weekStart));
  function latestDayWithPunches() {
    const now = Date.now();
    for (let i = 0; i < 10; i++) { const k = dayKey(addDays(new Date(now), -i)); if (T.entriesInRange(k, k, now).length) return k; }
    return dayKey(now);
  }
  const ui = { route: null, person: null, week: thisWeek(), day: latestDayWithPunches(), tsView: 'weekly', tsDay: null, todayTab: 'all', reqTab: 'pending', plotSite: null, siteChoice: '', note: '', punching: false, geoError: null, menu: false };

  function openEntry(now) {
    const list = T.entriesInRange(dayKey(addDays(new Date(now), -2)), dayKey(now), now);
    return list.filter((e) => e.empId === state.me && T.isOpen(e, now)).slice(-1)[0] || null;
  }

  // ---------- maps ----------
  // Leaflet draws the job-site circles and the punch pins. The dark street map under them comes from OpenFreeMap
  // (free, no key) through MapLibre, loaded only when a map is on screen. With no signal the circles and pins still draw.
  const maps = [];
  const DEBUG = /[?&]debug=1/.test(location.search);
  const GL_STYLE = new URL('map-style.json?v=8', document.baseURI).href; // our own dark style over OpenFreeMap's free vector tiles
  let glReady = null;
  function loadGL() {
    if (glReady) return glReady;
    const add = (src) => new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = rej; document.head.appendChild(el); });
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/maplibre/maplibre-gl.css'; document.head.appendChild(css);
    glReady = add('vendor/maplibre/maplibre-gl.js').then(() => add('vendor/maplibre/leaflet-maplibre-gl.js'));
    return glReady;
  }
  function drawMaps() {
    if (!window.L) return;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    app.querySelectorAll('[data-map]').forEach((el) => {
      const d = JSON.parse(el.dataset.map), touch = window.matchMedia('(pointer: coarse)').matches, all = d.mode === 'all';
      const map = L.map(el, { zoomControl: !touch, scrollWheelZoom: false, dragging: !touch, zoomSnap: 0.25 });
      map.attributionControl.setPrefix(false).addAttribution('<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>');
      const pins = all ? d.pts.filter((p) => p.off) : d.pts;
      let bounds = null;
      d.sites.forEach((s) => { const b = L.latLng(s.lat, s.lng).toBounds(s.r * 2.6); bounds = bounds ? bounds.extend(b) : b; });
      pins.forEach((p) => { bounds = bounds.extend([p.lat, p.lng]); });
      map.fitBounds(bounds.pad(all ? 0.3 : 0.12), { maxZoom: 18, animate: false });
      // place each site label where it does not cover another label or another site's dot
      const placed = [], dots = d.sites.map((s) => map.latLngToContainerPoint([s.lat, s.lng]));
      const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
      d.sites.forEach((s, i) => {
        L.circle([s.lat, s.lng], { radius: s.r, color: accent, weight: 1.5, fillColor: accent, fillOpacity: 0.14, interactive: false }).addTo(map);
        if (!all) return;
        const pt = dots[i], w = Math.max(s.name.length * 7.2, 96) + 22, h = 44;
        const options = { above: { x0: pt.x - w / 2, y0: pt.y - h - 12 }, below: { x0: pt.x - w / 2, y0: pt.y + 12 }, right: { x0: pt.x + 14, y0: pt.y - h / 2 }, left: { x0: pt.x - w - 14, y0: pt.y - h / 2 } };
        let side = 'above';
        for (const k of ['above', 'below', 'right', 'left']) {
          const r = Object.assign(options[k], { x1: options[k].x0 + w, y1: options[k].y0 + h });
          const clash = placed.some((q) => hit(r, q)) || dots.some((q, j) => j !== i && hit(r, { x0: q.x - 8, y0: q.y - 8, x1: q.x + 8, y1: q.y + 8 }));
          if (!clash) { side = k; break; }
        }
        placed.push(Object.assign(options[side], { x1: options[side].x0 + w, y1: options[side].y0 + h }));
        L.marker([s.lat, s.lng], { keyboard: false, interactive: false, icon: L.divIcon({ className: 'site-chip-wrap', iconSize: [0, 0],
          html: `<i class="site-dot"></i><span class="site-chip ${side}"><b>${esc(s.name)}</b><span>${s.on} on site${s.off ? ` · <em>${s.off} off site</em>` : ''}</span></span>` }) }).addTo(map);
      });
      pins.slice().sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0)).forEach((p) => {
        L.marker([p.lat, p.lng], { keyboard: false, icon: L.divIcon({ className: 'pin-wrap', iconSize: [30, 30], iconAnchor: [15, 15], html: `<span class="pin${p.off ? ' is-off' : ''}" style="--h:${Number(p.h)}">${esc(p.ini)}</span>` }) }).bindTooltip(p.label).addTo(map);
      });
      maps.push(map);
      loadGL().then(() => {
        if (!maps.includes(map) || !L.maplibreGL) return;
        const gl = L.maplibreGL({ style: GL_STYLE }).addTo(map);
        if (DEBUG) { // open the app with ?debug=1 to see map problems on screen
          const m = gl.getMaplibreMap(), log = [];
          const say = (t) => { log.push(t); toastEl.textContent = log.slice(-4).join(' | '); toastEl.classList.add('is-on'); };
          m.on('error', (e) => say('map error: ' + ((e.error && e.error.message) || e.type)));
          m.on('idle', () => say(`idle z${m.getZoom().toFixed(1)} @${m.getCenter().lat.toFixed(3)},${m.getCenter().lng.toFixed(3)} tiles ${m.areTilesLoaded()} features ${m.queryRenderedFeatures().length}`));
        }
      }).catch((err) => { if (DEBUG) toast('map library failed: ' + err); });
    });
  }

  // ---------- render ----------
  function focusKey(el) {
    if (!el || el === document.body || !app.contains(el)) return null;
    const attrs = Array.from(el.attributes).filter((a) => a.name.startsWith('data-') || a.name === 'href').map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
    return attrs ? el.tagName.toLowerCase() + attrs : null;
  }
  function render(opts) {
    const now = Date.now(), key = focusKey(document.activeElement);
    const pendingList = state.role === 'office' ? T.recentRequests(now).filter((q) => q.status === 'pending') : [];
    const ctx = { state, ui, now, pendingList, pending: pendingList.length, openEntry: state.role === 'crew' ? openEntry(now) : null };
    maps.splice(0).forEach((m) => m.remove());
    app.innerHTML = V.shell(ctx, V[ui.route](ctx));
    drawMaps();
    document.title = `${document.querySelector('h1') ? document.querySelector('h1').textContent + ' · ' : ''}JAT Time Clock`;
    if (opts && opts.top) { window.scrollTo(0, 0); const m = document.getElementById('main'); m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: true }); }
    else if (key) { const el = app.querySelector(key); if (el) el.focus({ preventScroll: true }); }
  }

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    let r = parts[0] || HOME[state.role];
    if (r === 'timesheets' && parts[1]) { r = 'person'; ui.person = parts[1]; }
    if (!ROLE_OF[r]) r = HOME[state.role];
    if (ROLE_OF[r] !== state.role) { state.role = ROLE_OF[r]; T.save(); }
    ui.route = r; ui.menu = false; ui.geoError = null;
    render({ top: true });
  }

  // ---------- toast ----------
  const toastEl = document.getElementById('toast');
  let toastTimer;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('is-on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 4500); }

  // ---------- dialog ----------
  const dlg = document.getElementById('dlg');
  function openDialog(html, onSubmit) {
    dlg.innerHTML = `<form method="dialog">${html}</form>`;
    dlg.querySelector('form').addEventListener('submit', (ev) => {
      const btn = ev.submitter;
      if (!btn || btn.value !== 'ok') return;
      const data = Object.fromEntries(new FormData(ev.target).entries());
      if (onSubmit(data) === false) ev.preventDefault();
    });
    dlg.showModal();
  }

  // ---------- location ----------
  function getFix() {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) return reject({ code: 0 });
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
  }
  function geoMessage(err) {
    if (err.code === 1) return { title: 'Location is turned off for this app', body: 'Clocking in and out needs your location. Open your phone settings, allow location for this app, then press the button again.' };
    if (err.code === 0) return { title: "This device can't share a location", body: 'Clocking in needs a phone or browser with location. Send the office a note and they can add your time.' };
    return { title: "Couldn't get your location", body: 'Step outside or away from metal walls, wait a few seconds, then press the button again.' };
  }
  async function withFix(fn) {
    ui.punching = true; ui.geoError = null; render();
    let pos;
    try { pos = await getFix(); } catch (err) { ui.punching = false; ui.geoTries = (ui.geoTries || 0) + 1; ui.geoError = geoMessage(err); render(); return; }
    ui.punching = false; ui.geoTries = 0;
    const here = { lat: pos.coords.latitude, lng: pos.coords.longitude }, acc = Math.max(1, Math.round(pos.coords.accuracy || 1));
    fn(here, acc);
    if (!T.save()) toast('Could not save on this device. Storage may be full or blocked.');
    render();
  }

  function askConsent(then) {
    openDialog(`<h2>Location at clock in and out</h2>
      <p>${esc(state.settings.company)} uses this app as its time clock. When you clock in and when you clock out, the app records where your phone is and how accurate that reading is, and shows it to the office with your timesheet.</p>
      <p>It does not track you between punches, on breaks or off the clock.</p>
      <p>If your phone will not share its location you cannot punch here. You can send the office a note instead.</p>
      <div class="dlg-actions"><button class="btn" value="cancel">Not now</button><button class="btn primary" value="ok">I understand, continue</button></div>`,
    () => { state.consent[state.me] = Date.now(); T.save(); setTimeout(then, 0); });
  }

  function punch() {
    if (!state.consent[state.me]) return askConsent(punch);
    withFix((here, acc) => {
      const t = Date.now(), open = openEntry(t), note = (ui.note || '').trim();
      if (open) {
        const site = T.siteById(open.siteId), ll = T.siteLatLng(site), o = ll ? T.offsetMetres(ll, here) : { dx: 0, dy: 0, dist: null };
        const p = { t, lat: here.lat, lng: here.lng, acc, dx: o.dx, dy: o.dy, dist: o.dist };
        if (open.sample) state.over[open.id] = { out: p, note };
        else { const e = state.entries.find((x) => x.id === open.id); e.out = p; if (note) e.note = [e.note, note].filter(Boolean).join(' '); }
        toast(`Clocked out at ${fmtTime(t)}${o.dist != null ? ', ' + fmtDist(o.dist) + ' from ' + site.name : ''}`);
      } else {
        const near = T.nearestSite(here);
        let site = (ui.siteChoice && T.siteById(ui.siteChoice)) || near.site;
        // the sample sites are around Canyon Lake; someone trying the demo from far away gets a site of their own to punch at
        if (!ui.siteChoice && near.dist > 40000) { site = { id: 'u' + t, name: 'Demo site near you', lat: here.lat + 0.0003, lng: here.lng + 0.0003 }; state.sitesAdded.push(site); }
        const o = T.offsetMetres(T.siteLatLng(site), here);
        state.entries.push({ id: 'r' + t, empId: state.me, siteId: site.id, day: dayKey(t), in: { t, lat: here.lat, lng: here.lng, acc, dx: o.dx, dy: o.dy, dist: o.dist }, out: null, note });
        toast(`Clocked in at ${fmtTime(t)}, ${fmtDist(o.dist)} from ${site.name}`);
      }
      ui.note = '';
    });
  }

  function newRequest(day, entryId, preset) {
    const today = dayKey(Date.now()); preset = preset || {};
    openDialog(`<h2>Request a change</h2>
      <p class="muted">The office sees this next to your timesheet and approves or denies it. Leave a time blank if it is already right.</p>
      <label class="field"><span class="lbl">Day</span><input type="date" name="day" value="${esc(day || today)}" max="${today}" required></label>
      <div class="two"><label class="field"><span class="lbl">Correct clock-in time</span><input type="time" name="tin" value="${esc(preset.tin || '')}"></label>
      <label class="field"><span class="lbl">Correct clock-out time</span><input type="time" name="tout" value="${esc(preset.tout || '')}"></label></div>
      <label class="field"><span class="lbl">What happened</span><textarea name="note" rows="3" required maxlength="400" placeholder="For example: forgot to clock out, left at 3:30">${esc(preset.note || '')}</textarea></label>
      <div class="dlg-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="ok">Send to the office</button></div>`,
    (d) => {
      const base = fromKey(d.day), ts = (v) => (v ? T.at(base, Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5))) : null);
      state.requests.push({ id: 'u' + Date.now(), empId: state.me, day: d.day, entryId: entryId || null, propIn: ts(d.tin), propOut: ts(d.tout), note: d.note.trim(), createdAt: Date.now() });
      T.save(); ui.geoError = null; ui.geoTries = 0; toast('Sent to the office'); render();
    });
  }

  function addSite() {
    withFix((here) => {
      setTimeout(() => openDialog(`<h2>Add a job site here</h2><p class="muted num">${here.lat.toFixed(5)}, ${here.lng.toFixed(5)}</p>
        <label class="field"><span class="lbl">Site name</span><input type="text" name="name" required maxlength="60" placeholder="For example: Maple St service upgrade"></label>
        <div class="dlg-actions"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="ok">Add site</button></div>`,
      (d) => { state.sitesAdded.push({ id: 'u' + Date.now(), name: d.name.trim(), lat: here.lat, lng: here.lng }); T.save(); toast('Job site added'); render(); }), 0);
    });
  }

  function exportCsv() {
    const now = Date.now(), w = T.weekSummary(ui.week, now), q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    let lines;
    if (ui.tsView === 'weekly') {
      lines = [['Employee', ...w.days, 'Total', 'Regular', 'Overtime', 'Flags'].map(q).join(',')];
      for (const r of w.rows) lines.push([q(r.emp.name), ...r.byDay.map(fmtDec), fmtDec(r.total), fmtDec(r.reg), fmtDec(r.ot), r.flags].join(','));
      lines.push([q('Total'), ...w.totals.byDay.map(fmtDec), fmtDec(w.totals.total), fmtDec(w.totals.reg), fmtDec(w.totals.ot), w.totals.flags].join(','));
    } else {
      const loc = (p, s) => { const st = T.punchStatus(p, s); return st === 'on' ? 'On site' : st === 'off' ? 'Off site' : st === 'none' ? 'No location' : ''; };
      const ft = (p) => (p && p.dist != null ? Math.round(p.dist * 3.28084) : '');
      lines = [['Employee', 'Date', 'In', 'Out', 'Paid hours', 'Job site', 'In location', 'In distance (ft)', 'Out location', 'Out distance (ft)', 'Note', 'Adjusted'].map(q).join(',')];
      for (const e of w.entries) { const s = T.siteById(e.siteId);
        lines.push([q(T.emp(e.empId).name), e.day, q(fmtTime(e.in.t)), q(e.out ? fmtTime(e.out.t) : ''), fmtDec(T.hundredths(e, now)), q(s ? s.name : ''), loc(e.in, s), ft(e.in), loc(e.out, s), ft(e.out), q(e.note), e.edited ? 'Yes' : ''].join(',')); }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }));
    a.download = `timesheet-${ui.tsView}-${ui.week}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Timesheet exported');
  }

  // ---------- events ----------
  const actions = {
    menu: () => { ui.menu = !ui.menu; },
    banner: () => { state.banner = false; T.save(); },
    role: (el) => { state.role = el.dataset.role; T.save(); location.hash = '#/' + HOME[state.role]; return false; },
    punch: () => { punch(); return false; },
    'new-request': (el) => { newRequest(el.dataset.day, el.dataset.entry); return false; },
    'add-site': () => { addSite(); return false; },
    'pick-site': () => { ui.pickSite = true; },
    'geo-note': () => { const now = Date.now(), open = openEntry(now); newRequest(dayKey(now), open ? open.id : null, { [open ? 'tout' : 'tin']: T.hhmm(now), note: 'My phone could not get a location. ' }); return false; },
    week: (el) => { const k = dayKey(addDays(fromKey(ui.week), 7 * Number(el.dataset.step))); if (k <= thisWeek()) ui.week = k; },
    day: (el) => { const k = dayKey(addDays(fromKey(ui.day), Number(el.dataset.step))); if (k <= dayKey(Date.now())) ui.day = k; ui.todayTab = 'all'; },
    'today-tab': (el) => { ui.todayTab = el.dataset.tab; },
    'req-tab': (el) => { ui.reqTab = el.dataset.tab; },
    'ts-view': (el) => { ui.tsView = el.dataset.view; },
    'ts-day': (el) => { ui.tsDay = el.dataset.day; },
    refresh: () => { toast('Up to date'); },
    decide: (el) => { state.decisions[el.dataset.id] = { status: el.dataset.status, at: Date.now() }; T.save(); toast(el.dataset.status === 'approved' ? 'Approved. The timesheet is updated.' : 'Denied. The timesheet is unchanged.'); },
    export: () => { exportCsv(); return false; },
    reset: () => {
      openDialog(`<h2>Reset this device's demo data?</h2><p>This removes the punches, requests, approvals, job sites and settings saved in this browser. It cannot be undone.</p>
        <div class="dlg-actions"><button class="btn" value="cancel">Keep everything</button><button class="btn danger" value="ok">Reset demo data</button></div>`,
      () => { state = T.reset(); state.role = 'office'; T.save(); ui.week = thisWeek(); toast('Demo data reset'); render(); });
      return false;
    },
  };
  app.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el || el.disabled) return;
    if (actions[el.dataset.action](el) !== false) render();
  });
  app.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.change === 'me') { state.me = el.value; T.save(); ui.note = ''; render(); }
    else if (el.dataset.change === 'site-choice') ui.siteChoice = el.value;
    else if (el.dataset.change === 'plot-site') { ui.plotSite = el.value; render(); }
    else if (el.dataset.setting) {
      const name = el.dataset.setting;
      state.settings[name] = name === 'company' ? (el.value.trim() || 'Northgate Electric') : Number(el.value);
      T.save(); if (name === 'weekStart') ui.week = thisWeek();
      toast('Saved'); render();
    }
  });
  app.addEventListener('input', (ev) => { if (ev.target.dataset.input === 'note') ui.note = ev.target.value; });
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && ui.menu) { ui.menu = false; render(); } });

  // running time on the clock, without redrawing the screen
  setInterval(() => { const now = Date.now(); document.querySelectorAll('[data-since]').forEach((el) => { el.textContent = T.fmtHM((now - Number(el.dataset.since)) / T.MIN); }); document.querySelectorAll('[data-clock]').forEach((el) => { el.textContent = fmtTime(now); }); document.querySelectorAll('[data-ring]').forEach((el) => { const C = 2 * Math.PI * 96; el.setAttribute('stroke-dashoffset', (C * (1 - Math.min(1, (now - Number(el.dataset.ring)) / 28800000))).toFixed(1)); }); }, 10000);

  // if something unexpected breaks, say so plainly instead of leaving a frozen screen
  window.addEventListener('error', () => toast('Something went wrong. Your saved punches are safe. Close and reopen the app.'));

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  route();
})();
