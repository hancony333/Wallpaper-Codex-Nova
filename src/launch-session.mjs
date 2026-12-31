/** Validate a one-run startup token supplied by the Nova launcher. */
export function normalizeLaunchSession(value) {
  const token = String(value ?? '').trim().toLowerCase();
  return /^[a-f0-9]{32}$/.test(token) ? token : '';
}

/** Welcome UI is strictly tied to a fresh explicit Nova launch. */
export function shouldShowWelcome({ launchSession, lastLaunchSession, introEnabled }) {
  const current = normalizeLaunchSession(launchSession);
  return Boolean(current && current !== String(lastLaunchSession ?? '') && introEnabled !== false);
}
