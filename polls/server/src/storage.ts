// Storage abstraction (PollStore) + SQLite implementation using Node 22 built-in node:sqlite.
// Privacy separation:
//   - Email HMACs live ONLY in enrollments, drafts, draft_company_names, sessions, submission_keys (wiped by purge()).
//   - Anonymous responses live in submissions (no email, no company_name, no open_feedback).
//   - Optional company_name lives in company_names (never returned by any public API).
//   - Optional scrubbed open_feedback lives in open_feedback_entries (NO email_hmac, NO submission_id, never exposed raw).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_FORMAT, isDepthMode, isFormatId, isScopeMode } from './analytics.ts';
import type { AnswersMap, DepthMode, FormatId, ScopeMode, StoredSubmission } from './analytics.ts';
import type { PollAnalysisDossier } from './analysis.ts';

export type PollStatus = 'open' | 'closed';

export type AuthTxRecord = {
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
  expiresAt: number;
};

export type SessionRecord = {
  emailHmac: string;
  isAdmin: boolean;
  createdAt: number;
  expiresAt: number;
};

export type DraftRecord = {
  formatId: FormatId;
  defaultScope: ScopeMode | null;
  depthMode: DepthMode;
  selectedThemes: string[];
  answers: AnswersMap;
  qIndex: number;
  hasCompanyName: boolean;
  updatedAt: number;
  expiresAt: number;
  returned: boolean;
};

export type SubmitResult = {
  alreadySubmitted: boolean;
  submissionId: string;
  isComplete: boolean;
  answeredCount: number;
};

export type OpenFeedbackRecord = {
  feedbackId: string;
  textClean: string;
  createdAt: number;
};

export type PurgeResult = {
  enrollments: number;
  drafts: number;
  sessions: number;
  submissionKeys: number;
  companyNames: number;
  openAnswers: number;
};

export interface PollStore {
  getFormat(): FormatId;
  setFormat(formatId: FormatId): void;
  getStatus(): PollStatus;
  setStatus(status: PollStatus, nowMs: number): void;
  getDataVersion(): number;

  // Auth transactions & sessions
  saveAuthTx(idHash: string, tx: AuthTxRecord): void;
  consumeAuthTx(idHash: string): AuthTxRecord | null;
  recordEnrollment(emailHmac: string, nowMs: number, windowMs: number): { returned: boolean };
  createSession(tokenHash: string, rec: SessionRecord): void;
  getSession(tokenHash: string, nowMs: number): SessionRecord | null;
  deleteSession(tokenHash: string): void;
  sweepExpired(nowMs: number): void;

  // Drafts (30-min window)
  getDraft(emailHmac: string, nowMs: number): DraftRecord | null;
  saveDraft(
    emailHmac: string,
    input: {
      formatId: FormatId;
      defaultScope?: ScopeMode | null;
      depthMode?: DepthMode;
      selectedThemes?: string[];
      answers: AnswersMap;
      qIndex: number;
      companyName?: string | null;
      nowMs: number;
      ttlMs: number;
    }
  ): DraftRecord;

  // Submissions (idempotent per emailHmac)
  hasSubmitted(emailHmac: string): boolean;
  getDraftCompanyName(emailHmac: string, nowMs: number): string | null;
  submit(input: {
    emailHmac: string;
    formatId: FormatId;
    respondentType: string | null;
    defaultScope?: ScopeMode;
    depthMode?: DepthMode;
    selectedThemes?: string[];
    answers: AnswersMap;
    isComplete: boolean;
    answeredCount: number;
    companyName?: string | null;
    openFeedbackClean?: string | null;
    nowMs: number;
  }): SubmitResult;

  // Read aggregates
  listSubmissions(formatId: FormatId): StoredSubmission[];
  listOpenFeedback(formatId: FormatId): OpenFeedbackRecord[];
  getFunnelCounts(): { enrolled: number; returnedWithin30m: number; openFeedbackCount: number };
  getCompanyNameCount(): number;
  getOpenFeedbackCount(): number;

  // Analysis dossier (validated anonymous summary)
  getAnalysis(): PollAnalysisDossier | null;
  setAnalysis(dossier: PollAnalysisDossier | null): void;

  // Admin maintenance
  reset(opts?: { formatId?: FormatId; nowMs?: number }): void;
  purgeEmails(opts?: { includeCompanies?: boolean; includeOpenAnswers?: boolean; nowMs?: number }): PurgeResult;

