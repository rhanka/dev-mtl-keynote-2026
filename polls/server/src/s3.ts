// Minimal pure-Node AWS Signature Version 4 S3 client (zero external SDK dependencies):
//   - Startup restore of latest.db from S3 into emptyDir (when PVC is unavailable)
//   - Periodic SQLite snapshots (~10 s) + Engram JSON exports (graph-<timestamp>.json + final graph.json)
//   - Clean GraphExporter extension point if a remote Engram push endpoint is introduced later.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { EngramGraph } from './analytics.ts';
import type { PollStore } from './storage.ts';

export type S3Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  prefix: string;
};

export interface GraphExporter {
  exportGraph(graph: EngramGraph, opts: { final: boolean; timestamp: Date }): Promise<void>;
}

const hmac = (key: crypto.BinaryLike, data: string) =>
  crypto.createHmac('sha256', key).update(data).digest();
const hex = (data: crypto.BinaryLike) =>
  crypto.createHash('sha256').update(data).digest('hex');
const enc = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase());

const EMPTY_SHA256 = hex('');
const SQLITE_HEADER = Buffer.from('SQLite format 3\0', 'ascii');

/** Computes the AWS Signature Version 4 Authorization header for service "s3". */
export function signV4(input: {
  method: string;
  url: URL;
  headers: Record<string, string>;
  payloadHash: string;
  amzDate: string;
  region: string;
  accessKey: string;
  secretKey: string;
}): string {
  const h = Object.fromEntries(
    Object.entries(input.headers).map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, ' ')])
  );
  const names = Object.keys(h).sort();
  const query = [...input.url.searchParams.entries()]
    .map(([k, v]) => enc(k) + '=' + enc(v))
    .sort()
    .join('&');
  const canonicalPath = input.url.pathname
    .split('/')
    .map((seg) => enc(decodeURIComponent(seg)))
    .join('/');
  const canonical = [
    input.method,
    canonicalPath,
    query,
    names.map((n) => n + ':' + h[n] + '\n').join(''),
    names.join(';'),
    input.payloadHash,
  ].join('\n');
  const day = input.amzDate.slice(0, 8);
  const scope = day + '/' + input.region + '/s3/aws4_request';
  const toSign = ['AWS4-HMAC-SHA256', input.amzDate, scope, hex(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac('AWS4' + input.secretKey, day), input.region), 's3'), 'aws4_request');
  return (
    'AWS4-HMAC-SHA256 Credential=' +
    input.accessKey +
    '/' +
    scope +
    ', SignedHeaders=' +
    names.join(';') +
    ', Signature=' +
    crypto.createHmac('sha256', key).update(toSign).digest('hex')
  );
}

function objectUrl(s3: S3Config, key: string): URL {
  const cleanKey = key.replace(/^\/+/, '');
  return new URL(
    s3.endpoint.replace(/\/$/, '') +
      '/' +
      s3.bucket +
      '/' +
      cleanKey.split('/').map(enc).join('/')
  );
}

function formatAmzDate(date: Date): string {
  return date.toISOString().replace(/[-:]|\.\d{3}/g, '');
}

