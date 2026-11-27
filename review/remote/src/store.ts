// SqliteCommentStore: the `CommentStore` port of @sentropic/comments (0.3.3) over the `comments` table.
// Same semantics as review/file-store.mjs (and the package's InMemoryCommentStore): tenant + workspace scoping, flat
// threads (rows sharing `threadId`), per-row edit and hard delete, cascading setState / assign, order createdAt ASC
// then id ASC. Each row keeps the contract's `Comment` as JSON, next to the columns the queries filter on.
//
// Moderation (owner decision, 2026-11-27), beyond the port: with the `moderation` option, a row is written 'pending' and
// is read only by its author and by the moderators until one of them approves it; the public listings hold 'approved'
// rows only. The status lives in the `status` column (not in the JSON); a row that is not 'approved' is returned with
// a `moderation` field ('pending' | 'rejected'), an approved one is returned exactly as the contract's `Comment`.
import crypto from 'node:crypto';
import { CommentNotFoundError, ThreadNotFoundError } from '@sentropic/comments';
import type { Comment, CommentStore, CommentThreadSummary, NewComment, TargetQuery } from '@sentropic/comments';
import { bumpDataVersion, tx } from './db.ts';
import type { Db } from './db.ts';

type Tenant = { tenantId: string; workspaceId: string; userId?: string };
export type ModerationStatus = 'pending' | 'approved' | 'rejected';
export type ModeratedComment = Comment & { moderation?: 'pending' | 'rejected' };
type Options = { db: Db; now?: () => Date; labelOf?: (userId: string) => string | undefined; moderation?: { isModerator: (userId: string) => boolean } };

const byCreatedThenId = (a: Comment, b: Comment) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const matches = (target: Comment['target'], q: { kind: string; id: string; sectionKey?: string }) =>
  target.kind === q.kind && target.id === q.id && (q.sectionKey === undefined || target.sectionKey === q.sectionKey);

export class SqliteCommentStore implements CommentStore {
  db: Db; now: () => Date; labelOf: (userId: string) => string | undefined; mod: { isModerator: (userId: string) => boolean } | undefined;
  constructor(options: Options) { this.db = options.db; this.now = options.now || (() => new Date()); this.labelOf = options.labelOf || (() => undefined); this.mod = options.moderation; }

  /** Every matching row, whatever its status (the callers filter with `seen`). */
  private rows(sql: string, ...args: string[]): ModeratedComment[] {
    return (this.db.prepare(sql).all(...args) as { json: string; status: string }[]).map((r) => {
      const c = JSON.parse(r.json) as ModeratedComment; if (r.status === 'pending' || r.status === 'rejected') c.moderation = r.status; return c;
    }).sort(byCreatedThenId);
  }
  private moderates(tenant: Tenant): boolean { return !!this.mod && !!tenant.userId && this.mod.isModerator(tenant.userId); }
  /** What `tenant.userId` may read: approved rows, their own, and everything for a moderator. */
  private seen(tenant: Tenant, list: ModeratedComment[]): ModeratedComment[] {
    if (!this.mod || this.moderates(tenant)) return list;
    return list.filter((c) => c.moderation === undefined || (!!tenant.userId && c.author.id === tenant.userId));
  }
  private thread(tenant: Tenant, threadId: string, all = false): ModeratedComment[] {
    const list = this.rows('SELECT json, status FROM comments WHERE tenant_id = ? AND workspace_id = ? AND thread_id = ?', tenant.tenantId, tenant.workspaceId, threadId);
    return all ? list : this.seen(tenant, list);
  }
  private save(c: ModeratedComment): void {
    const { moderation, ...plain } = c;
    this.db.prepare('UPDATE comments SET json = ?, status = ? WHERE id = ?').run(JSON.stringify(plain), moderation || 'approved', c.id); bumpDataVersion(this.db);
  }

