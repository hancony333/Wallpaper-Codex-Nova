/** Small, dependency-free helpers for the local DevTools bridge. */
export function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new RangeError('The debugging port must be an integer between 1024 and 65535.');
  }
  return port;
}

export function isCodexPage(target) {
  if (!target || target.type !== 'page' || typeof target.url !== 'string') return false;
  try {
    const url = new URL(target.url);
    return url.protocol === 'app:' && url.hostname === '-' && url.pathname === '/index.html';
  } catch {
    return false;
  }
}

export function restrictWebSocketUrl(value, expectedPort) {
  const url = new URL(value);
  const localHost = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]';
  const safePath = url.pathname.startsWith('/devtools/page/');
  if (url.protocol !== 'ws:' || !localHost || Number(url.port) !== expectedPort || !safePath || url.username || url.password) {
    throw new Error('Rejected a non-loopback or unexpected DevTools socket.');
  }
  return url.href;
}
