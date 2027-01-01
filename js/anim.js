// anim.js — Lottie animations (anim/*.json, made by tools/make-lottie.mjs) for any
// element with data-anim="name". Optional: data-loop="0" (play once), data-still="0.5"
// (which moment to show when motion is reduced, 0..1), data-anim-cycle="a,b" (take turns,
// one loop each).
//   <span class="anim" data-anim="prop-loader"></span>
//   Anim.set(el, 'radio-lost')     switch an element to another animation
// The player (vendor/lottie, lottie-web light SVG build, MIT) is only loaded on pages
// that show one. Animations play while on screen, pause off screen / hidden tab, and
// show a still frame when the system asks for reduced motion.
const Anim = (() => {
  // elsewhere on a phone: an animation plays for a few seconds when it comes into view, then rests (each frame is drawn by the processor)
  const REST = matchMedia('(pointer: coarse)').matches ? 7000 : 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // phones in the Sim: decorations stay still, the 3D world needs the processor
  const busy = matchMedia('(pointer: coarse)').matches && /fly\.html/.test(location.pathname), calm = () => reduced.matches || busy;
  let lib = null;
  const data = {};
  const live = new Map();                                 // element -> lottie instance
  const loadLib = () => lib || (lib = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/lottie/lottie_light.min.js';
    s.onload = () => res(window.lottie);
    s.onerror = () => { lib = null; rej(new Error('animation player missing')); };
    document.head.appendChild(s);
  }));
  const getData = name => data[name] || (data[name] = fetch(`anim/${name}.json`).then(r => {
    if (!r.ok) throw new Error(`anim/${name}.json ${r.status}`);
    return r.json();
  }).catch(err => { delete data[name]; throw err; }));

  const rest = (el, a) => { if (REST && a.loop && !el.hasAttribute('data-busy')) el.__rest = setTimeout(() => { if (live.get(el) === a) a.pause(); }, REST); };
  const seen = new IntersectionObserver(entries => {
    for (const e of entries) {
      const a = live.get(e.target);
      if (!a) continue;
      e.target.__visible = e.isIntersecting;
      clearTimeout(e.target.__rest); if (e.isIntersecting && !document.hidden && !calm()) { a.play(); rest(e.target, a); } else a.pause();
    }
  });

  async function mount(el) {
    const name = el.dataset.anim;
    if (!name || el.__animName === name) return;
    el.__animName = name;
    unmount(el, true);
    try {
      const [lottie, json] = await Promise.all([loadLib(), getData(name)]);
      if (el.__animName !== name || !el.isConnected) return;   // changed or removed while loading
      const loop = el.dataset.loop !== '0';
      const a = lottie.loadAnimation({
        container: el, renderer: 'svg', loop, autoplay: false,
        animationData: structuredClone(json),              // the player changes the data it's given
        rendererSettings: { preserveAspectRatio: 'xMidYMid meet', progressiveLoad: true },
      });
      a.setSubframe(false);                                // draw at the animation's own frame rate, not every screen frame (cheaper SVG updates)
      live.set(el, a);
      el.classList.add('anim-on');
      const cycle = (el.dataset.animCycle || '').split(',').filter(Boolean);
      if (cycle.length > 1 && !calm()) a.addEventListener('loopComplete', () => {
        set(el, cycle[(cycle.indexOf(name) + 1) % cycle.length]);
      });
      if (calm()) {
        const rawF = el.dataset.still != null ? +el.dataset.still : loop ? 0.5 : 1;
        const f = Number.isFinite(rawF) ? Math.max(0, Math.min(1, rawF)) : 0.5;
        a.goToAndStop(Math.max(0, Math.round(((a.totalFrames || 1) - 1) * f)), true);
      } else if (!loop || (el.__visible && !document.hidden)) {
        a.play();                                          // one-shot or cycling while already visible
      }
      seen.observe(el);
    } catch { el.classList.add('anim-off'); }               // no animation: the element just stays empty
  }
  function unmount(el, keepName) {
    const a = live.get(el);
    if (a) { a.destroy(); live.delete(el); seen.unobserve(el); }
    el.classList.remove('anim-on');
    if (!keepName) el.__animName = null;
  }
  function set(el, name) { if (!el || el.dataset.anim === name) return; el.dataset.anim = name; mount(el); }
  function scan(root = document) {
    if (root.matches?.('[data-anim]')) mount(root);
    root.querySelectorAll?.('[data-anim]').forEach(mount);
  }

  // Elements added later (empty states, toasts) mount themselves; removed ones are freed.
  new MutationObserver(list => {
    for (const m of list) {
      for (const n of m.addedNodes) if (n.nodeType === 1) scan(n);
      for (const n of m.removedNodes) if (n.nodeType === 1) {
        if (live.has(n)) unmount(n);
        n.querySelectorAll?.('[data-anim]').forEach(c => live.has(c) && unmount(c));
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('visibilitychange', () => {
    for (const [el, a] of live) if (document.hidden || calm()) a.pause(); else if (el.__visible && a.loop) a.play();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => scan()); else scan();
  return { set, scan };
})();
