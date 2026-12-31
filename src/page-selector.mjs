/** Select the largest visible Codex renderer so the wallpaper is not attached
 * to a narrow auxiliary window or hidden renderer. */
export function selectPrimaryPage(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return null;

  const candidates = entries.filter(entry => {
    const width = Number(entry?.metrics?.innerWidth);
    const height = Number(entry?.metrics?.innerHeight);
    return typeof entry?.target?.id === 'string'
      && Number.isFinite(width) && width >= 320
      && Number.isFinite(height) && height >= 240;
  });
  if (!candidates.length) return null;

  const visible = candidates.filter(entry => entry.metrics.visibilityState !== 'hidden');
  const pool = visible.length ? visible : candidates;

  return [...pool].sort((a, b) => {
    const areaA = Number(a.metrics.innerWidth) * Number(a.metrics.innerHeight);
    const areaB = Number(b.metrics.innerWidth) * Number(b.metrics.innerHeight);
    if (areaA !== areaB) return areaB - areaA;
    if (Boolean(a.metrics.focused) !== Boolean(b.metrics.focused)) {
      return Number(Boolean(b.metrics.focused)) - Number(Boolean(a.metrics.focused));
    }
    return String(a.target.id).localeCompare(String(b.target.id));
  })[0];
}
