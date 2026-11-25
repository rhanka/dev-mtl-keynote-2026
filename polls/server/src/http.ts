// node:http <-> fetch adapter with native SSE streaming support.
import type http from 'node:http';

export function streamListener(
  app: { fetch: (r: Request) => Response | Promise<Response> },
  baseUrl: string,
  maxBody = 64 * 1024
) {
  return async (req: http.IncomingMessage, res: http.ServerResponse) => {
    const ac = new AbortController();
    const abort = () => {
      if (!res.writableEnded) ac.abort();
    };
    res.on('close', abort);
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const ch of req) {
        size += ch.length;
        if (size > maxBody) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(ch);
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
      }
      const body =
        chunks.length && req.method !== 'GET' && req.method !== 'HEAD'
          ? Buffer.concat(chunks)
          : undefined;
      const r = await app.fetch(
        new Request(new URL(req.url || '/', baseUrl), {
          method: req.method,
          headers,
          body,
          signal: ac.signal,
        })
      );
      const out: Record<string, string | string[]> = {};
      r.headers.forEach((v, k) => {
        if (k !== 'set-cookie') out[k] = v;
      });
      const cookies = r.headers.getSetCookie();
      if (cookies.length) out['set-cookie'] = cookies;
      const ct = r.headers.get('content-type') || '';
      if (ct.startsWith('text/event-stream') && r.body) {
        req.socket?.setNoDelay(true);
        res.writeHead(r.status, out);
        res.flushHeaders();
        const reader = r.body.getReader();
        try {
          while (!res.destroyed && !ac.signal.aborted) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.length) res.write(value);
          }
        } finally {
          await reader.cancel().catch(() => {});
          if (!res.writableEnded) res.end();
        }
        return;
      }
      res.writeHead(r.status, out);
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      if (!ac.signal.aborted) console.error(e);
      if (!res.headersSent) res.writeHead(500);
      if (!res.writableEnded) res.end();
    } finally {
      res.off('close', abort);
    }
  };
}
