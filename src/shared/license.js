// License fields come in many shapes: "MIT", { type: "MIT" }, [{ type: "MIT" }, …] (old "licenses").

/** Any package.json / registry / lockfile license value → SPDX-ish string ('' when missing). */
export function normalizeLicense(l) {
  if (!l) return '';
  if (typeof l === 'string') return l;
  if (Array.isArray(l)) return l.map(normalizeLicense).filter(Boolean).join(' OR ');
  if (typeof l === 'object') return l.type || '';
  return '';
}

/** Licenses worth a second look: strong/network copyleft, weak copyleft, custom, or nothing declared. */
export function licenseFlag(license) {
  if (!license) return 'none';
  if (/\b(AGPL|GPL|SSPL|EUPL|OSL|CC-BY-NC)/i.test(license)) return 'copyleft';
  if (/\b(LGPL|MPL|EPL|CDDL)\b/i.test(license)) return 'weak';
  if (/UNLICENSED|SEE LICENSE/i.test(license)) return 'custom';
  return null;
}