  // Snapshot / lifecycle
  vacuumInto(destPath: string): void;
  close(): void;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS poll_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_tx (
  id_hash TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  return_to TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  email_hmac TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);
CREATE TABLE IF NOT EXISTS enrollments (
  email_hmac TEXT PRIMARY KEY,
  first_seen_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  returned INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS drafts (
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
CREATE TABLE IF NOT EXISTS draft_company_names (
  email_hmac TEXT PRIMARY KEY,
  company_name TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS submission_keys (
  email_hmac TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS submissions (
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
CREATE INDEX IF NOT EXISTS idx_submissions_format ON submissions (format_id);
CREATE TABLE IF NOT EXISTS company_names (
  submission_id TEXT PRIMARY KEY,
  format_id TEXT NOT NULL,
  company_name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS open_feedback_entries (
  feedback_id TEXT PRIMARY KEY,
  format_id TEXT NOT NULL,
  text_clean TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`;

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export class SqlitePollStore implements PollStore {
  readonly db: DatabaseSync;
  readonly filePath: string;

  constructor(filePath: string, defaultFormat: FormatId = DEFAULT_FORMAT) {
    this.filePath = filePath;
    if (filePath !== ':memory:') {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
    }
    this.db = new DatabaseSync(filePath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.db.exec(SCHEMA);
    this.ensureV2Columns();
    this.db.prepare('INSERT OR IGNORE INTO poll_meta (key, value) VALUES (?, ?)').run('format', defaultFormat);
    this.db.prepare('INSERT OR IGNORE INTO poll_meta (key, value) VALUES (?, ?)').run('status', 'open');
    this.db.prepare('INSERT OR IGNORE INTO poll_meta (key, value) VALUES (?, ?)').run('writes', '0');
  }

  private ensureV2Columns(): void {
    const ensure = (table: string, col: string, ddl: string) => {
      const cols = this.db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
      if (!cols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
      }
    };
    ensure('drafts', 'default_scope', 'TEXT');
    ensure('drafts', 'depth_mode', "TEXT NOT NULL DEFAULT 'fast'");
    ensure('drafts', 'selected_themes_json', "TEXT NOT NULL DEFAULT '[]'");
    ensure('submissions', 'default_scope', "TEXT NOT NULL DEFAULT 'enterprise'");
    ensure('submissions', 'depth_mode', "TEXT NOT NULL DEFAULT 'fast'");
    ensure('submissions', 'selected_themes_json', "TEXT NOT NULL DEFAULT '[]'");
  }

  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  private bumpWrites(): void {
    this.db
      .prepare(
        "INSERT INTO poll_meta (key, value) VALUES ('writes', '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)"
      )
      .run();
  }

  private getMeta(key: string): string | null {
    const r = this.db.prepare('SELECT value FROM poll_meta WHERE key = ?').get(key) as { value: string } | undefined;
    return r ? r.value : null;
  }

  private setMeta(key: string, value: string): void {
    this.db
      .prepare('INSERT INTO poll_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value);
  }

  getFormat(): FormatId {
    const raw = this.getMeta('format');
    return isFormatId(raw) ? raw : DEFAULT_FORMAT;
  }

  setFormat(formatId: FormatId): void {
    this.tx(() => {
      this.setMeta('format', formatId);
      this.bumpWrites();
    });
  }

  getStatus(): PollStatus {
    return this.getMeta('status') === 'closed' ? 'closed' : 'open';
  }

  setStatus(status: PollStatus, nowMs: number): void {
    this.tx(() => {
      this.setMeta('status', status);
      this.setMeta(status === 'open' ? 'opened_at' : 'closed_at', new Date(nowMs).toISOString());
      this.bumpWrites();
    });
  }

  getDataVersion(): number {
    return Number(this.getMeta('writes') || '0') || 0;
  }

  saveAuthTx(idHash: string, rec: AuthTxRecord): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO auth_tx (id_hash, state, nonce, code_verifier, return_to, expires_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(idHash, rec.state, rec.nonce, rec.codeVerifier, rec.returnTo, rec.expiresAt);
  }

  consumeAuthTx(idHash: string): AuthTxRecord | null {
    return this.tx(() => {
      const row = this.db
        .prepare('SELECT state, nonce, code_verifier, return_to, expires_at FROM auth_tx WHERE id_hash = ?')
        .get(idHash) as
        | { state: string; nonce: string; code_verifier: string; return_to: string; expires_at: number }
        | undefined;
      if (!row) return null;
      this.db.prepare('DELETE FROM auth_tx WHERE id_hash = ?').run(idHash);
      return {
        state: row.state,
        nonce: row.nonce,
        codeVerifier: row.code_verifier,
        returnTo: row.return_to,
        expiresAt: row.expires_at,
      };
    });
  }

  recordEnrollment(emailHmac: string, nowMs: number, windowMs: number): { returned: boolean } {
    return this.tx(() => {
      const existing = this.db
        .prepare('SELECT first_seen_at, returned, expires_at FROM enrollments WHERE email_hmac = ?')
        .get(emailHmac) as { first_seen_at: number; returned: number; expires_at: number } | undefined;
      if (!existing) {
        this.db
          .prepare(
            'INSERT INTO enrollments (email_hmac, first_seen_at, last_seen_at, returned, expires_at) VALUES (?, ?, ?, 0, ?)'
          )
          .run(emailHmac, nowMs, nowMs, nowMs + windowMs);
        this.bumpWrites();
        return { returned: false };
      }
      const isReturn = existing.expires_at > nowMs && nowMs > existing.first_seen_at;
      const nextReturned = existing.returned === 1 || isReturn ? 1 : 0;
      const nextExpires = existing.expires_at > nowMs ? existing.expires_at : nowMs + windowMs;
      this.db
        .prepare('UPDATE enrollments SET last_seen_at = ?, returned = ?, expires_at = ? WHERE email_hmac = ?')
        .run(nowMs, nextReturned, nextExpires, emailHmac);
      return { returned: nextReturned === 1 };
    });
  }

  createSession(tokenHash: string, rec: SessionRecord): void {
    this.db
      .prepare('INSERT INTO sessions (token_hash, email_hmac, is_admin, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
      .run(tokenHash, rec.emailHmac, rec.isAdmin ? 1 : 0, rec.createdAt, rec.expiresAt);
  }

  getSession(tokenHash: string, nowMs: number): SessionRecord | null {
    const row = this.db
      .prepare('SELECT email_hmac, is_admin, created_at, expires_at FROM sessions WHERE token_hash = ? AND expires_at > ?')
      .get(tokenHash, nowMs) as
      | { email_hmac: string; is_admin: number; created_at: number; expires_at: number }
      | undefined;
    if (!row) return null;
    return {
      emailHmac: row.email_hmac,
      isAdmin: row.is_admin === 1,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    };
  }

  deleteSession(tokenHash: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  sweepExpired(nowMs: number): void {
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowMs);
    this.db.prepare('DELETE FROM auth_tx WHERE expires_at <= ?').run(nowMs);
    this.db.prepare('DELETE FROM drafts WHERE expires_at <= ?').run(nowMs);
    this.db.prepare('DELETE FROM draft_company_names WHERE expires_at <= ?').run(nowMs);
  }

  getDraftCompanyName(emailHmac: string, nowMs: number): string | null {
    const row = this.db
      .prepare('SELECT company_name FROM draft_company_names WHERE email_hmac = ? AND expires_at > ?')
      .get(emailHmac, nowMs) as { company_name: string } | undefined;
    return row ? row.company_name : null;
  }

  getDraft(emailHmac: string, nowMs: number): DraftRecord | null {
    const row = this.db
      .prepare(
        'SELECT format_id, default_scope, depth_mode, selected_themes_json, answers_json, q_index, updated_at, expires_at FROM drafts WHERE email_hmac = ?'
      )
      .get(emailHmac) as
      | {
          format_id: string;
          default_scope: string | null;
          depth_mode: string;
          selected_themes_json: string;
          answers_json: string;
          q_index: number;
          updated_at: number;
          expires_at: number;
        }
      | undefined;
    if (!row) return null;
    if (row.expires_at <= nowMs) {
      this.db.prepare('DELETE FROM drafts WHERE email_hmac = ?').run(emailHmac);
      this.db.prepare('DELETE FROM draft_company_names WHERE email_hmac = ?').run(emailHmac);
      return null;
    }
    const comp = this.db
      .prepare('SELECT 1 FROM draft_company_names WHERE email_hmac = ? AND expires_at > ?')
      .get(emailHmac, nowMs);
    const enr = this.db
      .prepare('SELECT returned FROM enrollments WHERE email_hmac = ?')
      .get(emailHmac) as { returned: number } | undefined;
    return {
      formatId: isFormatId(row.format_id) ? row.format_id : this.getFormat(),
      defaultScope: isScopeMode(row.default_scope) ? row.default_scope : null,
      depthMode: isDepthMode(row.depth_mode) ? row.depth_mode : 'fast',
      selectedThemes: parseStringArray(row.selected_themes_json),
      answers: JSON.parse(row.answers_json) as AnswersMap,
      qIndex: row.q_index,
      hasCompanyName: !!comp,
      updatedAt: row.updated_at,
      expiresAt: row.expires_at,
      returned: enr?.returned === 1,
    };
  }

  saveDraft(
    emailHmac: string,
    input: {
      formatId: FormatId;
      defaultScope?: ScopeMode | null;
      depthMode?: DepthMode;
      selectedThemes?: string[];
      answers: AnswersMap;
      qIndex: number;
      companyName?: string | null;
      nowMs: number;
      ttlMs: number;
    }
  ): DraftRecord {
    return this.tx(() => {
      const existing = this.db
        .prepare('SELECT expires_at FROM drafts WHERE email_hmac = ?')
        .get(emailHmac) as { expires_at: number } | undefined;
      const expiresAt =
        existing && existing.expires_at > input.nowMs ? existing.expires_at : input.nowMs + input.ttlMs;
      const defaultScope = input.defaultScope ?? null;
      const depthMode: DepthMode = input.depthMode ?? 'fast';
      const selectedThemes = input.selectedThemes ?? [];

      this.db
        .prepare(
          `INSERT INTO drafts (email_hmac, format_id, default_scope, depth_mode, selected_themes_json, answers_json, q_index, updated_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(email_hmac) DO UPDATE SET
             format_id = excluded.format_id,
             default_scope = excluded.default_scope,
             depth_mode = excluded.depth_mode,
             selected_themes_json = excluded.selected_themes_json,
             answers_json = excluded.answers_json,
             q_index = excluded.q_index,
             updated_at = excluded.updated_at,
             expires_at = excluded.expires_at`
        )
        .run(
          emailHmac,
          input.formatId,
          defaultScope,
          depthMode,
          JSON.stringify(selectedThemes),
          JSON.stringify(input.answers),
          input.qIndex,
          input.nowMs,
          expiresAt
        );

      if (input.companyName !== undefined) {
        if (input.companyName) {
          this.db
            .prepare(
              `INSERT INTO draft_company_names (email_hmac, company_name, expires_at)
               VALUES (?, ?, ?)
               ON CONFLICT(email_hmac) DO UPDATE SET company_name = excluded.company_name, expires_at = excluded.expires_at`
            )
            .run(emailHmac, input.companyName, expiresAt);
        } else {
          this.db.prepare('DELETE FROM draft_company_names WHERE email_hmac = ?').run(emailHmac);
        }
      }
      const comp = this.db
        .prepare('SELECT 1 FROM draft_company_names WHERE email_hmac = ? AND expires_at > ?')
        .get(emailHmac, input.nowMs);
      const enr = this.db
        .prepare('SELECT returned FROM enrollments WHERE email_hmac = ?')
        .get(emailHmac) as { returned: number } | undefined;
      return {
        formatId: input.formatId,
        defaultScope,
        depthMode,
        selectedThemes,
        answers: input.answers,
        qIndex: input.qIndex,
        hasCompanyName: !!comp,
        updatedAt: input.nowMs,
        expiresAt,
        returned: enr?.returned === 1,
      };
    });
  }

  hasSubmitted(emailHmac: string): boolean {
    const r = this.db.prepare('SELECT 1 FROM submission_keys WHERE email_hmac = ?').get(emailHmac);
    return !!r;
  }

  submit(input: {
    emailHmac: string;
    formatId: FormatId;
    respondentType: string | null;
    defaultScope?: ScopeMode;
    depthMode?: DepthMode;
    selectedThemes?: string[];
    answers: AnswersMap;
    isComplete: boolean;
    answeredCount: number;
    companyName?: string | null;
    openFeedbackClean?: string | null;
    nowMs: number;
  }): SubmitResult {
    return this.tx(() => {
      const prevKey = this.db
        .prepare('SELECT submission_id FROM submission_keys WHERE email_hmac = ?')
        .get(input.emailHmac) as { submission_id: string } | undefined;
      if (prevKey) {
        const existing = this.db
          .prepare('SELECT is_complete, answered_count FROM submissions WHERE submission_id = ?')
          .get(prevKey.submission_id) as { is_complete: number; answered_count: number } | undefined;
        return {
          alreadySubmitted: true,
          submissionId: prevKey.submission_id,
          isComplete: existing ? existing.is_complete === 1 : input.isComplete,
          answeredCount: existing ? existing.answered_count : input.answeredCount,
        };
      }

      const submissionId = crypto.randomUUID();
      const enr = this.db
        .prepare('SELECT returned FROM enrollments WHERE email_hmac = ?')
        .get(input.emailHmac) as { returned: number } | undefined;
      const returned = enr?.returned === 1 ? 1 : 0;

      // Resolve company name from explicit payload or previously saved draft company name
      let finalCompany: string | null = input.companyName ?? null;
      if (!finalCompany) {
        const dc = this.db
          .prepare('SELECT company_name FROM draft_company_names WHERE email_hmac = ?')
          .get(input.emailHmac) as { company_name: string } | undefined;
        if (dc) finalCompany = dc.company_name;
      }

      const defaultScope: ScopeMode = input.defaultScope ?? 'enterprise';
      const depthMode: DepthMode = input.depthMode ?? 'fast';
      const selectedThemes = input.selectedThemes ?? [];

      this.db
        .prepare(
          `INSERT INTO submissions (submission_id, format_id, respondent_type, default_scope, depth_mode, selected_themes_json, answers_json, is_complete, answered_count, returned, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          submissionId,
          input.formatId,
          input.respondentType,
          defaultScope,
          depthMode,
          JSON.stringify(selectedThemes),
          JSON.stringify(input.answers),
          input.isComplete ? 1 : 0,
          input.answeredCount,
          returned,
          input.nowMs
        );
      this.db
        .prepare('INSERT INTO submission_keys (email_hmac, submission_id, created_at) VALUES (?, ?, ?)')
        .run(input.emailHmac, submissionId, input.nowMs);

      if (finalCompany) {
        this.db
          .prepare('INSERT INTO company_names (submission_id, format_id, company_name, created_at) VALUES (?, ?, ?, ?)')
          .run(submissionId, input.formatId, finalCompany, input.nowMs);
      }

      // Open feedback is stored WITHOUT email_hmac and WITHOUT submission_id (strict unlinkability)
      if (input.openFeedbackClean) {
        this.db
          .prepare('INSERT INTO open_feedback_entries (feedback_id, format_id, text_clean, created_at) VALUES (?, ?, ?, ?)')
          .run(crypto.randomUUID(), input.formatId, input.openFeedbackClean, input.nowMs);
      }

      // Clear draft once submitted
      this.db.prepare('DELETE FROM drafts WHERE email_hmac = ?').run(input.emailHmac);
      this.db.prepare('DELETE FROM draft_company_names WHERE email_hmac = ?').run(input.emailHmac);
      this.bumpWrites();

      return {
        alreadySubmitted: false,
        submissionId,
        isComplete: input.isComplete,
        answeredCount: input.answeredCount,
      };
    });
  }

  listSubmissions(formatId: FormatId): StoredSubmission[] {
    const rows = this.db
      .prepare(
        'SELECT submission_id, format_id, respondent_type, default_scope, depth_mode, selected_themes_json, answers_json, is_complete, answered_count, returned, created_at FROM submissions WHERE format_id = ?'
      )
      .all(formatId) as {
      submission_id: string;
      format_id: string;
      respondent_type: string | null;
      default_scope: string;
      depth_mode: string;
      selected_themes_json: string;
      answers_json: string;
      is_complete: number;
      answered_count: number;
      returned: number;
      created_at: number;
    }[];
    return rows.map((r) => ({
      submissionId: r.submission_id,
      formatId: isFormatId(r.format_id) ? r.format_id : formatId,
      respondentType: r.respondent_type,
      defaultScope: isScopeMode(r.default_scope) ? r.default_scope : 'enterprise',
      depthMode: isDepthMode(r.depth_mode) ? r.depth_mode : 'fast',
      selectedThemes: parseStringArray(r.selected_themes_json),
      answers: JSON.parse(r.answers_json) as AnswersMap,
      isComplete: r.is_complete === 1,
      answeredCount: r.answered_count,
      returned: r.returned === 1,
      createdAt: r.created_at,
    }));
  }

  listOpenFeedback(formatId: FormatId): OpenFeedbackRecord[] {
    // Ordered by random UUID (feedback_id), never by created_at, to prevent submission-order correlation.
    const rows = this.db
      .prepare('SELECT feedback_id, text_clean, created_at FROM open_feedback_entries WHERE format_id = ? ORDER BY feedback_id ASC')
      .all(formatId) as { feedback_id: string; text_clean: string; created_at: number }[];
    return rows.map((r) => ({
      feedbackId: r.feedback_id,
      textClean: r.text_clean,
      createdAt: r.created_at,
    }));
  }

  getOpenFeedbackCount(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS c FROM open_feedback_entries WHERE format_id = ?')
      .get(this.getFormat()) as { c: number };
    return row.c || 0;
  }

  getFunnelCounts(): { enrolled: number; returnedWithin30m: number; openFeedbackCount: number } {
    const row = this.db
      .prepare('SELECT COUNT(*) AS enrolled, SUM(CASE WHEN returned = 1 THEN 1 ELSE 0 END) AS returned FROM enrollments')
      .get() as { enrolled: number; returned: number | null };
    return {
      enrolled: row.enrolled || 0,
      returnedWithin30m: row.returned || 0,
      openFeedbackCount: this.getOpenFeedbackCount(),
    };
  }

  getCompanyNameCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS c FROM company_names').get() as { c: number };
    return row.c || 0;
  }

  getAnalysis(): PollAnalysisDossier | null {
    const raw = this.getMeta('analysis_json');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PollAnalysisDossier;
    } catch {
      return null;
    }
  }

  setAnalysis(dossier: PollAnalysisDossier | null): void {
    this.tx(() => {
      if (dossier === null) {
        this.db.prepare("DELETE FROM poll_meta WHERE key = 'analysis_json'").run();
      } else {
        this.setMeta('analysis_json', JSON.stringify(dossier));
      }
      this.bumpWrites();
    });
  }

  reset(opts: { formatId?: FormatId; nowMs?: number } = {}): void {
    const nowMs = opts.nowMs ?? Date.now();
    this.tx(() => {
      this.db.exec(`
        DELETE FROM enrollments;
        DELETE FROM drafts;
        DELETE FROM draft_company_names;
        DELETE FROM submission_keys;
        DELETE FROM submissions;
        DELETE FROM company_names;
        DELETE FROM open_feedback_entries;
        DELETE FROM poll_meta WHERE key = 'analysis_json';
      `);
      if (opts.formatId && isFormatId(opts.formatId)) {
        this.setMeta('format', opts.formatId);
      }
      this.setMeta('status', 'open');
      this.setMeta('opened_at', new Date(nowMs).toISOString());
      this.bumpWrites();
    });
  }

  purgeEmails(opts: { includeCompanies?: boolean; includeOpenAnswers?: boolean; nowMs?: number } = {}): PurgeResult {
    const nowMs = opts.nowMs ?? Date.now();
    return this.tx(() => {
      const enrollments = Number(this.db.prepare('DELETE FROM enrollments').run().changes || 0);
      const drafts = Number(this.db.prepare('DELETE FROM drafts').run().changes || 0);
      this.db.prepare('DELETE FROM draft_company_names').run();
      const sessions = Number(this.db.prepare('DELETE FROM sessions WHERE is_admin = 0').run().changes || 0);
      this.db.prepare('DELETE FROM auth_tx').run();
      const submissionKeys = Number(this.db.prepare('DELETE FROM submission_keys').run().changes || 0);
      let companyNames = 0;
      if (opts.includeCompanies) {
        companyNames = Number(this.db.prepare('DELETE FROM company_names').run().changes || 0);
      }
      let openAnswers = 0;
      if (opts.includeOpenAnswers) {
        openAnswers = Number(this.db.prepare('DELETE FROM open_feedback_entries').run().changes || 0);
      }
      this.setMeta('purged_at', new Date(nowMs).toISOString());
      this.bumpWrites();
      return { enrollments, drafts, sessions, submissionKeys, companyNames, openAnswers };
    });
  }

  vacuumInto(destPath: string): void {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.rmSync(destPath, { force: true });
    this.db.exec("VACUUM INTO '" + destPath.replace(/'/g, "''") + "'");
  }

  close(): void {
    this.db.close();
  }
}
