import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePort, isCodexPage, restrictWebSocketUrl } from '../src/protocol.mjs';

test('accepts a valid local debugging port', () => assert.equal(parsePort('19352'), 19352));
test('rejects invalid ports', () => {
  for (const value of ['abc', '80', '65536', '-1', '']) assert.throws(() => parsePort(value));
});
test('selects only the Codex main application page', () => {
  assert.equal(isCodexPage({ type: 'page', url: 'app://-/index.html?initialRoute=/' }), true);
  assert.equal(isCodexPage({ type: 'page', url: 'app://-/avatar-overlay' }), false);
  assert.equal(isCodexPage({ type: 'page', url: 'https://example.com' }), false);
  assert.equal(isCodexPage({ type: 'worker', url: 'app://-/index.html' }), false);
});
test('accepts loopback page sockets only on the expected port', () => {
  assert.equal(restrictWebSocketUrl('ws://127.0.0.1:19352/devtools/page/1', 19352), 'ws://127.0.0.1:19352/devtools/page/1');
  assert.throws(() => restrictWebSocketUrl('ws://192.168.1.2:19352/devtools/page/1', 19352));
  assert.throws(() => restrictWebSocketUrl('ws://127.0.0.1:19353/devtools/page/1', 19352));
  assert.throws(() => restrictWebSocketUrl('ws://127.0.0.1:19352/devtools/browser/1', 19352));
});
