// CommentStore contract of the SQLite store, checked side by side with the package's in-memory reference.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CommentNotFoundError, InMemoryCommentStore, ThreadNotFoundError } from '@sentropic/comments';
import { openDb } from '../src/db.ts';
import { SqliteCommentStore } from '../src/store.ts';

const T = { tenantId: 't', workspaceId: 'w', userId: 'u1' }, OTHER = { tenantId: 't', workspaceId: 'other', userId: 'u1' };
const target = (id: string, sectionKey?: string) => ({ kind: 'artifact' as const, id, ...(sectionKey ? { sectionKey } : {}) });
let tick = 0; const now = () => new Date(Date.UTC(2026, 10, 23, 12, 0, tick++));
const fresh = () => new SqliteCommentStore({ db: openDb(':memory:'), now, labelOf: (id) => (id === 'u1' ? 'Ada' : undefined) });
const strip = (rows: any[]) => rows.map((r) => ({ body: r.body, state: r.state, target: r.target, author: r.author.id, assignedTo: r.assignedTo }));

test('add mints a thread, replies join it, rows come back in order', async () => {
  const s = fresh();
  const a = await s.add(T, { tenant: T, target: target('intro:0', 'k1'), author: { id: 'u1' }, body: 'first' });
  const b = await s.add(T, { tenant: T, target: target('intro:0', 'k1'), author: { id: 'u2' }, body: 'reply', threadId: a.threadId });
  assert.match(a.id, /^cmt_/); assert.match(a.threadId, /^thr_/); assert.equal(b.threadId, a.threadId);
  assert.equal(a.author.displayLabel, 'Ada'); assert.equal(b.author.displayLabel, undefined);
  assert.deepEqual((await s.listByTarget(T, target('intro:0'))).map((r) => r.body), ['first', 'reply']);
  assert.deepEqual((await s.listThread(T, a.threadId)).map((r) => r.id), [a.id, b.id]);
  assert.deepEqual(await s.get(T, a.id), a);
});
test('scoping: another workspace sees nothing and cannot touch', async () => {
  const s = fresh(); const a = await s.add(T, { tenant: T, target: target('intro:0'), author: { id: 'u1' }, body: 'x' });
  assert.equal(await s.get(OTHER, a.id), null); assert.deepEqual(await s.listByTarget(OTHER, target('intro:0')), []);
  await assert.rejects(s.edit(OTHER, a.id, { body: 'y' }), CommentNotFoundError);
  await assert.rejects(s.delete(OTHER, a.id), CommentNotFoundError);
  await assert.rejects(s.setState(OTHER, a.threadId, 'closed'), ThreadNotFoundError);
  await assert.rejects(s.add(OTHER, { tenant: OTHER, target: target('intro:0'), author: { id: 'u1' }, body: 'r', threadId: a.threadId }), ThreadNotFoundError);
});
test('a reply to a thread of another artifact is refused', async () => {
  const s = fresh(); const a = await s.add(T, { tenant: T, target: target('intro:0'), author: { id: 'u1' }, body: 'x' });
  await assert.rejects(s.add(T, { tenant: T, target: target('bio:1'), author: { id: 'u1' }, body: 'r', threadId: a.threadId }), ThreadNotFoundError);
});
test('edit, delete, setState and assign', async () => {
  const s = fresh();
  const a = await s.add(T, { tenant: T, target: target('intro:0', 'k'), author: { id: 'u1' }, body: 'a' });
  const b = await s.add(T, { tenant: T, target: target('intro:0', 'k'), author: { id: 'u1' }, body: 'b', threadId: a.threadId });
  const e = await s.edit(T, a.id, { body: 'a2' }); assert.equal(e.body, 'a2'); assert.ok(e.updatedAt);
  assert.deepEqual((await s.setState(T, a.threadId, 'closed')).map((r) => r.state), ['closed', 'closed']);
  assert.equal((await s.listByTarget(T, { ...target('intro:0'), status: 'open' })).length, 0);
  assert.deepEqual((await s.assign(T, a.threadId, 'u2')).map((r) => r.assignedTo), ['u2', 'u2']);
  assert.deepEqual((await s.assign(T, a.threadId, null)).map((r) => r.assignedTo), [undefined, undefined]);
  await s.delete(T, a.id); assert.deepEqual((await s.listThread(T, a.threadId)).map((r) => r.id), [b.id]);
  await assert.rejects(s.delete(T, a.id), CommentNotFoundError);
});
test('same answers as the in-memory reference store', async () => {
  const mine = fresh(), ref = new InMemoryCommentStore();
  for (const s of [mine, ref] as any[]) {
    const a = await s.add(T, { tenant: T, target: target('intro:0', 'k1'), author: { id: 'u1' }, body: 'one' });
    await s.add(T, { tenant: T, target: target('intro:0', 'k1'), author: { id: 'u2' }, body: 'two', threadId: a.threadId });
    const c = await s.add(T, { tenant: T, target: target('intro:0', 'k2'), author: { id: 'u2' }, body: 'three', assignedTo: 'u1' });
    await s.add(T, { tenant: T, target: target('bio:2'), author: { id: 'u1' }, body: 'elsewhere' });
    await s.setState(T, c.threadId, 'closed');
  }
  for (const q of [target('intro:0'), target('intro:0', 'k1'), { ...target('intro:0'), status: 'closed' as const }, target('bio:2'), target('none:0')]) {
    assert.deepEqual(strip(await mine.listByTarget(T, q)), strip(await ref.listByTarget(T, q)));
    const sum = (l: any[]) => l.map((x) => ({ root: x.rootMessage, last: x.lastMessage, n: x.messageCount, status: x.status, sectionKey: x.sectionKey, assignee: x.assignee }));
    assert.deepEqual(sum(await mine.listThreadSummaries(T, q)), sum(await ref.listThreadSummaries(T, q)));
  }
});
test('deckThreads lists every artifact of the workspace', async () => {
  const s = fresh();
  await s.add(T, { tenant: T, target: target('intro:0', 'k1'), author: { id: 'u1' }, body: 'one' });
  await s.add(T, { tenant: T, target: target('bio:2'), author: { id: 'u1' }, body: 'two' });
  await s.add(OTHER, { tenant: OTHER, target: target('bio:2'), author: { id: 'u1' }, body: 'not mine' });
  assert.deepEqual(s.deckThreads(T).map((t) => [t.artifactId, t.rootMessage]).sort(), [['bio:2', 'two'], ['intro:0', 'one']]);
});
