import { readFile, appendFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { openCdp } from './cdp-client.mjs';
import { isCodexPage, parsePort, restrictWebSocketUrl } from './protocol.mjs';
import { selectPrimaryPage } from './page-selector.mjs';
import { normalizeLaunchSession } from './launch-session.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const clientScript = await readFile(resolve(projectRoot, 'client/injected.js'), 'utf8');
const port = parsePort(process.argv[2] ?? '19352');
const appPid = Number(process.argv[3] ?? 0);
const launchSession = normalizeLaunchSession(process.argv[4] ?? '');
const injectionScript = launchSession
  ? `window.__perlicaNovaLaunchSession = ${JSON.stringify(launchSession)};\n${clientScript}`
  : clientScript;
const stateRoot = resolve(process.env.LOCALAPPDATA || process.env.TEMP || projectRoot, 'CodexPerlicaNova');
const logFile = resolve(stateRoot, 'bridge.log');
await mkdir(stateRoot, { recursive: true });

const inspectExpression = `(() => ({
  title: document.title || '',
  href: location.href,
  innerWidth: window.innerWidth || document.documentElement?.clientWidth || 0,
  innerHeight: window.innerHeight || document.documentElement?.clientHeight || 0,
  outerWidth: window.outerWidth || 0,
  outerHeight: window.outerHeight || 0,
  visibilityState: document.visibilityState || 'unknown',
  focused: document.hasFocus ? document.hasFocus() : false
}))()`;
const disposeExpression = `(() => {
  const instance = window.__codexPerlicaNova__;
  if (instance && instance.active && typeof instance.dispose === 'function') instance.dispose();
  return true;
})()`;

async function log(message) {
  const line = `${new Date().toISOString()} ${message}\n`;
  await appendFile(logFile, line, 'utf8').catch(() => {});
}

function processStillExists(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  try { process.kill(pid, 0); return true; } catch (error) { return error?.code === 'EPERM'; }
}

async function withPage(target, task) {
  if (typeof target.webSocketDebuggerUrl !== 'string') return null;
  let client;
  try {
    const socketUrl = restrictWebSocketUrl(target.webSocketDebuggerUrl, port);
    client = await openCdp(socketUrl);
    return await task(client);
  } finally {
    client?.close();
  }
}

async function inspectPage(target) {
  try {
    return await withPage(target, async client => {
      const response = await client.call('Runtime.evaluate', {
        expression: inspectExpression,
        returnByValue: true
      }, 8000);
      if (response.exceptionDetails) throw new Error('Renderer inspection failed.');
      return { target, metrics: response.result?.value || {} };
    });
  } catch (error) {
    await log(`Could not inspect renderer ${target.id || '(unknown)'}: ${String(error.message).slice(0, 160)}`);
    return null;
  }
}

async function disposePage(target) {
  try {
    await withPage(target, client => client.call('Runtime.evaluate', {
      expression: disposeExpression,
      returnByValue: true
    }, 5000));
  } catch (error) {
    await log(`Could not detach Nova from renderer ${target.id || '(unknown)'}: ${String(error.message).slice(0, 140)}`);
  }
}

let failures = 0;
let lastSuccess = 0;
let selectedTargetId = null;
let lastSelectionLog = '';
let lastRuntimeDiagnostic = '';
let lastRuntimeDiagnosticAt = 0;
await log(`Bridge started on loopback port ${port}. It will attach to one primary Codex renderer. Explicit launch session: ${launchSession ? 'yes' : 'no'}.`);

while (processStillExists(appPid)) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
      signal: AbortSignal.timeout(1500),
      redirect: 'error'
    });
    if (!response.ok) throw new Error(`DevTools endpoint returned HTTP ${response.status}.`);
    const targets = await response.json();
    failures = 0;

    const pages = targets.filter(isCodexPage);
    const inspected = (await Promise.all(pages.map(inspectPage))).filter(Boolean);
    const primary = selectPrimaryPage(inspected);

    if (primary) {
      const { target, metrics } = primary;
      const snapshot = `${target.id}:${metrics.innerWidth}x${metrics.innerHeight}:${metrics.visibilityState}:${Boolean(metrics.focused)}`;
      if (snapshot !== lastSelectionLog) {
        await log(`Primary renderer selected: ${snapshot}; title=${String(metrics.title).slice(0, 80)}; candidates=${inspected.map(item => `${item.target.id}:${item.metrics.innerWidth}x${item.metrics.innerHeight}`).join(',')}`);
        lastSelectionLog = snapshot;
      }

      // Remove earlier attachments from every non-primary renderer. This fixes
      // the split-window effect caused by injecting into all app:// pages.
      for (const item of inspected) {
        if (item.target.id !== target.id) await disposePage(item.target);
      }

      try {
        const evaluation = await withPage(target, client => client.call('Runtime.evaluate', {
          expression: injectionScript,
          returnByValue: true,
          awaitPromise: true,
          userGesture: true
        }, 20000));
        if (evaluation?.exceptionDetails) throw new Error('The primary Codex page rejected the wallpaper module.');
        const value = evaluation?.result?.value;
        if (value?.installed || value?.alreadyActive) {
          lastSuccess = Date.now();
          const shouldRefreshDiagnostic = value?.installed
            || Date.now() - lastRuntimeDiagnosticAt >= 10000;
          if (shouldRefreshDiagnostic) {
            const diagnostic = value?.alreadyActive
              ? await withPage(target, client => client.call('Runtime.evaluate', {
                  expression: `window.__codexPerlicaNova__?.getDiagnostics?.() || null`,
                  returnByValue: true
                }, 5000)).catch(() => null)
              : null;
            const detail = diagnostic?.result?.value || value;
            const snapshot = JSON.stringify(detail);
            if (snapshot !== lastRuntimeDiagnostic) {
              await log(`Nova active on ${target.id}: ${snapshot}`);
              lastRuntimeDiagnostic = snapshot;
            }
            lastRuntimeDiagnosticAt = Date.now();
          }
        } else {
          await log(`Nova returned an unexpected installation result on ${target.id}: ${JSON.stringify(value ?? null)}`);
        }
        selectedTargetId = target.id;
      } catch (error) {
        await log(`Could not install on primary renderer ${target.id}: ${String(error.message).slice(0, 180)}`);
      }
    } else if (selectedTargetId) {
      await log('No visible Codex renderer has a usable viewport; keeping the previous page state until a primary renderer appears.');
    }
  } catch (error) {
    failures++;
    if (failures === 1 || failures % 100 === 0) {
      await log(`Waiting for Codex: ${String(error.message).slice(0, 180)}`);
    }
  }

  if (!processStillExists(appPid)) break;
  await sleep(lastSuccess ? 1800 : 200);
}

await log(`Bridge stopped. Last successful page update: ${lastSuccess ? new Date(lastSuccess).toISOString() : 'none'}.`);
