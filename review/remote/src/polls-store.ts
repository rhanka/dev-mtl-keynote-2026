// Shared SQLite store for the /dev/mtl 2026 live poll inside feedbacks' comments.db (all tables prefixed polls_).
// Reuses the single SQLite connection from db.ts (no extra PVC, no S3 bucket):
//   - Email HMACs live ONLY in polls_enrollments, polls_drafts, polls_draft_company_names, polls_submission_keys.
//   - Anonymous responses live in polls_submissions (no email, no company_name, no open_feedback).
//   - Optional company_name lives in polls_company_names (never returned by any public API).
//   - Optional scrubbed open_feedback lives in polls_open_feedback (NO email_hmac, NO submission_id).
//   - Engram v2 graph snapshots live in polls_engram_snapshots (replaces S3 graph uploads).
import crypto from 'node:crypto';
import { DEFAULT_FORMAT, isDepthMode, isFormatId, isScopeMode } from '../../../polls/server/src/analytics.ts';
import type { AnswersMap, DepthMode, FormatId, ScopeMode, StoredSubmission } from '../../../polls/server/src/analytics.ts';
import type { PollAnalysisDossier } from '../../../polls/server/src/analysis.ts';
import { DEFAULT_POLL_MODE, isPollMode } from '../../../polls/server/src/ops.ts';
import type { BackupPayload, PollMode } from '../../../polls/server/src/ops.ts';
import { bumpDataVersion, ensurePollsSchema, tx } from './db.ts';
import type { Db } from './db.ts';
import type { RemoteEngramGraph } from './engram.ts';

export type PollStatus = 'open' | 'closed';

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

export type EngramSnapshotRecord = {
  id: number;
  formatId: FormatId;
  rev: number;
  isFinal: boolean;
  createdAt: string;
  graph: RemoteEngramGraph;
};

