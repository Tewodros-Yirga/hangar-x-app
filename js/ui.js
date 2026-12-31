// UI: in-app modals and toasts (instead of the browser's confirm/prompt boxes).
//   await UI.confirm({ title, message, confirmText, danger })        -> true/false
//   await UI.prompt({ title, message, fields, validate, actions })   -> values object or null
//   UI.toast('Saved')
// Field types: text, number, textarea, segmented (buttons). Values are built with
// DOM methods (textContent), never innerHTML, so typed text can't inject markup.
const UI = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let modalSeq = 0;

  // Determine slide direction ('left' | 'right' | 'center') from a trigger element's screen X.
  function sideFor(origin) {
    const node = origin && origin.nodeType === 1 ? origin : document.activeElement;
    if (!node || !node.getBoundingClientRect) return 'center';
    const r = node.getBoundingClientRect();
    if (!r.width && !r.height) return 'center';
    const cx = r.left + r.width / 2;
    const vw = window.innerWidth || 1200;
    if (cx < vw * 0.36) return 'left';
    if (cx > vw * 0.64) return 'right';
    return 'center';
  }

  function modal({ title, message, build, buttons, onEnter, origin, side }) {
    return new Promise(resolve => {
      const prevFocus = document.activeElement;
      const dir = side || sideFor(origin);
      const backdrop = el('div', `modal-backdrop modal-dir-${dir}`);
      const box = el('div', `modal modal-${dir}`);
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
      const h = el('h2', 'modal-title', title); h.id = 'modal-title-' + (++modalSeq);
      box.setAttribute('aria-labelledby', h.id);
      box.appendChild(h);
      if (message) box.appendChild(el('p', 'modal-msg', message));
      const body = el('div', 'modal-body'); box.appendChild(body);
      const error = el('div', 'modal-error'); error.setAttribute('role', 'alert'); box.appendChild(error);
      const foot = el('div', 'modal-foot'); box.appendChild(foot);
      backdrop.appendChild(box);
      document.body.appendChild(backdrop);
      requestAnimationFrame(() => backdrop.classList.add('open'));
      document.body.classList.add('modal-open');

      let closed = false;
      const close = value => {
        if (closed) return;
        closed = true;
        backdrop.classList.remove('open');
        removeEventListener('keydown', onKey, true);
        setTimeout(() => {
          backdrop.remove();
          if (!document.querySelector('.modal-backdrop, .proj-drawer-back.open, .p3d-modal:not([hidden])')) {
            document.body.classList.remove('modal-open');
          }
          // Only if focus was left behind: a follow-up modal keeps its own focus
          const lost = !document.activeElement || document.activeElement === document.body || backdrop.contains(document.activeElement);
          if (lost && prevFocus && prevFocus.focus) prevFocus.focus();
        }, 180);
        resolve(value);
      };
      const api = { body, close, setError: msg => { error.textContent = msg || ''; } };
      if (build) build(api);
      for (const b of buttons) {
        const btn = el('button', 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger-solid' : ''), b.label);
        btn.type = 'button';
        btn.onclick = () => (b.onClick ? b.onClick(api) : close(b.value ?? null));
        foot.appendChild(btn);
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(null); }
        else if (e.key === 'Enter' && onEnter && e.target?.tagName !== 'TEXTAREA' && e.target?.tagName !== 'BUTTON') { e.preventDefault(); onEnter(api); }
        else if (e.key === 'Tab') {                    // keep focus inside the modal
          const f = [...box.querySelectorAll('button, input, textarea, select')].filter(x => !x.disabled && x.offsetParent);
          if (!f.length) return;
          const i = f.indexOf(document.activeElement);
          if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
        }
      }
      addEventListener('keydown', onKey, true);
      backdrop.addEventListener('pointerdown', e => { if (e.target === backdrop) close(null); });
      setTimeout(() => {
        const first = box.querySelector('input, textarea') || foot.querySelector('.primary') || foot.querySelector('button');
        if (first) { first.focus(); if (first.select && first.type !== 'number') first.select(); }
      }, 0);
    });
  }

  function confirm({ title, message, confirmText = 'OK', cancelText = 'Cancel', danger = false }) {
    return modal({
      title, message,
      buttons: [
        { label: cancelText, onClick: m => m.close(false) },
        { label: confirmText, primary: !danger, danger, onClick: m => m.close(true) },
      ],
    }).then(v => v === true);
  }

  // fields: [{ key, label, type, value, unit, min, max, step, placeholder, maxlength, rows,
  //            options: [{ value, label }], hint, showIf: values => bool }]
  function prompt({ title, message, fields, submitText = 'Save', validate, actions = [] }) {
    const values = {};
    const rows = [];
    const read = () => {
      for (const f of fields) {
        if (f.type === 'segmented') continue;          // kept up to date on click
        const v = f.input.value;
        values[f.key] = f.type === 'number' ? (v === '' ? NaN : parseFloat(v)) : v.trim();
      }
      return values;
    };
    const refresh = () => { read(); for (const r of rows) r.row.hidden = r.f.showIf ? !r.f.showIf(values) : false; };
    const submit = m => {
      read();
      const visible = fields.filter(f => !f.showIf || f.showIf(values));
      for (const f of visible) {
        if (f.type === 'number' && (!Number.isFinite(values[f.key]) || (f.min != null && values[f.key] < f.min) || (f.max != null && values[f.key] > f.max))) {
          m.setError(`${f.label}: enter a number` + (f.min != null && f.max != null ? ` from ${f.min} to ${f.max}` : '')); f.input.focus(); return;
        }
      }
      const err = validate && validate(values);
      if (err) { m.setError(err); return; }
      m.close({ ...values });
    };
    return modal({
      title, message, onEnter: submit,
      build: m => {
        for (const f of fields) {
          // (a label around buttons would press the first one when its text is tapped)
          const group = f.type === 'segmented', row = el(group ? 'div' : 'label', 'field');
          if (group) { row.setAttribute('role', 'group'); row.setAttribute('aria-label', f.label); }
          row.appendChild(el('span', 'field-label', f.label));
          if (f.type === 'segmented') {
            values[f.key] = f.value;
            const seg = el('div', 'seg');
            for (const o of f.options) {
              const b = el('button', 'seg-btn', o.label); b.type = 'button';
              b.setAttribute('aria-pressed', String(o.value === f.value));
              b.onclick = () => {
                values[f.key] = o.value;
                [...seg.children].forEach(x => x.setAttribute('aria-pressed', String(x === b)));
                refresh();
              };
              seg.appendChild(b);
            }
            row.appendChild(seg);
          } else {
            const input = f.type === 'textarea' ? el('textarea') : el('input');
            if (f.type === 'textarea') input.rows = f.rows || 3;
            else { input.type = f.type === 'number' ? 'number' : 'text'; if (f.type === 'number') input.inputMode = 'decimal'; }
            for (const a of ['min', 'max', 'step', 'placeholder', 'maxlength']) if (f[a] != null) input.setAttribute(a === 'maxlength' ? 'maxLength' : a, f[a]);
            input.value = f.value ?? '';
            input.addEventListener('input', () => { m.setError(''); refresh(); });
            f.input = input;
            if (f.unit) { const w = el('div', 'with-unit'); w.appendChild(input); w.appendChild(el('span', 'unit', f.unit)); row.appendChild(w); }
            else row.appendChild(input);
          }
          if (f.hint) row.appendChild(el('span', 'field-hint', f.hint));
          m.body.appendChild(row);
          rows.push({ f, row });
        }
        for (const a of actions) {
          const b = el('button', 'btn modal-action', a.label); b.type = 'button';
          const status = el('span', 'field-hint');
          b.onclick = () => a.onClick({
            set: (key, v) => { const f = fields.find(x => x.key === key); if (f && f.input) f.input.value = v; refresh(); },
            status: t => { status.textContent = t; },
          });
          const wrap = el('div', 'action-row'); wrap.appendChild(b); wrap.appendChild(status);
          m.body.appendChild(wrap);
        }
        refresh();
      },
      buttons: [
        { label: 'Cancel', onClick: m => m.close(null) },
        { label: submitText, primary: true, onClick: submit },
      ],
    });
  }

  // opts.icon: 'check' = a short HUD check-mark animation (needs js/anim.js on the page)
  function toast(msg, ms = 2500, opts = {}) {
    let t = document.getElementById('ui-toast');
    if (!t) { t = el('div', 'ui-toast'); t.id = 'ui-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    t.classList.toggle('has-icon', !!(opts.icon && typeof Anim !== 'undefined'));
    if (opts.icon && typeof Anim !== 'undefined') {
      const a = el('span', 'anim toast-anim'); a.dataset.anim = opts.icon === 'check' ? 'hud-check' : opts.icon; a.dataset.loop = '0';
      t.prepend(a);
    }
    t.style.setProperty('--ms', `${ms}ms`); t.classList.remove('fx-tick'); void t.offsetWidth; t.classList.add('fx-tick');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
  }

  // Print a page (PDF via the browser's print dialog). Desktop: a hidden frame.
  // Phones and the installed app: a hidden frame often prints a blank page or
  // nothing, so open a visible print page in a new tab instead ("Save as PDF"
  // or share from there).
  function printHTML(html, title = 'Hangar-X') {
    const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia('(display-mode: standalone)').matches;
    if (mobile) {
      const page = html.replace('</body>', '<script>addEventListener("load",()=>setTimeout(()=>print(),400))<\/script></body>');
      const url = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
      const w = window.open(url, '_blank');
      if (!w) { URL.revokeObjectURL(url); toast('Allow pop-ups to print, or download the picture (PNG) instead', 4500); return; }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      return;
    }
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    const d = f.contentDocument; if (!d) { f.remove(); return; }
    d.open(); d.write(html); d.close();
    setTimeout(() => { if (f.contentWindow) { f.contentWindow.focus(); f.contentWindow.print(); } setTimeout(() => f.remove(), 60000); }, 300);
    void title;
  }

  function info({ title, message, sections, closeText = 'Close', origin, side }) {
    return modal({
      title, message, origin, side,
      build: m => {
        if (!Array.isArray(sections)) return;
        for (const s of sections) {
          const card = el('div', 'info-sec');
          if (s.heading) card.appendChild(el('h4', 'info-h', s.heading));
          if (s.text) card.appendChild(el('p', 'info-p', s.text));
          if (Array.isArray(s.items)) {
            const ul = el('ul', 'info-ul');
            for (const it of s.items) ul.appendChild(el('li', null, it));
            card.appendChild(ul);
          }
          m.body.appendChild(card);
        }
      },
      buttons: [{ label: closeText, primary: true, onClick: m => m.close(true) }],
    });
  }

  document.addEventListener('click', e => {
    const b = e.target?.closest?.('[data-info-body]');
    if (!b) return;
    e.preventDefault();
    info({
      title: b.dataset.infoTitle || 'Info',
      sections: [{ text: b.dataset.infoBody }],
      origin: b,
    });
  });

  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('tab-hidden', document.hidden);
  });

  return { confirm, prompt, info, toast, printHTML, sideFor, modal };
})();
