// The one SQLite file of the service (node:sqlite, no native build): comments, the people who signed in, their
// sessions, and the authorization requests in flight. WAL mode; a single process writes.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  target_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS comments_target ON comments (tenant_id, workspace_id, target_kind, target_id);
CREATE INDEX IF NOT EXISTS comments_thread ON comments (tenant_id, workspace_id, thread_id);
CREATE TABLE IF NOT EXISTS users (
  sub TEXT PRIMARY KEY,
  email TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  name TEXT,
  last_login TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  sub TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_tx (
  id_hash TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  return_to TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

const POLLS_SCHEMA = `
CREATE TABLE IF NOT EXISTS polls_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS polls_enrollments (
  email_hmac TEXT PRIMARY KEY,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  returned INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS polls_drafts (
  email_hmac TEXT PRIMARY KEY,
  format_id TEXT NOT NULL,
  default_scope TEXT,
  depth_mode TEXT NOT NULL DEFAULT 'fast',
  selected_themes_json TEXT NOT NULL DEFAULT '[]',
  answers_json TEXT NOT NULL,
  q_index INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS polls_draft_company_names (
  email_hmac TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS polls_submission_keys (
  email_hmac TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS polls_submissions (
  submission_id TEXT PRIMARY KEY,
  format_id TEXT NOT NULL,
  respondent_type TEXT,
  default_scope TEXT NOT NULL DEFAULT 'enterprise',
  depth_mode TEXT NOT NULL DEFAULT 'fast',
  selected_themes_json TEXT NOT NULL DEFAULT '[]',
  answers_json TEXT NOT NULL,
  is_complete INTEGER NOT NULL,
  answered_count INTEGER NOT NULL,
  returned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_polls_submissions_format ON polls_submissions (format_id);
CREATE TABLE IF NOT EXISTS polls_company_names (
  submission_id TEXT PRIMARY KEY,
  format_id TEXT NOT NULL,
  company_name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS polls_open_feedback (
  feedback_id TEXT PRIMARY KEY,
  format_id TEXT NOT NULL,
  text_clean TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS polls_engram_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  format_id TEXT NOT NULL,
  rev INTEGER NOT NULL,
  is_final INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  graph_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_polls_engram_snapshots_lookup ON polls_engram_snapshots (format_id, rev, is_final);
-- People who asked to receive the report by e-mail (results page): the ONLY place an e-mail address is stored in clear,
-- given by its owner for that purpose; never linked to answers, kept out of backups, untouched by reset / purge.
CREATE TABLE IF NOT EXISTS polls_report_subscribers (
  email TEXT PRIMARY KEY,
  lang TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`;

/** Idempotent startup migration adding all polls_* tables to an existing comments.db. */
export function ensurePollsSchema(db: Db): void {
  db.exec(POLLS_SCHEMA);
  // Synthetic participants (rehearsal simulation, load injector) are flagged so they can be purged or excluded.
  for (const table of ['polls_submissions', 'polls_open_feedback']) {
    const cols = db.prepare('PRAGMA table_info(' + table + ')').all() as { name: string }[];
    if (!cols.some((c) => c.name === 'simulated')) db.exec('ALTER TABLE ' + table + ' ADD COLUMN simulated INTEGER NOT NULL DEFAULT 0');
  }
}

/** Idempotent startup migration of the moderation (owner decision, 2026-11-27): a `status` column on `comments`
 *  ('pending' | 'approved' | 'rejected'). The rows written before it take the column default, 'approved': what was
 *  already readable stays readable. New rows always state their status (store.ts). */
export function ensureCommentsModeration(db: Db): void {
  const cols = db.prepare('PRAGMA table_info(comments)').all() as { name: string }[];
  if (!cols.some((c) => c.name === 'status')) db.exec("ALTER TABLE comments ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
  db.exec('CREATE INDEX IF NOT EXISTS comments_status ON comments (tenant_id, workspace_id, status)');
}

/** Opens (and creates/migrates) the database; `:memory:` for tests. */
export function openDb(file: string): Db {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  ensureCommentsModeration(db);
  ensurePollsSchema(db);
  return db;
}

/** Runs `fn` in one transaction. */
export function tx<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const out = fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/** Number of changes ever written to the comments (cheap "did anything change" stamp for the snapshots). */
export function dataVersion(db: Db): string {
  const r = db.prepare('SELECT value FROM meta WHERE key = ?').get('writes') as { value: string } | undefined;
  return r ? r.value : '0';
}
export function bumpDataVersion(db: Db): void {
  db.prepare("INSERT INTO meta (key, value) VALUES ('writes', '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)").run();
}