/** PUT one object (path-style: https://<endpoint>/<bucket>/<key>). */
export async function putObject(
  s3: S3Config,
  key: string,
  body: Buffer | string,
  contentType: string,
  fetchImpl: typeof fetch = fetch,
  date = new Date()
): Promise<void> {
  const buf = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
  const url = objectUrl(s3, key);
  const amzDate = formatAmzDate(date);
  const payloadHash = hex(buf);
  const headers: Record<string, string> = {
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  const authorization = signV4({
    method: 'PUT',
    url,
    headers,
    payloadHash,
    amzDate,
    region: s3.region,
    accessKey: s3.accessKey,
    secretKey: s3.secretKey,
  });
  const r = await fetchImpl(url, {
    method: 'PUT',
    headers: { ...headers, authorization, 'content-type': contentType },
    body: buf,
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error('S3 PUT ' + key + ': HTTP ' + r.status);
}

/** GET one object; returns null on 404. */
export async function getObject(
  s3: S3Config,
  key: string,
  fetchImpl: typeof fetch = fetch,
  date = new Date()
): Promise<Buffer | null> {
  const url = objectUrl(s3, key);
  const amzDate = formatAmzDate(date);
  const headers: Record<string, string> = {
    host: url.host,
    'x-amz-content-sha256': EMPTY_SHA256,
    'x-amz-date': amzDate,
  };
  const authorization = signV4({
    method: 'GET',
    url,
    headers,
    payloadHash: EMPTY_SHA256,
    amzDate,
    region: s3.region,
    accessKey: s3.accessKey,
    secretKey: s3.secretKey,
  });
  const r = await fetchImpl(url, {
    method: 'GET',
    headers: { ...headers, authorization },
    signal: AbortSignal.timeout(30000),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('S3 GET ' + key + ': HTTP ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

/** Restores `<prefix>/latest.db` into `dbPath` on pod startup when local file is absent. */
export async function restoreLatestDb(
  s3: S3Config,
  dbPath: string,
  fetchImpl: typeof fetch = fetch
): Promise<'restored' | 'not_found' | 'already_present'> {
  if (dbPath === ':memory:' || fs.existsSync(dbPath)) return 'already_present';
  const buf = await getObject(s3, s3.prefix + '/latest.db', fetchImpl);
  if (!buf) return 'not_found';
  if (buf.length < 100 || !buf.subarray(0, 16).equals(SQLITE_HEADER)) {
    throw new Error('S3 restore refused: object is not a valid SQLite database');
  }
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const tmp = dbPath + '.restore.tmp';
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, dbPath);
  return 'restored';
}

export function engramTimestamp(date: Date): string {
  return date.toISOString().replace(/[-:]|\.\d{3}/g, '');
}

export class S3GraphExporter implements GraphExporter {
  constructor(
    private readonly s3: S3Config,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async exportGraph(graph: EngramGraph, opts: { final: boolean; timestamp: Date }): Promise<void> {
    const json = JSON.stringify(graph);
    const stamp = engramTimestamp(opts.timestamp);
    await putObject(
      this.s3,
      `${this.s3.prefix}/graph-${stamp}.json`,
      json,
      'application/json; charset=utf-8',
      this.fetchImpl,
      opts.timestamp
    );
    if (opts.final) {
      await putObject(
        this.s3,
        `${this.s3.prefix}/graph.json`,
        json,
        'application/json; charset=utf-8',
        this.fetchImpl,
        opts.timestamp
      );
    }
  }
}

export type SnapshotStatus = {
  enabled: boolean;
  lastUploadAt: string | null;
  lastVersion: number;
  lastError: string | null;
};

/**
 * Coordinates periodic SQLite snapshots + Engram JSON exports to S3 (and optional extra GraphExporters).
 * Serializes concurrent triggers so timer ticks and close/shutdown never race on snapshot.db.
 */
export function createSnapshotManager(opts: {
  store: PollStore;
  getEngramGraph: () => EngramGraph;
  s3: S3Config | null;
  workDir: string;
  exporters?: GraphExporter[];
  fetchImpl?: typeof fetch;
  now?: () => Date;
}) {
  const { store, getEngramGraph, s3, workDir } = opts;
  const fetchImpl = opts.fetchImpl || fetch;
  const now = opts.now || (() => new Date());
  const exporters: GraphExporter[] = [...(opts.exporters || [])];
  if (s3) exporters.unshift(new S3GraphExporter(s3, fetchImpl));

  let lastVersion = -1;
  let lastUploadAt: string | null = null;
  let lastError: string | null = null;
  let inFlight: Promise<'uploaded' | 'unchanged' | 'disabled'> | null = null;

  const run = async (params: { force?: boolean; final?: boolean } = {}): Promise<'uploaded' | 'unchanged' | 'disabled'> => {
    if (!s3 && exporters.length === 0) return 'disabled';
    const v = store.getDataVersion();
    if (!params.force && !params.final && v === lastVersion) return 'unchanged';

    const ts = now();
    try {
      if (s3) {
        const snapPath = path.join(workDir, 'snapshot.db');
        store.vacuumInto(snapPath);
        const dbBytes = fs.readFileSync(snapPath);
        await putObject(s3, `${s3.prefix}/latest.db`, dbBytes, 'application/vnd.sqlite3', fetchImpl, ts);
      }
      const graph = getEngramGraph();
      for (const exporter of exporters) {
        await exporter.exportGraph(graph, { final: Boolean(params.final), timestamp: ts });
      }
      lastVersion = v;
      lastUploadAt = ts.toISOString();
      lastError = null;
      return 'uploaded';
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      throw e;
    }
  };

  return {
    snapshot(params: { force?: boolean; final?: boolean } = {}): Promise<'uploaded' | 'unchanged' | 'disabled'> {
      if (inFlight) {
        // Chain final/forced calls after the current upload finishes
        if (params.force || params.final) {
          inFlight = inFlight.catch(() => 'unchanged' as const).then(() => run(params));
          return inFlight;
        }
        return inFlight;
      }
      const p = run(params).finally(() => {
        if (inFlight === p) inFlight = null;
      });
      inFlight = p;
      return p;
    },
    status(): SnapshotStatus {
      return {
        enabled: Boolean(s3),
        lastUploadAt,
        lastVersion,
        lastError,
      };
    },
  };
}
