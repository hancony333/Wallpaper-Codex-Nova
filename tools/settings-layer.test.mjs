import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../client/injected.js', import.meta.url), 'utf8');

test('wallpaper and settings controls use separate DOM hosts', () => {
  assert.match(source, /const hostId = 'codex-perlica-nova-root'/);
  assert.match(source, /const controlsHostId = 'codex-perlica-nova-controls'/);
  assert.match(source, /const controlsHost = document\.createElement\('div'\)/);
  assert.match(source, /const controlsShadow = controlsHost\.attachShadow/);
});

test('settings control host stays above Codex while ignoring background clicks', () => {
  assert.match(source, /zIndex: '2147483647', pointerEvents: 'none'/);
  assert.match(source, /\.gear \{[^}]*pointer-events:auto/s);
  assert.match(source, /\.veil \{[^}]*pointer-events:auto/s);
});

test('wallpaper media remains in the behind-the-app host', () => {
  assert.match(source, /const wall\$ = selector => shadow\.querySelector\(selector\)/);
  assert.match(source, /wall\$\('#wall-video'\)/);
  assert.match(source, /wall\$\('#wall-image'\)/);
});

test('dispose removes both layers and disconnects observers', () => {
  assert.match(source, /host\.remove\(\); controlsHost\.remove\(\)/);
  assert.match(source, /for \(const observer of observedRoots\.values\(\)\) observer\.disconnect\(\)/);
  assert.match(source, /clearInterval\(surfaceRefreshTimer\)/);
});

test('large opaque workspace surfaces are made transparent', () => {
  assert.match(source, /function hasLargeViewportFootprint\(/);
  assert.match(source, /visibleWidth >= viewportWidth \* 0\.52/);
  assert.match(source, /visibleHeight >= viewportHeight \* 0\.60/);
  assert.match(source, /function isLargePaintedSurface\(/);
  assert.match(source, /background-image: none !important/);
  assert.match(source, /data-perlica-nova-clear-surface/);
});

test('surface detection traverses nested open Shadow DOM roots', () => {
  assert.match(source, /function discoverOpenShadowRoots\(/);
  assert.match(source, /if \(element\.shadowRoot\)/);
  assert.match(source, /pending\.push\(element\.shadowRoot\)/);
  assert.match(source, /installShadowRootSupport\(element\.shadowRoot\)/);
  assert.match(source, /:host\(\[\$\{clearSurfaceAttribute\}="true"\]\)/);
  assert.match(source, /const roots = \[document, \.\.\.shadowRoots\]/);
});

test('surface detection rescans after late-rendered UI and layout changes', () => {
  assert.match(source, /new MutationObserver\(records/);
  assert.match(source, /window\.addEventListener\('resize', scheduleSurfaceScan/);
  assert.match(source, /setInterval\(scheduleSurfaceScan, 1500\)/);
  assert.match(source, /observedRoots\.set\(root, observer\)/);
});
