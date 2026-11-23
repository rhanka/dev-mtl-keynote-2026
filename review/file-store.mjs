// FileCommentStore: the `CommentStore` port of @sentropic/comments (0.3.3) persisted as JSON files in the repository.
// One file per slide: review/comments/<slide>.json, where <slide> is the part of `target.id` before the first ':'
// (the deck anchors a thread on CommentTarget { kind: 'artifact', id: '<slide>:<view>', sectionKey: <anchor> }).
//
// File format (version 1):
//   {
//     "version": 1,
//     "contract": "@sentropic/comments@0.3.3 Comment[]",
//     "comments": [ Comment, ... ],     <- the rows, exactly the contract's `Comment` type; the only thing read back
//     "threads":  [ ... ]               <- derived at every write, for people and agents reading the file; never read back
//   }
// Semantics mirror the package's InMemoryCommentStore: tenant + workspace scoping, flat threads (rows sharing
// `threadId`), per-row edit and hard delete, cascading setState / assign, order createdAt ASC then id ASC.
// Files are re-read on every call, so a row edited by hand (or by an agent) is picked up without a restart.
// Step 2 (remote) replaces this class only: the HTTP router and the page keep talking to the same port.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CommentNotFoundError, ThreadNotFoundError } from '@sentropic/comments';
import { decodeAnchor } from '@sentropic/design-system-review-core';

