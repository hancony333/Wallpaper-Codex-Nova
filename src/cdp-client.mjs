/** Minimal Chrome DevTools Protocol client using Node 22's built-in WebSocket. */
export async function openCdp(socketUrl) {
  if (typeof WebSocket !== 'function') {
    throw new Error('Node.js 22 or newer is required (built-in WebSocket unavailable).');
  }

  const socket = new WebSocket(socketUrl);
  const waiting = new Map();
  let sequence = 0;
  let closed = false;

  const opened = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => reject(new Error('Could not connect to the local Codex page.')), { once: true });
  });

  socket.addEventListener('message', event => {
    let message;
    try { message = JSON.parse(String(event.data)); } catch { return; }
    if (!message.id || !waiting.has(message.id)) return;
    const entry = waiting.get(message.id);
    waiting.delete(message.id);
    clearTimeout(entry.timer);
    if (message.error) entry.reject(new Error(message.error.message || 'DevTools command failed.'));
    else entry.resolve(message.result ?? {});
  });

  socket.addEventListener('close', () => {
    closed = true;
    for (const entry of waiting.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('The Codex page closed its debugging connection.'));
    }
    waiting.clear();
  });

  await opened;

  return {
    call(method, params = {}, timeoutMs = 12000) {
      if (closed || socket.readyState !== WebSocket.OPEN) {
        return Promise.reject(new Error('The DevTools connection is closed.'));
      }
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(id);
          reject(new Error(`DevTools command timed out: ${method}`));
        }, timeoutMs);
        waiting.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close() {
      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close();
    }
  };
}
