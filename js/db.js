// DB: flights stored in IndexedDB, the browser's built-in database.
// Much larger than localStorage (typically hundreds of MB), still per device
// and per address, still works offline. On first use it moves any flights from
// the old localStorage key into the database.
const DB = (() => {
  const NAME = 'hangarx', VERSION = 1, STORE = 'sessions', LEGACY_KEY = 'hangarx.sessions';
  let ready;

  function open() {
    if (!ready) {
      ready = new Promise((resolve, reject) => {
        if (!('indexedDB' in window)) { reject(new Error('This browser has no IndexedDB')); return; }
        const req = indexedDB.open(NAME, VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' }).createIndex('start', 'start');
        };
        req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); ready = null; }; resolve(db); };
        req.onerror = () => { ready = null; reject(req.error); };
      }).then(migrate, err => { ready = null; throw err; });
      // Ask the browser not to clear this data when space is low (it may say no)
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    }
    return ready;
  }

  // Run one request in a transaction; resolves when the transaction commits
  function run(mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      let result;
      let req;
      try { req = fn(t.objectStore(STORE)); } catch (e) { t.abort(); reject(e); return; }   // nothing half-written
      if (req) req.onsuccess = () => { result = req.result; };
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Database write was aborted'));
    }));
  }

  async function migrate(db) {
    let old = null;
    try { old = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null'); } catch { /* ignore */ }
    if (Array.isArray(old) && old.length) {
      await new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readwrite'), s = t.objectStore(STORE);
        old.forEach(x => { if (x && x.id != null) s.put(x); });
        t.oncomplete = resolve; t.onerror = () => reject(t.error);
      });
      try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }       // only after the move succeeded
    }
    return db;
  }

  // Ids are numbers (start time) but arrive as strings from URLs and buttons
  const variants = id => {
    const out = [id];
    if (typeof id === 'string' && id.trim() !== '' && Number.isFinite(Number(id))) out.push(Number(id));
    if (typeof id === 'number') out.push(String(id));
    return out;
  };

  // A changed or deleted flight must be read again for the list (Sessions.heads keeps a short note of each flight)
  const HEADS = 'hx.heads';
  const changed = ids => { try { if (!ids) return localStorage.removeItem(HEADS); const c = JSON.parse(localStorage.getItem(HEADS)); if (!c?.s) return; for (const i of ids) delete c.s[i]; localStorage.setItem(HEADS, JSON.stringify(c)); } catch { /* only a cache */ } };
  const then = (p, ids) => p.then(r => { changed(ids); return r; });

  return {
    HEADS,
    keys: () => run('readonly', s => s.getAllKeys()),
    all: () => run('readonly', s => s.getAll()).then(list => list.sort((a, b) => b.start - a.start)),
    async get(id) {
      for (const k of variants(id)) { const v = await run('readonly', s => s.get(k)); if (v) return v; }
      return undefined;
    },
    putAll: list => run('readwrite', s => { list.forEach(x => s.put(x)); }).then(r => { changed(list.map(x => x.id)); return r; }),      // one transaction: all or none
    put: session => then(run('readwrite', s => s.put(session)), [session.id]),
    async remove(id) { for (const k of variants(id)) await run('readwrite', s => s.delete(k)); changed([id]); },
    clear: () => then(run('readwrite', s => s.clear())),
    count: () => run('readonly', s => s.count()),
    async usage() {
      if (!(navigator.storage && navigator.storage.estimate)) return null;
      const e = await navigator.storage.estimate();
      const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      return { used: e.usage || 0, quota: e.quota || 0, persisted };
    },
  };
})();
