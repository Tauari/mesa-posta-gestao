// node:sqlite (DatabaseSync) on top of sql.js; the database is saved in localStorage after each change.
const SQL = await globalThis.initSqlJs({ locateFile: (f) => new URL(`../vendor/${f}`, import.meta.url).href });
export const CHAVE = `mesaposta-db:${location.pathname.replace(/[^/]*$/, '')}`;
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let atual;
export function salvar() { if (atual) localStorage.setItem(CHAVE, b64(atual.d.export())); }
const params = (p) => p.map((v) => (v === undefined ? null : v));
export class DatabaseSync {
  constructor() { const s = localStorage.getItem(CHAVE); this.d = new SQL.Database(s ? deB64(s) : undefined); atual = this; }
  exec(sql) { this.d.exec(sql); }
  prepare(sql) {
    const d = this.d;
    const linhas = (p, uma) => {
      const st = d.prepare(sql); st.bind(params(p)); const out = [];
      while (st.step()) { out.push(st.getAsObject()); if (uma) break; }
      st.free(); return out;
    };
    return {
      run: (...p) => { d.run(sql, params(p)); return { changes: d.getRowsModified(), lastInsertRowid: d.exec('SELECT last_insert_rowid()')[0].values[0][0] }; },
      get: (...p) => linhas(p, true)[0],
      all: (...p) => linhas(p, false),
    };
  }
}