export type PurgeResult = {
  enrollments: number;
  drafts: number;
  submissionKeys: number;
  companyNames: number;
  openAnswers: number;
};

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export class SharedSqlitePollStore {
  readonly db: Db;

  constructor(db: Db, defaultFormat: FormatId = DEFAULT_FORMAT) {
    this.db = db;
    ensurePollsSchema(db);
    this.db.prepare('INSERT OR IGNORE INTO polls_meta (key, value) VALUES (?, ?)').run('format', defaultFormat);
    this.db.prepare('INSERT OR IGNORE INTO polls_meta (key, value) VALUES (?, ?)').run('status', 'open');
    this.db.prepare('INSERT OR IGNORE INTO polls_meta (key, value) VALUES (?, ?)').run('writes', '0');
  }

  /**
   * Resolves the HMAC secret for participant emails without requiring a new k8s Secret:
   *   1) explicit EMAIL_HMAC_SECRET env var if set;
   *   2) derived via HMAC-SHA256 from fallbackSeed (e.g. OIDC_CLIENT_SECRET) if set;
   *   3) auto-generated 32-byte random hex key persisted in polls_meta on the existing PVC.
   */
  ensureHmacSecret(explicitSecret?: string, fallbackSeed?: string): { secret: string; source: 'env' | 'derived' | 'db' } {
    const direct = (explicitSecret || '').trim();
    if (direct) return { secret: direct, source: 'env' };
    const seed = (fallbackSeed || '').trim();
    if (seed) {
      return {
        secret: crypto.createHmac('sha256', seed).update('keynote-polls-email-hmac-v1').digest('hex'),
        source: 'derived',
      };
    }
    const existing = this.getMeta('email_hmac_secret');
    if (existing) return { secret: existing, source: 'db' };
    const generated = crypto.randomBytes(32).toString('hex');
    this.db.prepare('INSERT OR IGNORE INTO polls_meta (key, value) VALUES (?, ?)').run('email_hmac_secret', generated);
    return { secret: this.getMeta('email_hmac_secret') || generated, source: 'db' };
  }

  private bumpWrites(): void {
    this.db
      .prepare(
        "INSERT INTO polls_meta (key, value) VALUES ('writes', '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)"
      )
      .run();
    bumpDataVersion(this.db);
  }

  private getMeta(key: string): string | null {
    const r = this.db.prepare('SELECT value FROM polls_meta WHERE key = ?').get(key) as { value: string } | undefined;
    return r ? r.value : null;
  }

  private setMeta(key: string, value: string): void {
    this.db
      .prepare('INSERT INTO polls_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value);
  }

  getFormat(): FormatId {
    const raw = this.getMeta('format');
    return isFormatId(raw) ? raw : DEFAULT_FORMAT;
  }

  setFormat(formatId: FormatId): void {
    tx(this.db, () => {
      this.setMeta('format', formatId);
      this.bumpWrites();
    });
  }

  getStatus(): PollStatus {
    return this.getMeta('status') === 'closed' ? 'closed' : 'open';
  }

  setStatus(status: PollStatus, nowMs: number): void {
    tx(this.db, () => {
      this.setMeta('status', status);
      this.setMeta(status === 'open' ? 'opened_at' : 'closed_at', new Date(nowMs).toISOString());
      this.bumpWrites();
    });
  }

  getDataVersion(): number {
    return Number(this.getMeta('writes') || '0') || 0;
  }

  recordEnrollment(
    emailHmac: string,
    nowMs: number,
    windowMs: number,
    sessionCreatedAtMs?: number
  ): { returned: boolean; expiresAt: number } {
    return tx(this.db, () => {
      const existing = this.db
        .prepare('SELECT first_seen_at, returned, expires_at FROM polls_enrollments WHERE email_hmac = ?')
        .get(emailHmac) as { first_seen_at: number; returned: number; expires_at: number } | undefined;
      if (!existing) {
        const expiresAt = nowMs + windowMs;
        this.db
          .prepare(
            'INSERT INTO polls_enrollments (email_hmac, first_seen_at, last_seen_at, returned, expires_at) VALUES (?, ?, ?, 0, ?)'
          )
          .run(emailHmac, nowMs, nowMs, expiresAt);
        this.bumpWrites();
        return { returned: false, expiresAt };
      }
      const isReturn =
        existing.expires_at > nowMs &&
        (sessionCreatedAtMs !== undefined ? sessionCreatedAtMs > existing.first_seen_at : nowMs > existing.first_seen_at);
      const nextReturned = existing.returned === 1 || isReturn ? 1 : 0;
      const nextExpires = existing.expires_at > nowMs ? existing.expires_at : nowMs + windowMs;
      this.db
        .prepare('UPDATE polls_enrollments SET last_seen_at = ?, returned = ?, expires_at = ? WHERE email_hmac = ?')
        .run(nowMs, nextReturned, nextExpires, emailHmac);
      return { returned: nextReturned === 1, expiresAt: nextExpires };
    });
  }

  sweepExpired(nowMs: number): void {
    this.db.prepare('DELETE FROM polls_drafts WHERE expires_at <= ?').run(nowMs);
    this.db.prepare('DELETE FROM polls_draft_company_names WHERE expires_at <= ?').run(nowMs);
  }

  getDraftCompanyName(emailHmac: string, nowMs: number): string | null {
    const row = this.db
      .prepare('SELECT company_name FROM polls_draft_company_names WHERE email_hmac = ? AND expires_at > ?')
      .get(emailHmac, nowMs) as { company_name: string } | undefined;
    return row ? row.company_name : null;
  }

  getDraft(emailHmac: string, nowMs: number): DraftRecord | null {
    const row = this.db
      .prepare(
        'SELECT format_id, default_scope, depth_mode, selected_themes_json, answers_json, q_index, updated_at, expires_at FROM polls_drafts WHERE email_hmac = ?'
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
      this.db.prepare('DELETE FROM polls_drafts WHERE email_hmac = ?').run(emailHmac);
      this.db.prepare('DELETE FROM polls_draft_company_names WHERE email_hmac = ?').run(emailHmac);
      return null;
    }
    const comp = this.db
      .prepare('SELECT 1 FROM polls_draft_company_names WHERE email_hmac = ? AND expires_at > ?')
      .get(emailHmac, nowMs);
    const enr = this.db
      .prepare('SELECT returned FROM polls_enrollments WHERE email_hmac = ?')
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
    return tx(this.db, () => {
      const existing = this.db
        .prepare('SELECT expires_at FROM polls_drafts WHERE email_hmac = ?')
        .get(emailHmac) as { expires_at: number } | undefined;
      const expiresAt =
        existing && existing.expires_at > input.nowMs ? existing.expires_at : input.nowMs + input.ttlMs;
      const defaultScope = input.defaultScope ?? null;
      const depthMode: DepthMode = input.depthMode ?? 'fast';
      const selectedThemes = input.selectedThemes ?? [];

      this.db
        .prepare(
          `INSERT INTO polls_drafts (email_hmac, format_id, default_scope, depth_mode, selected_themes_json, answers_json, q_index, updated_at, expires_at)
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
              `INSERT INTO polls_draft_company_names (email_hmac, company_name, expires_at)
               VALUES (?, ?, ?)
               ON CONFLICT(email_hmac) DO UPDATE SET company_name = excluded.company_name, expires_at = excluded.expires_at`
            )
            .run(emailHmac, input.companyName, expiresAt);
        } else {
          this.db.prepare('DELETE FROM polls_draft_company_names WHERE email_hmac = ?').run(emailHmac);
        }
      }
      const comp = this.db
        .prepare('SELECT 1 FROM polls_draft_company_names WHERE email_hmac = ? AND expires_at > ?')
        .get(emailHmac, input.nowMs);
      const enr = this.db
        .prepare('SELECT returned FROM polls_enrollments WHERE email_hmac = ?')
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
    const r = this.db.prepare('SELECT 1 FROM polls_submission_keys WHERE email_hmac = ?').get(emailHmac);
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
    /** Synthetic participant (rehearsal simulation or load injector). */
    simulated?: boolean;
  }): SubmitResult {
    return tx(this.db, () => {
      const prevKey = this.db
        .prepare('SELECT submission_id FROM polls_submission_keys WHERE email_hmac = ?')
        .get(input.emailHmac) as { submission_id: string } | undefined;
      if (prevKey) {
        const existing = this.db
          .prepare('SELECT is_complete, answered_count FROM polls_submissions WHERE submission_id = ?')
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
        .prepare('SELECT returned FROM polls_enrollments WHERE email_hmac = ?')
        .get(input.emailHmac) as { returned: number } | undefined;
      const returned = enr?.returned === 1 ? 1 : 0;

      let finalCompany: string | null = input.companyName ?? null;
      if (!finalCompany) {
        const dc = this.db
          .prepare('SELECT company_name FROM polls_draft_company_names WHERE email_hmac = ?')
          .get(input.emailHmac) as { company_name: string } | undefined;
        if (dc) finalCompany = dc.company_name;
      }

      const defaultScope: ScopeMode = input.defaultScope ?? 'enterprise';
      const depthMode: DepthMode = input.depthMode ?? 'fast';
      const selectedThemes = input.selectedThemes ?? [];

      this.db
        .prepare(
          `INSERT INTO polls_submissions (submission_id, format_id, respondent_type, default_scope, depth_mode, selected_themes_json, answers_json, is_complete, answered_count, returned, created_at, simulated)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
          input.nowMs,
          input.simulated ? 1 : 0
        );
      this.db
        .prepare('INSERT INTO polls_submission_keys (email_hmac, submission_id, created_at) VALUES (?, ?, ?)')
        .run(input.emailHmac, submissionId, input.nowMs);

      if (finalCompany) {
        this.db
          .prepare('INSERT INTO polls_company_names (submission_id, format_id, company_name, created_at) VALUES (?, ?, ?, ?)')
          .run(submissionId, input.formatId, finalCompany, input.nowMs);
      }

      // Open feedback is stored WITHOUT email_hmac and WITHOUT submission_id (strict unlinkability)
      if (input.openFeedbackClean) {
        this.db
          .prepare('INSERT INTO polls_open_feedback (feedback_id, format_id, text_clean, created_at, simulated) VALUES (?, ?, ?, ?, ?)')
          .run(crypto.randomUUID(), input.formatId, input.openFeedbackClean, input.nowMs, input.simulated ? 1 : 0);
      }

      this.db.prepare('DELETE FROM polls_drafts WHERE email_hmac = ?').run(input.emailHmac);
      this.db.prepare('DELETE FROM polls_draft_company_names WHERE email_hmac = ?').run(input.emailHmac);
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
        'SELECT submission_id, format_id, respondent_type, default_scope, depth_mode, selected_themes_json, answers_json, is_complete, answered_count, returned, created_at FROM polls_submissions WHERE format_id = ?'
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
      .prepare('SELECT feedback_id, text_clean, created_at FROM polls_open_feedback WHERE format_id = ? ORDER BY feedback_id ASC')
      .all(formatId) as { feedback_id: string; text_clean: string; created_at: number }[];
    return rows.map((r) => ({
      feedbackId: r.feedback_id,
      textClean: r.text_clean,
      createdAt: r.created_at,
    }));
  }

  getOpenFeedbackCount(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS c FROM polls_open_feedback WHERE format_id = ?')
      .get(this.getFormat()) as { c: number };
    return row.c || 0;
  }

  getFunnelCounts(): { enrolled: number; returnedWithin30m: number; openFeedbackCount: number } {
    const row = this.db
      .prepare('SELECT COUNT(*) AS enrolled, SUM(CASE WHEN returned = 1 THEN 1 ELSE 0 END) AS returned FROM polls_enrollments')
      .get() as { enrolled: number; returned: number | null };
    return {
      enrolled: row.enrolled || 0,
      returnedWithin30m: row.returned || 0,
      openFeedbackCount: this.getOpenFeedbackCount(),
    };
  }

  /** Report by e-mail (results page): explicit opt-in, one row per address, capped. */
  addReportSubscriber(email: string, lang: 'fr' | 'en', nowMs: number, max = 5000): { added: boolean; full: boolean } {
    return tx(this.db, () => {
      if (this.db.prepare('SELECT 1 FROM polls_report_subscribers WHERE email = ?').get(email)) return { added: false, full: false };
      if (this.getReportSubscriberCount() >= max) return { added: false, full: true };
      this.db.prepare('INSERT INTO polls_report_subscribers (email, lang, created_at) VALUES (?, ?, ?)').run(email, lang, nowMs);
      return { added: true, full: false };
    });
  }

  getReportSubscriberCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS c FROM polls_report_subscribers').get() as { c: number };
    return row.c || 0;
  }

  listReportSubscribers(): { email: string; lang: string; createdAt: number }[] {
    const rows = this.db.prepare('SELECT email, lang, created_at FROM polls_report_subscribers ORDER BY created_at ASC, email ASC').all() as { email: string; lang: string; created_at: number }[];
    return rows.map((r) => ({ email: r.email, lang: r.lang, createdAt: r.created_at }));
  }

  removeReportSubscriber(email: string): boolean {
    return Number(this.db.prepare('DELETE FROM polls_report_subscribers WHERE email = ?').run(email).changes || 0) > 0;
  }

  getCompanyNameCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS c FROM polls_company_names').get() as { c: number };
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
    tx(this.db, () => {
      if (dossier === null) {
        this.db.prepare("DELETE FROM polls_meta WHERE key = 'analysis_json'").run();
      } else {
        this.setMeta('analysis_json', JSON.stringify(dossier));
      }
      this.bumpWrites();
    });
  }

  /** Persists an Engram v2 graph snapshot inside SQLite (replaces S3 graph uploads). */
  saveEngramSnapshot(
    formatId: FormatId,
    rev: number,
    graph: RemoteEngramGraph,
    opts: { isFinal: boolean; nowMs: number }
  ): EngramSnapshotRecord {
    const createdAt = new Date(opts.nowMs).toISOString();
    const isFinalInt = opts.isFinal ? 1 : 0;
    const json = JSON.stringify(graph);
    return tx(this.db, () => {
      this.db
        .prepare('DELETE FROM polls_engram_snapshots WHERE format_id = ? AND rev = ? AND is_final = ?')
        .run(formatId, rev, isFinalInt);
      const info = this.db
        .prepare(
          'INSERT INTO polls_engram_snapshots (format_id, rev, is_final, created_at, graph_json) VALUES (?, ?, ?, ?, ?)'
        )
        .run(formatId, rev, isFinalInt, createdAt, json);
      // Keep the 20 latest intermediate snapshots plus all final snapshots
      this.db
        .prepare(
          `DELETE FROM polls_engram_snapshots
           WHERE format_id = ? AND is_final = 0
             AND id NOT IN (SELECT id FROM polls_engram_snapshots WHERE format_id = ? AND is_final = 0 ORDER BY id DESC LIMIT 20)`
        )
        .run(formatId, formatId);
      return {
        id: Number(info.lastInsertRowid),
        formatId,
        rev,
        isFinal: opts.isFinal,
        createdAt,
        graph,
      };
    });
  }

  getEngramSnapshot(formatId: FormatId, rev?: number): EngramSnapshotRecord | null {
    const row = (
      rev !== undefined
        ? this.db
            .prepare(
              'SELECT id, format_id, rev, is_final, created_at, graph_json FROM polls_engram_snapshots WHERE format_id = ? AND rev = ? ORDER BY is_final DESC, id DESC LIMIT 1'
            )
            .get(formatId, rev)
        : this.db
            .prepare(
              'SELECT id, format_id, rev, is_final, created_at, graph_json FROM polls_engram_snapshots WHERE format_id = ? ORDER BY id DESC LIMIT 1'
            )
            .get(formatId)
    ) as
      | { id: number; format_id: string; rev: number; is_final: number; created_at: string; graph_json: string }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      formatId: isFormatId(row.format_id) ? row.format_id : formatId,
      rev: row.rev,
      isFinal: row.is_final === 1,
      createdAt: row.created_at,
      graph: JSON.parse(row.graph_json) as RemoteEngramGraph,
    };
  }

  listEngramSnapshots(formatId: FormatId): Array<{ id: number; formatId: FormatId; rev: number; isFinal: boolean; createdAt: string }> {
    const rows = this.db
      .prepare('SELECT id, format_id, rev, is_final, created_at FROM polls_engram_snapshots WHERE format_id = ? ORDER BY id DESC')
      .all(formatId) as { id: number; format_id: string; rev: number; is_final: number; created_at: string }[];
    return rows.map((r) => ({
      id: r.id,
      formatId: isFormatId(r.format_id) ? r.format_id : formatId,
      rev: r.rev,
      isFinal: r.is_final === 1,
      createdAt: r.created_at,
    }));
  }

  // ---------- mode (rehearsal | live), synthetic rows, backups ----------

  getMode(): PollMode {
    const raw = this.getMeta('mode');
    return isPollMode(raw) ? raw : DEFAULT_POLL_MODE;
  }

  getModeInfo(): { mode: PollMode; changedAt: string | null; liveSince: string | null } {
    return { mode: this.getMode(), changedAt: this.getMeta('mode_changed_at'), liveSince: this.getMeta('live_since') };
  }

  setMode(mode: PollMode, nowMs: number): void {
    tx(this.db, () => {
      const iso = new Date(nowMs).toISOString();
      this.setMeta('mode', mode);
      this.setMeta('mode_changed_at', iso);
      if (mode === 'live') this.setMeta('live_since', iso);
      else this.db.prepare("DELETE FROM polls_meta WHERE key = 'live_since'").run();
      this.bumpWrites();
    });
  }

  getSimulatedCount(formatId: FormatId = this.getFormat()): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS c FROM polls_submissions WHERE format_id = ? AND simulated = 1')
      .get(formatId) as { c: number };
    return row.c || 0;
  }

  /** Removes the synthetic participants only (their rows, open answers, drafts, enrollments and keys). */
  purgeSimulated(): { submissions: number; openAnswers: number; enrollments: number } {
    return tx(this.db, () => {
      const submissions = Number(this.db.prepare('DELETE FROM polls_submissions WHERE simulated = 1').run().changes || 0);
      const openAnswers = Number(this.db.prepare('DELETE FROM polls_open_feedback WHERE simulated = 1').run().changes || 0);
      const enrollments = Number(this.db.prepare("DELETE FROM polls_enrollments WHERE email_hmac LIKE 'sim:%'").run().changes || 0);
      this.db.prepare("DELETE FROM polls_drafts WHERE email_hmac LIKE 'sim:%'").run();
      this.db.prepare("DELETE FROM polls_submission_keys WHERE email_hmac LIKE 'sim:%'").run();
      this.db.prepare('DELETE FROM polls_engram_snapshots').run();
      this.db.prepare("DELETE FROM polls_meta WHERE key = 'analysis_json'").run();
      this.bumpWrites();
      return { submissions, openAnswers, enrollments };
    });
  }

  /** Anonymous export for a backup: responses (with the simulated flag), scrubbed open answers, analysis. No HMAC, no company name. */
  exportBackup(): BackupPayload {
    const formatId = this.getFormat();
    const rows = this.db
      .prepare('SELECT submission_id, simulated FROM polls_submissions WHERE format_id = ?')
      .all(formatId) as { submission_id: string; simulated: number }[];
    const simById = new Map(rows.map((r) => [r.submission_id, r.simulated === 1]));
    const submissions = this.listSubmissions(formatId).map((s) => ({ ...s, simulated: simById.get(s.submissionId) === true }));
    const openFeedback = (
      this.db
        .prepare('SELECT text_clean, simulated FROM polls_open_feedback WHERE format_id = ? ORDER BY feedback_id ASC')
        .all(formatId) as { text_clean: string; simulated: number }[]
    ).map((r) => ({ text: r.text_clean, simulated: r.simulated === 1 }));
    const simulated = submissions.filter((s) => s.simulated).length;
    const enrollments = (this.db.prepare('SELECT COUNT(*) AS c FROM polls_enrollments').get() as { c: number }).c || 0;
    return {
      formatId,
      status: this.getStatus(),
      mode: this.getMode(),
      rev: this.getDataVersion(),
      submissions,
      openFeedback,
      analysis: this.getAnalysis(),
      counts: {
        submissions: submissions.length,
        simulated,
        real: submissions.length - simulated,
        openFeedback: openFeedback.length,
        companyNames: this.getCompanyNameCount(),
        enrollments,
      },
    };
  }

  reset(opts: { formatId?: FormatId; nowMs?: number } = {}): void {
    const nowMs = opts.nowMs ?? Date.now();
    tx(this.db, () => {
      this.db.exec(`
        DELETE FROM polls_enrollments;
        DELETE FROM polls_drafts;
        DELETE FROM polls_draft_company_names;
        DELETE FROM polls_submission_keys;
        DELETE FROM polls_submissions;
        DELETE FROM polls_company_names;
        DELETE FROM polls_open_feedback;
        DELETE FROM polls_engram_snapshots;
        DELETE FROM polls_meta WHERE key = 'analysis_json';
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
    return tx(this.db, () => {
      const enrollments = Number(this.db.prepare('DELETE FROM polls_enrollments').run().changes || 0);
      const drafts = Number(this.db.prepare('DELETE FROM polls_drafts').run().changes || 0);
      this.db.prepare('DELETE FROM polls_draft_company_names').run();
      const submissionKeys = Number(this.db.prepare('DELETE FROM polls_submission_keys').run().changes || 0);
      let companyNames = 0;
      if (opts.includeCompanies) {
        companyNames = Number(this.db.prepare('DELETE FROM polls_company_names').run().changes || 0);
      }
      let openAnswers = 0;
      if (opts.includeOpenAnswers) {
        openAnswers = Number(this.db.prepare('DELETE FROM polls_open_feedback').run().changes || 0);
      }
      this.setMeta('purged_at', new Date(nowMs).toISOString());
      this.bumpWrites();
      return { enrollments, drafts, submissionKeys, companyNames, openAnswers };
    });
  }
}
