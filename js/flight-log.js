// FlightLog: list of saved flights, newest first. Mounted inside Settings.
const FlightLog = (() => {
  const U = () => Settings.units();
  const dur = ms => { const s = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const when = ts => new Date(ts).toLocaleString('en-US',
    { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const dist = m => { const v = Number.isFinite(m) ? m : 0; return v >= 1000 ? `${(v / 1000).toFixed(2)} km` : `${Math.round(v)} m`; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let el = {}, onChange = () => {}, show = 'all';
  // A real aircraft: over the radio, the tracker, or its own flight recorder. (The Sim saves as quad/plane too, marked.)
  const isReal = s => ['quad', 'plane', 'tracker'].includes(s.source) && !s.sim && !/\(sim\)$/i.test(s.aircraft || '');
  const long = ms => { const min = Math.round(ms / 60000); return min < 1 ? `${Math.round(ms / 1000)} s` : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`; };
  // What the real aircraft have done so far, and a filter when there is something to filter.
  function totals(list, sums, u) {
    let top = document.getElementById('logTotals');
    if (!top) { top = document.createElement('div'); top.id = 'logTotals'; el.list.before(top); }
    const real = list.filter(isReal), once = real.filter(s => !Sessions.isCopy(s, real));
    top.hidden = !real.length; if (!real.length) { show = 'all'; top.textContent = ''; return; }
    if (real.length === list.length) show = 'all';
    let ms = 0, far = 0, high = 0; for (const s of once) { const m = sums.get(s); ms += m.duration; far = Math.max(far, m.maxDist); high = Math.max(high, m.maxAlt); }
    top.innerHTML = `<div class="log-kpis"><div><small>Real flights</small><b>${once.length}</b></div><div><small>Recorded time</small><b>${long(ms)}</b></div><div><small>Farthest</small><b>${dist(far)}</b></div><div><small>Highest</small><b>${Math.round(u.alt(high))} ${u.altShort}</b></div></div>`
      + (real.length < list.length ? `<div class="seg" role="group" aria-label="Which flights">${[['all', 'All'], ['real', 'Real aircraft'], ['sim', 'Simulator and phone']].map(([k, t]) => `<button type="button" class="seg-btn" data-show="${k}" aria-pressed="${k === show}">${t}</button>`).join('')}</div>` : '');
    top.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { show = b.dataset.show; render(); });
  }

  async function render() {
    const u = U();
    let list;
    try { list = await Sessions.all(); }
    catch (e) { el.list.innerHTML = ''; el.empty.hidden = false; const h2 = el.empty.querySelector('h2'); if (h2) h2.textContent = `Can't open flight storage: ${e.message}`; return; }
    el.count.textContent = list.length ? `${list.length} flight${list.length > 1 ? 's' : ''}` : '';
    el.empty.hidden = list.length > 0;
    const sums = new Map(list.map(s => [s, Sessions.summary(s)]));
    totals(list, sums, u);
    el.list.innerHTML = list.filter(s => show === 'all' || isReal(s) === (show === 'real')).map(s => {
      const m = sums.get(s);
      return `
        <article class="session">
          <div class="s-top">
            <div>
              <div class="s-when">${esc(when(s.start))}</div>
              <div class="s-meta">${esc(s.aircraft || 'Aircraft')} · ${s.bb ? 'flight recorder' : esc(s.source || '')}${s.pack ? ` · battery ${esc(s.pack)}` : ''}</div>
            </div>
            <div class="s-dur">${dur(m.duration)}</div>
          </div>
          <div class="s-stats">
            <div><small>Max alt</small><b>${Math.round(u.alt(m.maxAlt))}<i>${u.altShort}</i></b></div>
            <div><small>Max speed</small><b>${Math.round(u.speed(m.maxSpd))}<i>${u.speedShort}</i></b></div>
            <div><small>Max range</small><b>${dist(m.maxDist)}</b></div>
            <div><small>Battery</small><b>${m.batteryUsed == null ? '--' : Math.round(m.batteryUsed) + '<i>%</i>'}</b></div>
          </div>
          <div class="s-actions">
            <a class="btn primary" href="session.html?id=${encodeURIComponent(s.id)}">Open</a>
            <button class="btn" type="button" data-del="${esc(s.id)}" data-when="${esc(when(s.start))}">Delete</button>
          </div>
        </article>`;
    }).join('');
    onChange(list.length);
  }

  function mount({ list, empty, count, sample, progress, changed }) {
    el = { list, empty, count };
    if (changed) onChange = changed;
    list.addEventListener('click', async e => {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      const ok = await UI.confirm({ title: 'Delete this flight?',
        message: `${b.dataset.when}. This cannot be undone. Export first if you want a backup.`, confirmText: 'Delete', danger: true });
      if (!ok) return;
      try { await Sessions.remove(b.dataset.del); UI.toast('Flight deleted'); render(); }
      catch (err) { UI.toast(`Could not delete flight: ${err.message}`); }
    });
    if (progress) progress.onclick = () => FlightProgress.open(progress, isReal).catch(e => UI.toast(`Could not read the flights: ${e.message}`));
    if (sample) sample.onclick = async () => {
      try { await Sessions.generateSample(); UI.toast('Sample flight added'); render(); }
      catch (err) { UI.toast(`Could not add sample flight: ${err.message}`); }
    };
    return render();
  }

  return { mount, render };
})();