const CONTRACT = '@sentropic/comments@0.3.3 Comment[]';
const byCreatedThenId = (a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const clone = (c) => JSON.parse(JSON.stringify(c));
const sameScope = (row, tenant) => row.tenant.tenantId === tenant.tenantId && row.tenant.workspaceId === tenant.workspaceId;
const matches = (target, q) => target.kind === q.kind && target.id === q.id && (q.sectionKey === undefined || target.sectionKey === q.sectionKey);
/** The file a target belongs to: the slide id, i.e. `target.id` up to the first ':'. */
export const slideOf = (targetId) => String(targetId).split(':')[0].replace(/[^\w-]/g, '_') || '_';

/** @implements {import('@sentropic/comments').CommentStore} */
export class FileCommentStore {
  /** @param {{ dir: string, sink?: (ev: { type: string, comment: object }) => void, now?: () => Date, describeAnchor?: (sectionKey: string) => unknown }} options */
  constructor(options) {
    this.dir = options.dir; this.sink = options.sink || (() => {}); this.now = options.now || (() => new Date());
    this.describeAnchor = options.describeAnchor || ((k) => decodeAnchor(k));
  }
  file(slide) { return path.join(this.dir, slide + '.json'); }
  read(slide) {
    try { const j = JSON.parse(fs.readFileSync(this.file(slide), 'utf8')); return Array.isArray(j.comments) ? j.comments : []; }
    catch (e) { if (e.code === 'ENOENT') return []; throw new Error('unreadable comment file ' + this.file(slide) + ': ' + e.message); }
  }
  slides() { try { return fs.readdirSync(this.dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)); } catch (e) { return []; } }
  /** Every row of the tenant, with the slide file it lives in. */
  all(tenant) { const out = []; for (const s of this.slides()) for (const row of this.read(s)) if (sameScope(row, tenant)) out.push({ slide: s, row }); return out; }
  write(slide, rows) {
    fs.mkdirSync(this.dir, { recursive: true });
    const f = this.file(slide);
    if (!rows.length) { fs.rmSync(f, { force: true }); return; }
    const sorted = rows.slice().sort(byCreatedThenId);
    const body = JSON.stringify({ version: 1, contract: CONTRACT, comments: sorted, threads: this.digest(sorted) }, null, 2) + '\n';
    const tmp = f + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, body); fs.renameSync(tmp, f);
  }
  /** Readable view of the threads of one file (derived, never read back). */
  digest(rows) {
    const by = new Map(); for (const r of rows) { if (!by.has(r.threadId)) by.set(r.threadId, []); by.get(r.threadId).push(r); }
    return [...by.entries()].map(([threadId, list]) => {
      const key = (list.find((r) => r.target.sectionKey) || {}).target?.sectionKey; let anchor = null;
      try { anchor = key ? this.describeAnchor(key) : null; } catch (e) { anchor = null; }
      return { threadId, view: String(list[0].target.id).split(':').slice(1).join(':'), state: list.some((r) => r.state === 'closed') ? 'closed' : 'open', anchor,
        messages: list.map((r) => ({ id: r.id, by: r.author.displayLabel || r.author.id, at: r.createdAt, body: r.body })) };
    });
  }
  /** The artifact ids (`<slide>:<view>`) that carry at least one comment of the tenant. */
  artifacts(tenant) { return [...new Set(this.all(tenant).filter((x) => x.row.target.kind === 'artifact').map((x) => x.row.target.id))]; }
  mutate(slide, fn) { const rows = this.read(slide); const out = fn(rows); this.write(slide, rows); return out; }
  emit(type, comment) { try { this.sink({ type, comment: clone(comment) }); } catch (e) { /* a sink never breaks a write */ } }

  async add(tenant, input) {
    const slide = slideOf(input.target.id);
    return this.mutate(slide, (rows) => {
      let threadId = input.threadId;
      if (threadId !== undefined) { if (!rows.some((r) => sameScope(r, tenant) && r.threadId === threadId && matches(r.target, { kind: input.target.kind, id: input.target.id }))) throw new ThreadNotFoundError(threadId); }
      else threadId = 'thr_' + crypto.randomUUID();
      const c = { id: 'cmt_' + crypto.randomUUID(), tenant: { ...tenant }, target: { ...input.target }, threadId, author: { ...input.author }, state: 'open', body: input.body, createdAt: this.now().toISOString() };
      if (input.assignedTo !== undefined) c.assignedTo = input.assignedTo;
      if (input.provenance) c.provenance = { ...input.provenance };
      rows.push(c); this.emit('created', c); return clone(c);
    });
  }
  async get(tenant, id) { const hit = this.all(tenant).find((x) => x.row.id === id); return hit ? clone(hit.row) : null; }
  async edit(tenant, id, patch) {
    const hit = this.all(tenant).find((x) => x.row.id === id); if (!hit) throw new CommentNotFoundError(id);
    return this.mutate(hit.slide, (rows) => { const c = rows.find((r) => r.id === id && sameScope(r, tenant)); if (!c) throw new CommentNotFoundError(id); if (patch.body !== undefined) c.body = patch.body; c.updatedAt = this.now().toISOString(); this.emit('updated', c); return clone(c); });
  }
  async editThread(tenant, threadId, patch) { return this.cascade(tenant, threadId, (c) => { c.body = patch.content; c.assignedTo = patch.assignedTo; }, 'updated'); }
  async delete(tenant, id) {
    const hit = this.all(tenant).find((x) => x.row.id === id); if (!hit) throw new CommentNotFoundError(id);
    this.mutate(hit.slide, (rows) => { const i = rows.findIndex((r) => r.id === id && sameScope(r, tenant)); if (i < 0) throw new CommentNotFoundError(id); const [c] = rows.splice(i, 1); this.emit('deleted', c); });
  }
  async listByTarget(tenant, query) {
    return this.read(slideOf(query.id)).filter((r) => sameScope(r, tenant) && matches(r.target, query) && (query.status === undefined || r.state === query.status)).sort(byCreatedThenId).map(clone);
  }
  async listThread(tenant, threadId) { return this.all(tenant).filter((x) => x.row.threadId === threadId).map((x) => x.row).sort(byCreatedThenId).map(clone); }
  async listThreadSummaries(tenant, query) {
    const rows = await this.listByTarget(tenant, { kind: query.kind, id: query.id, ...(query.sectionKey !== undefined ? { sectionKey: query.sectionKey } : {}) });
    const by = new Map(); for (const r of rows) { if (!by.has(r.threadId)) by.set(r.threadId, []); by.get(r.threadId).push(r); }
    const out = [];
    for (const [threadId, list] of by) {
      const root = list[0], last = list[list.length - 1], status = list.some((r) => r.state === 'closed') ? 'closed' : 'open';
      if (query.status !== undefined && status !== query.status) continue;
      const s = { threadId, target: { ...root.target }, rootMessage: root.body, rootMessageAt: root.createdAt, lastMessage: last.body, lastMessageAt: last.createdAt, messageCount: list.length, status };
      if (root.target.recordType !== undefined) s.contextType = root.target.recordType;
      if (root.target.sectionKey !== undefined) s.sectionKey = root.target.sectionKey;
      const a = list.find((r) => r.assignedTo !== undefined); if (a) s.assignee = a.assignedTo;
      out.push(s);
    }
    return out.sort((a, b) => (a.rootMessageAt < b.rootMessageAt ? -1 : a.rootMessageAt > b.rootMessageAt ? 1 : 0));
  }
  async setState(tenant, threadId, state) { return this.cascade(tenant, threadId, (c) => { c.state = state; }, state === 'closed' ? 'closed' : 'reopened'); }
  async assign(tenant, threadId, assigneeId) { return this.cascade(tenant, threadId, (c) => { if (assigneeId === null) delete c.assignedTo; else c.assignedTo = assigneeId; }, 'reassigned'); }
  /** Applies `fn` to every row of the thread (thread-level verbs), in whichever slide files hold them. */
  cascade(tenant, threadId, fn, event) {
    const slides = [...new Set(this.all(tenant).filter((x) => x.row.threadId === threadId).map((x) => x.slide))];
    if (!slides.length) throw new ThreadNotFoundError(threadId);
    const at = this.now().toISOString(), out = [];
    for (const s of slides) this.mutate(s, (rows) => { for (const c of rows) if (c.threadId === threadId && sameScope(c, tenant)) { fn(c); c.updatedAt = at; this.emit(event, c); out.push(clone(c)); } });
    return out.sort(byCreatedThenId);
  }
}
