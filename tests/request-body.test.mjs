import assert from 'node:assert/strict';
import test from 'node:test';
import { readJsonBody } from '../lib/request-body.mjs';

function streamedRequest(chunks, headers = {}) {
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  return new Request('https://example.test/api', {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body, duplex: 'half',
  });
}

test('JSON reader enforces byte limits on chunked streams without Content-Length', async () => {
  const chunks = [new TextEncoder().encode('{"ok":'), new TextEncoder().encode('true}')];
  const request = streamedRequest(chunks);
  assert.equal(request.headers.has('content-length'), false);
  assert.deepEqual(await readJsonBody(request, 20), { ok: true, data: { ok: true } });

  const oversized = streamedRequest([new TextEncoder().encode('{"x":"12345"}')]);
  assert.deepEqual(await readJsonBody(oversized, 8), { ok: false, tooLarge: true });
});

test('JSON reader identifies declared oversize and malformed body separately', async () => {
  const declared = streamedRequest([new TextEncoder().encode('{}')], { 'content-length': '99' });
  assert.deepEqual(await readJsonBody(declared, 8), { ok: false, tooLarge: true });

  const malformed = streamedRequest([new TextEncoder().encode('{broken')]);
  assert.deepEqual(await readJsonBody(malformed, 100), { ok: false, tooLarge: false });
  const invalidUtf8 = streamedRequest([new Uint8Array([0xff])]);
  assert.deepEqual(await readJsonBody(invalidUtf8, 100), { ok: false, tooLarge: false });
});
