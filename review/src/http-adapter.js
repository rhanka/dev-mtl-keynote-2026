// `CommentsAdapter` of the review core (the kit's only seam to a store) over the artifact comment routes of
// @sentropic/comments (`createArtifactCommentsRouter`): GET/POST /artifacts/:id/comments, PATCH/DELETE .../:commentId,
// POST .../threads/:threadId/close | reopen, PATCH .../threads/:threadId/assignee. The same adapter serves the remote
// service (review/remote/): `base` is its /api, `credentials: 'include'` sends its session cookie.
import { ReviewAdapterError, resolveAuthorshipFromFallback } from '@sentropic/design-system-review-core';

// `mark(status)`: the words shown next to the author of a comment the service has not made public ('pending' until an
// admin approves it, 'rejected'); the kit has no slot for a status, the author's label carries it.
export function createHttpCommentsAdapter({ base, actors, credentials, onUnauthorized, mark }) {
  const artifactOf = new Map(); // comment id / thread id -> artifact id (the routes are keyed by artifact)
  const view = (c) => { artifactOf.set(c.id, c.target.id); artifactOf.set(c.threadId, c.target.id);
    return { ...c, authorship: resolveAuthorshipFromFallback(c, { resolveHumanActor: (id) => { const a = actors(id, c.author && c.author.id === id ? c.author.displayLabel : undefined), m = c.moderation && mark ? mark(c.moderation) : ''; return m ? { ...a, displayLabel: a.displayLabel + ' · ' + m } : a; } }) }; };
  async function call(method, path, body) {
    const r = await fetch(base + path, { method, headers: { 'x-review': '1', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, ...(credentials ? { credentials } : {}) });
    if (r.status === 401 && onUnauthorized) onUnauthorized(); // online: the session ended
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new ReviewAdapterError(r.status === 404 ? 'NOT_FOUND' : r.status === 403 ? 'FORBIDDEN' : j.code === 'section_key_too_long' ? 'SECTION_KEY_TOO_LONG' : 'INVALID_BODY', r.status, j.error || ('HTTP ' + r.status));
    return j;
  }
  const art = (id) => '/artifacts/' + encodeURIComponent(id) + '/comments';
  const of = (id) => { const a = artifactOf.get(id); if (!a) throw new ReviewAdapterError('NOT_FOUND', 404, 'unknown comment or thread: ' + id); return a; };
  return {
    async list(tenant, target) { return (await call('GET', art(target.id))).items.map(view); },
    async create(input) { return view((await call('POST', art(input.target.id), { content: input.body, section_key: input.target.sectionKey, ...(input.provenance ? { provenance: input.provenance } : {}) })).comment); },
    async reply(input) { return view((await call('POST', art(input.target.id), { content: input.body, thread_id: input.threadId, ...(input.provenance ? { provenance: input.provenance } : {}) })).comment); },
    async edit(tenant, commentId, body) { return view((await call('PATCH', art(of(commentId)) + '/' + encodeURIComponent(commentId), { content: body })).comment); },
    async setState(tenant, threadId, state) { await call('POST', art(of(threadId)) + '/threads/' + encodeURIComponent(threadId) + (state === 'closed' ? '/close' : '/reopen')); },
    async remove(tenant, commentId) { await call('DELETE', art(of(commentId)) + '/' + encodeURIComponent(commentId)); },
    async assign(tenant, threadId, assigneeId) { await call('PATCH', art(of(threadId)) + '/threads/' + encodeURIComponent(threadId) + '/assignee', { assigned_to: assigneeId }); },
  };
}
