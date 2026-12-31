import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeLaunchSession, shouldShowWelcome } from '../src/launch-session.mjs';

const bridge = await readFile(new URL('../src/bridge.mjs', import.meta.url), 'utf8');
const launcher = await readFile(new URL('../tools/launch.ps1', import.meta.url), 'utf8');
const injected = await readFile(new URL('../client/injected.js', import.meta.url), 'utf8');

test('accepts only a 32-character hexadecimal launch token', () => {
  assert.equal(normalizeLaunchSession('0123456789abcdef0123456789ABCDEF'), '0123456789abcdef0123456789abcdef');
  assert.equal(normalizeLaunchSession(''), '');
  assert.equal(normalizeLaunchSession('not-a-session'), '');
});

test('shows the welcome screen only for a fresh explicit Nova launch', () => {
  assert.equal(shouldShowWelcome({ launchSession: '0123456789abcdef0123456789abcdef', lastLaunchSession: null, introEnabled: true }), true);
  assert.equal(shouldShowWelcome({ launchSession: '0123456789abcdef0123456789abcdef', lastLaunchSession: '0123456789abcdef0123456789abcdef', introEnabled: true }), false);
  assert.equal(shouldShowWelcome({ launchSession: '', lastLaunchSession: null, introEnabled: true }), false);
  assert.equal(shouldShowWelcome({ launchSession: '0123456789abcdef0123456789abcdef', lastLaunchSession: null, introEnabled: false }), false);
});

test('launcher creates a new session and passes it to the local bridge', () => {
  assert.match(launcher, /\[guid\]::NewGuid\(\)\.ToString\('N'\)/);
  assert.match(launcher, /\$bridgeScript, "\$port", "\$ownerPid", \$launchSession/);
  assert.match(bridge, /normalizeLaunchSession\(process\.argv\[4\]/);
  assert.match(bridge, /window\.__perlicaNovaLaunchSession/);
});

test('welcome voice waits for the focused, visible splash and its first video frame', () => {
  assert.match(injected, /const validLaunchSession = \/\^\[a-f0-9\]\{32\}\$\/i\.test\(launchSession\)/);
  assert.match(injected, /if \(!intro \|\| !validLaunchSession\) return/);
  assert.match(injected, /document\.visibilityState !== 'visible'/);
  assert.match(injected, /document\.hasFocus\(\)/);
  assert.match(injected, /rect\.width >= window\.innerWidth \* 0\.95/);
  assert.match(injected, /requestVideoFrameCallback/);
  assert.match(injected, /let splashVisibleConfirmed = false/);
  assert.match(injected, /let splashVideoFramePresented = false/);
  assert.match(injected, /let welcomeVoiceStarted = false/);

  const welcome = injected.slice(injected.indexOf('async function runWelcome()'), injected.indexOf('if (intro) intro.onSkip'));
  const visibleGate = welcome.indexOf('await waitForSplashVisibility(intro)');
  const videoStart = welcome.indexOf('await splashVideo.play()');
  const paintGate = welcome.indexOf('await waitForSplashPaint(intro)');
  const audioStart = welcome.indexOf('const audio = await playAudio(preferences.audioId, true)');
  assert.ok(visibleGate >= 0 && videoStart > visibleGate && paintGate > videoStart && audioStart > paintGate,
    'welcome audio must start only after the focused splash and video frame have been displayed');
  assert.match(welcome, /if \(!preferences\.voiceEnabled \|\| !preferences\.audioId\)/);
  assert.match(injected, /splashVisibleConfirmed, splashVideoFramePresented, welcomeVoiceStarted/);

  const createReady = injected.slice(injected.indexOf('api.ready = (async () =>'), injected.indexOf('return api;'));
  assert.doesNotMatch(createReady, /video\.play\(\)/, 'opening video must not start before the splash window is visible');
});

test('splash preference uses a new key so old wait-screen setting cannot suppress the new intro', () => {
  assert.match(injected, /introEnabled: await getPref\('launchSplashEnabled', false\)/);
  assert.match(injected, /save\('launchSplashEnabled', event\.target\.checked\)/);
});

test('splash contains its own fullscreen animated background and hides Codex until reveal', () => {
  assert.match(injected, /<video class="media" id="intro-video" autoplay muted loop playsinline(?: preload="auto")?>/);
  assert.match(injected, /html\[data-perlica-nova-intro\] body > :not\(#\$\{hostId\}\):not\(#\$\{introId\}\)/);
  assert.match(injected, /document\.documentElement\.removeAttribute\('data-perlica-nova-intro'\)/);
});
