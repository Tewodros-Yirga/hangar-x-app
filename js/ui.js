// UI: in-app modals and toasts (instead of the browser's confirm/prompt boxes).
//   await UI.confirm({ title, message, confirmText, danger })        -> true/false
//   await UI.prompt({ title, message, fields, validate, actions })   -> values object or null
//   UI.toast('Saved')
// Field types: text, number, textarea, segmented (buttons). Values are built with
// DOM methods (textContent), never innerHTML, so typed text can't inject markup.
const UI = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function modal({ title, message, build, buttons, onEnter }) {
    return new Promise(resolve => {
      const prevFocus = document.activeElement;
      const backdrop = el('div', 'modal-backdrop');
      const box = el('div', 'modal');
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
      const h = el('h2', 'modal-title', title); h.id = 'modal-title-' + Date.now();
      box.setAttribute('aria-labelledby', h.id);
      box.appendChild(h);
      if (message) box.appendChild(el('p', 'modal-msg', message));
      const body = el('div', 'modal-body'); box.appendChild(body);
      const error = el('div', 'modal-error'); error.setAttribute('role', 'alert'); box.appendChild(error);
      const foot = el('div', 'modal-foot'); box.appendChild(foot);
      backdrop.appendChild(box);
      document.body.appendChild(backdrop);
      document.body.classList.add('modal-open');

      const close = value => {
        backdrop.remove(); document.body.classList.remove('modal-open');
        removeEventListener('keydown', onKey, true);
        if (prevFocus && prevFocus.focus) prevFocus.focus();
        resolve(value);
      };
      const api = { body, close, setError: msg => { error.textContent = msg || ''; } };
      if (build) build(api);
      for (const b of buttons) {
        const btn = el('button', 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger-solid' : ''), b.label);
        btn.type = 'button';
        btn.onclick = () => b.onClick(api);
        foot.appendChild(btn);
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); close(null); }
        else if (e.key === 'Enter' && onEnter && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') { e.preventDefault(); onEnter(api); }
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
          const row = el('label', 'field');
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

  function toast(msg, ms = 2500) {
    let t = document.getElementById('ui-toast');
    if (!t) { t = el('div', 'ui-toast'); t.id = 'ui-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
  }

  return { confirm, prompt, toast };
})();
