// Minimal D1-shaped wrapper over Node's built-in SQLite, for local development and tests only.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

export function localD1(file = ':memory:') {
  const sqlite = new DatabaseSync(file);
  sqlite.exec('PRAGMA foreign_keys = ON');
  const run = (sql, args) => {
    const s = sqlite.prepare(sql);
    if (/^\s*(SELECT|WITH)\b|\bRETURNING\b/i.test(sql)) return { results: s.all(...args).map(r => ({ ...r })), meta: { changes: 0 } };
    return { results: [], meta: { changes: Number(s.run(...args).changes) } };
  };
  const statement = (sql, args = []) => ({
    bind: (...a) => statement(sql, a),
    all: async () => run(sql, args),
    run: async () => run(sql, args),
    first: async () => run(sql, args).results[0] ?? null,
    exec: () => run(sql, args),
  });
  return {
    sqlite,
    prepare: sql => statement(sql),
    async batch(list) {
      sqlite.exec('BEGIN');
      try { const out = list.map(s => s.exec()); sqlite.exec('COMMIT'); return out; }
      catch (e) { sqlite.exec('ROLLBACK'); throw e; }
    },
    migrate() {
      const dir = new URL('../backend/migrations/', import.meta.url);
      for (const f of readdirSync(dir).sort()) sqlite.exec(readFileSync(new URL(f, dir), 'utf8'));
    },
  };
}
