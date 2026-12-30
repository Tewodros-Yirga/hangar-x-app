// packs.js: which battery pack is in the aircraft. Each flight remembers its pack, so the
// flight log (Progress) can tell when one gets tired. Names are yours: write them on the packs.
//   Packs.current() -> 'A' or ''     await Packs.pick(name) -> the new name, '' = none, null = canceled
const Packs = (() => {
  const KEY = 'hangarx.packs';
  const read = () => { try { const p = JSON.parse(localStorage.getItem(KEY)); if (p && Array.isArray(p.list)) return { list: p.list.filter(x => typeof x === 'string' && x).slice(0, 12), current: String(p.current || '') }; } catch { /* first time */ } return { list: [], current: '' }; };
  const write = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { UI.toast('Could not save: storage is full'); } };
  async function pick(now = read().current, title = 'Which battery is in it?') {
    const p = read(), list = p.list.length ? p.list : ['A', 'B'];
    const v = await UI.prompt({ title, message: 'Write the same name on the pack. Flights then show how each battery is doing.', submitText: 'Use this one', fields: [
      { key: 'pack', label: 'Pack', type: 'segmented', value: now, options: [...list.map(x => ({ value: x, label: x })), { value: '+', label: '+ New' }, { value: '', label: 'Not sure' }] },
      { key: 'name', label: 'Name of the new pack', type: 'text', value: '', maxlength: 12, placeholder: 'e.g. C', showIf: v => v.pack === '+' }],
      validate: v => v.pack === '+' && !v.name && 'Enter a name' });
    if (!v) return null;
    const name = v.pack === '+' ? v.name : v.pack;
    p.list = [...new Set([...list, ...(name ? [name] : [])])].slice(-12); write(p);
    return name;
  }
  const use = name => write({ ...read(), current: name });
  return { current: () => read().current, list: () => read().list, pick, use };
})();
