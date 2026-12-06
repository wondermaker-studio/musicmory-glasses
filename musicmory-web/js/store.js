/* Musicmory store: 보관함.
 * - 클라우드(계정 동기화)를 쓸 수 있으면 기기 사이에 실시간으로 맞춰지고, '함께 보는 악보' 선반으로 공유할 수 있다.
 * - 아니면 이 기기의 브라우저 저장소(IndexedDB)에 둔다.
 * 악보 한 건 = { id, title, xml, transpose, spell, bpm, sections, marks } */
(function () {
  'use strict';
  const SA = (window.SA = window.SA || {});

  const newId = () => 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const FIELDS = ['title', 'transpose', 'spell', 'bpm', 'sections', 'type'];

  function toB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(b64) {
    const s = atob(b64);
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }
  async function pack(text) {
    if (typeof CompressionStream === 'undefined') return { enc: 'raw', body: text, size: 50000 };
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return { enc: 'gz', body: toB64(new Uint8Array(await new Response(stream).arrayBuffer())), size: 180000 };
  }
  async function unpack(enc, body) {
    if (enc !== 'gz') return body;
    const stream = new Blob([fromB64(body)]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).text();
  }
  // 메모가 너무 많으면 오래된 것부터 덜어 내 한 문서 크기 안에 맞춘다.
  function marksJson(marks) {
    let list = (marks || []).slice(), json = JSON.stringify(list);
    while (json.length > 150000 && list.length > 1) { list = list.slice(Math.ceil(list.length / 10)); json = JSON.stringify(list); }
    return json;
  }

  /* ----- 클라우드의 한 선반 (내 보관함, 또는 함께 보는 악보) ----- */
  function shelf(col, by) {
    let metas = {};
    const meta = (rec, extra) => {
      const m = { kind: 'meta', updatedAt: Date.now() };
      FIELDS.forEach((k) => { m[k] = rec[k] === undefined ? null : rec[k]; });
      if (by) m.by = by;
      return Object.assign(m, extra);
    };
    return {
      watch(emit) {
        const slow = setTimeout(() => emit(null, 'slow'), 10000);
        col.where('kind', '==', 'meta').onSnapshot(
          (snap) => {
            if (!snap.metadata.fromCache) clearTimeout(slow);
            metas = {};
            const list = snap.docs.map((d) => {
              const v = d.data();
              metas[d.id] = v;
              return { id: d.id, title: v.title, transpose: v.transpose || 0, bpm: v.bpm || null, updatedAt: v.updatedAt || 0, by: v.by || null, type: v.type || null };
            });
            emit(list, snap.metadata.fromCache ? 'cached' : 'ok');
          },
          () => { clearTimeout(slow); emit(null, 'error'); },
        );
      },
      async save(rec) {
        const id = rec.id || newId();
        const packed = await pack(rec.xml);
        const n = Math.max(1, Math.ceil(packed.body.length / packed.size));
        for (let i = 0; i < n; i++) {
          await col.doc(id + '.c' + i).set({ kind: 'chunk', data: packed.body.slice(i * packed.size, (i + 1) * packed.size) });
        }
        const prev = metas[id] ? metas[id].chunks || 0 : 0;
        const hasMarks = !!(rec.marks && rec.marks.length);
        if (hasMarks) await col.doc(id + '.marks').set({ kind: 'marks', data: marksJson(rec.marks) });
        await col.doc(id).set(meta(rec, { chunks: n, enc: packed.enc, hasMarks }));
        for (let i = n; i < prev; i++) await col.doc(id + '.c' + i).delete();
        return id;
      },
      async patch(id, fields) {
        const f = Object.assign({ updatedAt: Date.now() }, fields);
        if (fields.marks !== undefined) {
          await col.doc(id + '.marks').set({ kind: 'marks', data: marksJson(fields.marks) });
          f.hasMarks = fields.marks.length > 0;
          delete f.marks;
        }
        await col.doc(id).update(f);
      },
      async load(id) {
        const snap = await col.doc(id).get();
        if (!snap.exists) throw new Error('err.notFound');
        const m = snap.data();
        let body = '';
        for (let i = 0; i < m.chunks; i++) {
          const c = await col.doc(id + '.c' + i).get();
          if (!c.exists) throw new Error('err.partial');
          body += c.data().data;
        }
        let marks = [];
        if (m.hasMarks) {
          const ms = await col.doc(id + '.marks').get();
          if (ms.exists) { try { marks = JSON.parse(ms.data().data) || []; } catch (e) { marks = []; } }
        }
        return { id, title: m.title, transpose: m.transpose || 0, spell: typeof m.spell === 'number' ? m.spell : null, bpm: m.bpm || null, sections: m.sections || undefined, marks, by: m.by || null, xml: await unpack(m.enc, body) };
      },
      async remove(id) {
        const n = metas[id] ? metas[id].chunks || 0 : 0;
        await col.doc(id).delete();
        for (let i = 0; i < n; i++) await col.doc(id + '.c' + i).delete();
        await col.doc(id + '.marks').delete();
      },
    };
  }

  function cloudBackend(db, user, uid, emit, emitShared) {
    const mine = shelf(db.collection('data/users/' + uid), null);
    const shared = shelf(db.collection('shared'), uid);
    mine.watch(emit);
    shared.watch(emitShared);
    return {
      mode: 'cloud', uid,
      save: mine.save, patch: mine.patch, load: mine.load, remove: mine.remove,
      shared: {
        share: (rec) => shared.save(Object.assign({}, rec, { id: undefined })),
        load: shared.load, remove: shared.remove,
      },
      // 사람 id → 이름 (보는 사람마다 다를 수 있어 저장하지 않고 그때그때 묻는다)
      async names(ids) {
        try {
          const ps = await user.profiles(ids);
          const out = {};
          ids.forEach((id) => { out[id] = (ps[id] && ps[id].name) || ''; });
          return out;
        } catch (e) { return {}; }
      },
    };
  }

  /* ----- 이 기기 ----- */
  function localBackend(idb, emit) {
    const tx = (mode, fn) => new Promise((resolve, reject) => {
      const t = idb.transaction('scores', mode);
      const req = fn(t.objectStore('scores'));
      t.oncomplete = () => resolve(req && req.result);
      t.onerror = () => reject(t.error);
    });
    const refresh = async () => {
      const all = await tx('readonly', (s) => s.getAll());
      emit(all.map((r) => ({ id: r.id, title: r.title, transpose: r.transpose || 0, bpm: r.bpm || null, updatedAt: r.updatedAt, type: r.type || null })), 'ok');
    };
    refresh();
    return {
      mode: 'local', shared: null,
      async save(rec) {
        const id = rec.id || newId();
        const row = { id, xml: rec.xml, marks: rec.marks || [], updatedAt: Date.now() };
        FIELDS.forEach((k) => { row[k] = rec[k] === undefined ? null : rec[k]; });
        await tx('readwrite', (s) => s.put(row));
        await refresh();
        return id;
      },
      async patch(id, fields) {
        const r = await tx('readonly', (s) => s.get(id));
        if (!r) return;
        await tx('readwrite', (s) => s.put(Object.assign(r, fields, { updatedAt: Date.now() })));
        await refresh();
      },
      async load(id) {
        const r = await tx('readonly', (s) => s.get(id));
        if (!r) throw new Error('err.notFound');
        return Object.assign({}, r, { transpose: r.transpose || 0, sections: r.sections || undefined, marks: r.marks || [] });
      },
      async remove(id) {
        await tx('readwrite', (s) => s.delete(id));
        await refresh();
      },
    };
  }

  function openIdb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('sori-score', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('scores', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // emit(list | null, status): list가 null이면 목록은 그대로 두고 상태만 바뀐 것. emitShared도 같다.
  async function init(emit, emitShared) {
    try {
      if (window.claude && window.claude.use) {
        const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
        const uid = db && user ? await user.id() : null;
        if (uid) return cloudBackend(db, user, uid, emit, emitShared || (() => {}));
      }
    } catch (e) { /* 클라우드를 못 쓰면 이 기기에 저장 */ }
    try {
      return localBackend(await openIdb(), emit);
    } catch (e) {
      emit([], 'none');
      return null;
    }
  }

  /* ---------- 녹음한 소리 보관 (이 기기 안, IndexedDB) ---------- */
  let recDbP = null;
  function recDb() {
    if (!recDbP) {
      recDbP = new Promise((resolve, reject) => {
        const req = indexedDB.open('musicmory-recordings', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('recs', { keyPath: 'id' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      recDbP.catch(() => { recDbP = null; });
    }
    return recDbP;
  }
  async function recTx(mode, fn) {
    const db = await recDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('recs', mode);
      const r = fn(tx.objectStore('recs'));
      tx.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  const recordings = {
    // 사파리 옛 버전은 Blob을 그대로 못 담기도 해서 바이트로 담는다
    async add(rec) {
      const buf = await rec.blob.arrayBuffer();
      const item = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: rec.name, date: rec.date || Date.now(), seconds: rec.seconds || 0, kind: rec.kind || 'voice', opts: rec.opts || null, type: rec.blob.type || 'audio/mp4', buf };
      await recTx('readwrite', (s) => s.put(item));
      return item.id;
    },
    async list() {
      const all = (await recTx('readonly', (s) => s.getAll())) || [];
      return all.map((r) => ({ id: r.id, name: r.name, date: r.date, seconds: r.seconds, kind: r.kind, size: r.buf ? r.buf.byteLength : 0 })).sort((a, b) => b.date - a.date);
    },
    async get(id) {
      const r = await recTx('readonly', (s) => s.get(id));
      if (!r) return null;
      return Object.assign({}, r, { blob: new Blob([r.buf], { type: r.type }) });
    },
    async rename(id, name) {
      const r = await recTx('readonly', (s) => s.get(id));
      if (r) { r.name = name; await recTx('readwrite', (s) => s.put(r)); }
    },
    remove(id) { return recTx('readwrite', (s) => s.delete(id)); },
  };

  SA.store = { init, recordings };
})();
