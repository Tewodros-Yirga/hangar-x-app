// FlightLog: list of saved flights, newest first. Mounted inside Settings.
const FlightLog = (() => {
  const U = () => Settings.units();
  const dur = ms => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const when = ts => new Date(ts).toLocaleString('en-US',
    { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const dist = m => m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let el = {}, onChange = () => {};

  async function render() {
    const u = U();
    let list;
    try { list = await Sessions.all(); }
    catch (e) { el.list.innerHTML = ''; el.empty.hidden = false; el.empty.querySelector('h2').textContent = `Can't open flight storage: ${e.message}`; return; }
    el.count.textContent = list.length ? `${list.length} flight${list.length > 1 ? 's' : ''}` : '';
    el.empty.hidden = list.length > 0;
    el.list.innerHTML = list.map(s => {
      const m = Sessions.summary(s);
      return `
        <article class="session">
          <div class="s-top">
            <div>
              <div class="s-when">${esc(when(s.start))}</div>
              <div class="s-meta">${esc(s.aircraft || 'Aircraft')} · ${esc(s.source || '')}</div>
            </div>
            <div class="s-dur">${dur(m.duration)}</div>
          </div>
          <div class="s-stats">
            <div><small>Max alt</small><b>${Math.round(u.alt(m.maxAlt))}<i>${u.altShort}</i></b></div>
            <div><small>Max speed</small><b>${Math.round(u.speed(m.maxSpd))}<i>${u.speedShort}</i></b></div>
            <div><small>Max range</small><b>${dist(m.maxDist)}</b></div>
            <div><small>Battery</small><b>${Math.round(m.batteryUsed)}<i>%</i></b></div>
          </div>
          <div class="s-actions">
            <a class="btn primary" href="session.html?id=${encodeURIComponent(s.id)}">Open</a>
            <button class="btn" type="button" data-del="${esc(s.id)}" data-when="${esc(when(s.start))}">Delete</button>
          </div>
        </article>`;
    }).join('');
    onChange(list.length);
  }

  function mount({ list, empty, count, sample, changed }) {
    el = { list, empty, count };
    if (changed) onChange = changed;
    list.addEventListener('click', async e => {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      const ok = await UI.confirm({ title: 'Delete this flight?',
        message: `${b.dataset.when}. This cannot be undone. Export first if you want a backup.`, confirmText: 'Delete', danger: true });
      if (!ok) return;
      await Sessions.remove(b.dataset.del);
      UI.toast('Flight deleted'); render();
    });
    if (sample) sample.onclick = async () => { await Sessions.generateSample(); UI.toast('Sample flight added'); render(); };
    return render();
  }

  return { mount, render };
})();