  async add(tenant: Tenant, input: NewComment): Promise<Comment> {
    return tx(this.db, () => {
      let threadId = input.threadId;
      if (threadId !== undefined) {
        if (!this.thread(tenant, threadId).some((r) => matches(r.target, { kind: input.target.kind, id: input.target.id }))) throw new ThreadNotFoundError(threadId);
      } else threadId = 'thr_' + crypto.randomUUID();
      const label = input.author.displayLabel ?? this.labelOf(input.author.id);
      const c = { id: 'cmt_' + crypto.randomUUID(), tenant: { tenantId: tenant.tenantId, workspaceId: tenant.workspaceId, ...(tenant.userId ? { userId: tenant.userId } : {}) },
        target: { ...input.target }, threadId, author: { ...input.author, ...(label ? { displayLabel: label } : {}) }, state: 'open', body: input.body, createdAt: this.now().toISOString() } as ModeratedComment;
      // Moderated: 'pending' until a moderator approves it; what a moderator writes needs nobody else's approval.
      const status: ModerationStatus = this.mod && !this.mod.isModerator(input.author.id) ? 'pending' : 'approved';
      if (input.assignedTo !== undefined) (c as { assignedTo?: string }).assignedTo = input.assignedTo;
      if (input.provenance) (c as { provenance?: unknown }).provenance = { ...input.provenance };
      this.db.prepare('INSERT INTO comments (id, tenant_id, workspace_id, target_kind, target_id, thread_id, created_at, json, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(c.id, tenant.tenantId, tenant.workspaceId, c.target.kind, c.target.id, c.threadId, c.createdAt, JSON.stringify(c), status);
      bumpDataVersion(this.db);
      if (status === 'pending') c.moderation = 'pending';
      return c;
    });
  }
  async get(tenant: Tenant, id: string): Promise<Comment | null> {
    return this.seen(tenant, this.rows('SELECT json, status FROM comments WHERE tenant_id = ? AND workspace_id = ? AND id = ?', tenant.tenantId, tenant.workspaceId, id))[0] || null;
  }
  async edit(tenant: Tenant, id: string, patch: { body?: string }): Promise<Comment> {
    return tx(this.db, () => {
      const c = this.seen(tenant, this.rows('SELECT json, status FROM comments WHERE tenant_id = ? AND workspace_id = ? AND id = ?', tenant.tenantId, tenant.workspaceId, id))[0];
      if (!c) throw new CommentNotFoundError(id);
      // A text changed by anyone but a moderator goes back to 'pending': an approval covers the text that was read.
      if (patch.body !== undefined) { if (this.mod && patch.body !== c.body && !this.moderates(tenant)) c.moderation = 'pending'; c.body = patch.body; }
      c.updatedAt = this.now().toISOString(); this.save(c); return c;
    });
  }
  async editThread(tenant: Tenant, threadId: string, patch: { content: string; assignedTo: string }): Promise<Comment[]> {
    return this.cascade(tenant, threadId, (c) => { c.body = patch.content; c.assignedTo = patch.assignedTo; });
  }
  async delete(tenant: Tenant, id: string): Promise<void> {
    const r = this.db.prepare('DELETE FROM comments WHERE tenant_id = ? AND workspace_id = ? AND id = ?').run(tenant.tenantId, tenant.workspaceId, id);
    if (!r.changes) throw new CommentNotFoundError(id);
    bumpDataVersion(this.db);
  }
  async listByTarget(tenant: Tenant, query: TargetQuery): Promise<Comment[]> {
    return this.seen(tenant, this.rows('SELECT json, status FROM comments WHERE tenant_id = ? AND workspace_id = ? AND target_kind = ? AND target_id = ?', tenant.tenantId, tenant.workspaceId, query.kind, query.id))
      .filter((r) => matches(r.target, query) && (query.status === undefined || r.state === query.status));
  }
  async listThread(tenant: Tenant, threadId: string): Promise<Comment[]> { return this.thread(tenant, threadId); }
  async listThreadSummaries(tenant: Tenant, query: TargetQuery): Promise<CommentThreadSummary[]> {
    const rows = await this.listByTarget(tenant, { kind: query.kind, id: query.id, ...(query.sectionKey !== undefined ? { sectionKey: query.sectionKey } : {}) } as TargetQuery);
    return summarize(rows, query.status);
  }
  async setState(tenant: Tenant, threadId: string, state: 'open' | 'closed'): Promise<Comment[]> { return this.cascade(tenant, threadId, (c) => { c.state = state; }); }
  async assign(tenant: Tenant, threadId: string, assigneeId: string | null): Promise<Comment[]> {
    return this.cascade(tenant, threadId, (c) => { if (assigneeId === null) delete c.assignedTo; else c.assignedTo = assigneeId; });
  }
  /** Applies `fn` to every row of the thread (the thread-level verbs). */
  private cascade(tenant: Tenant, threadId: string, fn: (c: Comment & { assignedTo?: string }) => void): Promise<Comment[]> {
    return Promise.resolve().then(() => tx(this.db, () => {
      // The verb applies to the whole thread, rows awaiting approval included; the caller gets back what it may read.
      const rows = this.thread(tenant, threadId, true); if (!this.seen(tenant, rows).length) throw new ThreadNotFoundError(threadId);
      const at = this.now().toISOString();
      for (const c of rows) { fn(c); c.updatedAt = at; this.save(c); }
      return this.seen(tenant, rows);
    }));
  }

  // ---- beyond the port: the deck-wide listing of the comment mode (the package router is keyed by artifact) ----
  /** Thread summaries of every artifact of the workspace, with the artifact id they belong to. */
  deckThreads(tenant: Tenant): (CommentThreadSummary & { artifactId: string })[] {
    const all = this.seen(tenant, this.rows("SELECT json, status FROM comments WHERE tenant_id = ? AND workspace_id = ? AND target_kind = 'artifact'", tenant.tenantId, tenant.workspaceId));
    const by = new Map<string, Comment[]>(); for (const r of all) { const l = by.get(r.target.id); if (l) l.push(r); else by.set(r.target.id, [r]); }
    const out: (CommentThreadSummary & { artifactId: string })[] = [];
    for (const [artifactId, rows] of by) for (const s of summarize(rows, undefined)) out.push({ ...s, artifactId });
    return out;
  }

  // ---- beyond the port: moderation (the callers check that the person is a moderator) ----
  /** Every comment awaiting approval, oldest first. */
  pending(tenant: Tenant): ModeratedComment[] {
    return this.rows("SELECT json, status FROM comments WHERE tenant_id = ? AND workspace_id = ? AND status = 'pending'", tenant.tenantId, tenant.workspaceId);
  }
  pendingCount(tenant: Tenant): number {
    return (this.db.prepare("SELECT COUNT(*) AS n FROM comments WHERE tenant_id = ? AND workspace_id = ? AND status = 'pending'").get(tenant.tenantId, tenant.workspaceId) as { n: number }).n;
  }
  /** Approves or rejects one comment (either way, from any status); the text and its dates are left as they are. */
  moderate(tenant: Tenant, id: string, status: 'approved' | 'rejected'): ModeratedComment {
    return tx(this.db, () => {
      const r = this.db.prepare('UPDATE comments SET status = ? WHERE tenant_id = ? AND workspace_id = ? AND id = ?').run(status, tenant.tenantId, tenant.workspaceId, id);
      if (!r.changes) throw new CommentNotFoundError(id);
      bumpDataVersion(this.db);
      return this.rows('SELECT json, status FROM comments WHERE tenant_id = ? AND workspace_id = ? AND id = ?', tenant.tenantId, tenant.workspaceId, id)[0];
    });
  }
}

function summarize(rows: Comment[], status: 'open' | 'closed' | undefined): CommentThreadSummary[] {
  const by = new Map<string, Comment[]>(); for (const r of rows) { const l = by.get(r.threadId); if (l) l.push(r); else by.set(r.threadId, [r]); }
  const out: CommentThreadSummary[] = [];
  for (const [threadId, list] of by) {
    const root = list[0], last = list[list.length - 1], st = list.some((r) => r.state === 'closed') ? 'closed' : 'open';
    if (status !== undefined && st !== status) continue;
    const s: Record<string, unknown> = { threadId, target: { ...root.target }, rootMessage: root.body, rootMessageAt: root.createdAt, lastMessage: last.body, lastMessageAt: last.createdAt, messageCount: list.length, status: st };
    if (root.target.recordType !== undefined) s.contextType = root.target.recordType;
    if (root.target.sectionKey !== undefined) s.sectionKey = root.target.sectionKey;
    const a = list.find((r) => r.assignedTo !== undefined); if (a) s.assignee = a.assignedTo;
    out.push(s as unknown as CommentThreadSummary);
  }
  return out.sort((a, b) => (a.rootMessageAt < b.rootMessageAt ? -1 : a.rootMessageAt > b.rootMessageAt ? 1 : 0));
}
