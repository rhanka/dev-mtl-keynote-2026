// Snapshots of the SQLite file to an S3-compatible bucket: `VACUUM INTO` writes a consistent copy next to the
// database, which is then PUT with an AWS Signature V4 computed here (node:crypto + fetch: no SDK, no extra binary
// in the image). Two objects per snapshot: <prefix>/latest.db and <prefix>/<UTC day>.db (one per day is kept by
// overwriting). Restore: `s5cmd cp s3://<bucket>/<prefix>/latest.db ./comments.db` (see review/REMOTE.md).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dataVersion } from './db.ts';
import type { Db } from './db.ts';

export type S3Config = { endpoint: string; region: string; bucket: string; accessKey: string; secretKey: string; prefix: string };

const hmac = (key: crypto.BinaryLike, data: string) => crypto.createHmac('sha256', key).update(data).digest();
const hex = (data: crypto.BinaryLike) => crypto.createHash('sha256').update(data).digest('hex');
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase());

/** The `Authorization` header of one request (AWS Signature Version 4, service "s3"); `headers` must hold every signed header. */
export function signV4(input: { method: string; url: URL; headers: Record<string, string>; payloadHash: string; amzDate: string; region: string; accessKey: string; secretKey: string }): string {
  const h = Object.fromEntries(Object.entries(input.headers).map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, ' ')])), names = Object.keys(h).sort();
  const query = [...input.url.searchParams.entries()].map(([k, v]) => enc(k) + '=' + enc(v)).sort().join('&');
  const canonicalPath = input.url.pathname.split('/').map((seg) => enc(decodeURIComponent(seg))).join('/');
  const canonical = [input.method, canonicalPath, query, names.map((n) => n + ':' + h[n] + '\n').join(''), names.join(';'), input.payloadHash].join('\n');
  const day = input.amzDate.slice(0, 8), scope = day + '/' + input.region + '/s3/aws4_request';
  const toSign = ['AWS4-HMAC-SHA256', input.amzDate, scope, hex(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac('AWS4' + input.secretKey, day), input.region), 's3'), 'aws4_request');
  return 'AWS4-HMAC-SHA256 Credential=' + input.accessKey + '/' + scope + ', SignedHeaders=' + names.join(';') + ', Signature=' + crypto.createHmac('sha256', key).update(toSign).digest('hex');
}

/** PUT of one object, path-style (https://<endpoint>/<bucket>/<key>). */
export async function putObject(s3: S3Config, key: string, body: Buffer, fetchImpl: typeof fetch = fetch, date = new Date()): Promise<void> {
  const url = new URL(s3.endpoint.replace(/\/$/, '') + '/' + s3.bucket + '/' + key.split('/').map(enc).join('/'));
  const amzDate = date.toISOString().replace(/[-:]|\.\d{3}/g, ''), payloadHash = hex(body);
  const headers: Record<string, string> = { host: url.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  const authorization = signV4({ method: 'PUT', url, headers, payloadHash, amzDate, region: s3.region, accessKey: s3.accessKey, secretKey: s3.secretKey });
  const r = await fetchImpl(url, { method: 'PUT', headers: { ...headers, authorization, 'content-type': 'application/vnd.sqlite3' }, body, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('S3 PUT ' + key + ': HTTP ' + r.status);
}

/** A consistent copy of the database in `dir` (replaced at each call); returns its path. */
export function vacuumInto(db: Db, dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, 'snapshot.db'); fs.rmSync(out, { force: true });
  db.exec("VACUUM INTO '" + out.replace(/'/g, "''") + "'");
  return out;
}

/** Snapshots when the comments changed since the last upload; returns what it did. */
export function createSnapshotter(db: Db, s3: S3Config, dir: string, fetchImpl: typeof fetch = fetch) {
  let last = '';
  return async function snapshot(force = false): Promise<'unchanged' | 'uploaded'> {
    const v = dataVersion(db); if (!force && v === last) return 'unchanged';
    const body = fs.readFileSync(vacuumInto(db, dir)), day = new Date().toISOString().slice(0, 10);
    await putObject(s3, s3.prefix + '/latest.db', body, fetchImpl);
    await putObject(s3, s3.prefix + '/' + day + '.db', body, fetchImpl);
    last = v; return 'uploaded';
  };
}
