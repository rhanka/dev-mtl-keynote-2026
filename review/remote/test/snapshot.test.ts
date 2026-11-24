import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../src/db.ts';
import { SqliteCommentStore } from '../src/store.ts';
import { createSnapshotter, signV4 } from '../src/snapshot.ts';

// "Example: PUT Object" of the AWS documentation (Signature Version 4, authorization header, single chunk).
test('signV4 gives the signature of the AWS PUT Object example', () => {
  const auth = signV4({
    method: 'PUT', url: new URL('https://examplebucket.s3.amazonaws.com/test$file.text'), amzDate: '20130524T000000Z', region: 'us-east-1',
    accessKey: 'AKIAIOSFODNN7EXAMPLE', secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    payloadHash: '44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072',
    headers: { Host: 'examplebucket.s3.amazonaws.com', Date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-date': '20130524T000000Z', 'x-amz-storage-class': 'REDUCED_REDUNDANCY', 'x-amz-content-sha256': '44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072' },
  });
  assert.equal(auth, 'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=date;host;x-amz-content-sha256;x-amz-date;x-amz-storage-class, Signature=98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd');
});

test('a snapshot is a readable copy of the database, uploaded only when the comments changed', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-snap-')), db = openDb(path.join(dir, 'comments.db')), store = new SqliteCommentStore({ db });
  const T = { tenantId: 't', workspaceId: 'w', userId: 'u' }, puts: { url: string; auth: string; body: Buffer }[] = [];
  const fakeFetch = (async (url: URL, init: any) => { puts.push({ url: String(url), auth: init.headers.authorization, body: init.body }); return new Response('', { status: 200 }); }) as unknown as typeof fetch;
  const snap = createSnapshotter(db, { endpoint: 'https://s3.example.test', region: 'fr-par', bucket: 'b', accessKey: 'AK', secretKey: 'SK', prefix: 'kc' }, path.join(dir, 'snapshots'), fakeFetch);
  await store.add(T, { tenant: T, target: { kind: 'artifact', id: 'intro:0' }, author: { id: 'u' }, body: 'kept' });
  assert.equal(await snap(), 'uploaded'); assert.equal(await snap(), 'unchanged');
  assert.equal(puts.length, 2); assert.equal(puts[0].url, 'https://s3.example.test/b/kc/latest.db'); assert.match(puts[1].url, /\/b\/kc\/\d{4}-\d\d-\d\d\.db$/); assert.match(puts[0].auth, /^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/fr-par\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
  const copy = path.join(dir, 'restored.db'); fs.writeFileSync(copy, puts[0].body);
  const rows = new DatabaseSync(copy).prepare('SELECT json FROM comments').all() as { json: string }[];
  assert.equal(JSON.parse(rows[0].json).body, 'kept');
  await store.add(T, { tenant: T, target: { kind: 'artifact', id: 'intro:0' }, author: { id: 'u' }, body: 'more' });
  assert.equal(await snap(), 'uploaded'); db.close(); fs.rmSync(dir, { recursive: true, force: true });
});
