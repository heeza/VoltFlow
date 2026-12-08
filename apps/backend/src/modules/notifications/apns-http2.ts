import { connect, type ClientHttp2Stream } from 'node:http2';

export interface ApnsResult { status: number; reason?: string }

// shortcut: one bounded HTTP/2 session per delivery, pool sessions for sustained fan-out.
export function postApns(origin: string, headers: Record<string, string>, payload: string): Promise<ApnsResult> {
  return new Promise((resolve, reject) => {
    const client = connect(origin);
    let status = 0;
    let body = '';
    const timeout = setTimeout(() => fail(), 10_000);
    function fail() {
      clearTimeout(timeout);
      client.destroy();
      reject(new Error('apns_transport_failed'));
    }
    client.once('error', fail);
    let request: ClientHttp2Stream;
    try { request = client.request(headers); }
    catch { fail(); return; }
    request.once('error', fail);
    request.once('aborted', fail);
    request.once('response', response => { status = Number(response[':status']); });
    request.setEncoding('utf8');
    request.on('data', (part: string) => { if (body.length < 4096) body += part; });
    request.once('end', () => {
      clearTimeout(timeout);
      client.close();
      let reason: string | undefined;
      try { reason = body ? JSON.parse(body).reason : undefined; } catch { /* HTTP status is still authoritative. */ }
      resolve({ status, reason });
    });
    request.end(payload);
  });
}
