// Machine-readable report of the loaded lockfile: one row per package (CSV) or a full JSON document
// with summary, duplicates + suggestions and, when comparing, the diff.
import { suggest } from './dedupe.js';
import { licenseFlag } from '../shared/license.js';
import { KIND_NAMES as KIND } from './parsers/builder.js';

/** extras: { pkgData?, vulns?: Map<idx,{ids}>, cmp?: { oldName, diff } } */
export function packageRows(g, bfs, extras = {}) {
  const { pkgData, vulns } = extras;
  const rows = [];
  for (let i = 1; i < g.name.length; i++) {
    const license = (pkgData && pkgData.license[i]) || g.license[i] || '';
    const bytes = pkgData && !Number.isNaN(pkgData.bytes[i]) ? pkgData.bytes[i] : null;
    rows.push({
      name: g.name[i],
      version: g.version[i],
      direct: KIND[g.rootKind[i]] || '',
      dev: !!g.dev[i],
      optional: !!g.optional[i],
      depth: bfs.dist[i] >= 0 ? bfs.dist[i] : null,
      dependencies: g.depOff[i + 1] - g.depOff[i],
      transitive: g.transitive[i] >= 0 ? g.transitive[i] : null,
      dependents: g.revOff[i + 1] - g.revOff[i],
      versionsInstalled: g.dupCount[i] || 1,
      inCycle: !!g.inCycle[i],
      license,
      licenseFlag: license || pkgData ? licenseFlag(license) || '' : '',
      sizeBytes: bytes,
      sizeSource: bytes == null ? '' : pkgData.source,
      vulnerabilities: vulns && vulns.get(i) ? vulns.get(i).ids.join(' ') : '',
      resolved: g.resolved[i] || '',
    });
  }
  return rows;
}

const cell = (v) => {
  if (v == null) return '';
  const s = String(v);
  // quote when needed; neutralise spreadsheet formulas
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCSV(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}

export function toJSON(g, bfs, extras = {}) {
  const m = g.meta;
  const doc = {
    generatedBy: 'Lockfile Explorer',
    generatedAt: new Date().toISOString(),
    lockfile: { file: m.file, format: m.format, root: `${g.name[0]}${g.version[0] ? '@' + g.version[0] : ''}` },
    summary: {
      packages: m.packages, edges: m.edges, directProd: m.directProd, directDev: m.directDev, devOnly: m.devCount,
      cycles: m.cycles, duplicatedLibraries: m.dupNames, warnings: m.warnings,
      sizeBytes: extras.pkgData ? { source: extras.pkgData.source, known: extras.pkgData.known, total: extras.pkgData.total, onDisk: extras.pkgData.diskBytes } : null,
      vulnerablePackages: extras.vulns ? extras.vulns.size : null,
    },
    duplicates: g.duplicates.map((d) => {
      const s = suggest(g, d);
      return {
        name: d.name,
        versions: s.versions,
        suggestion: s.kind === 'merge' ? { merge: s.target } : { blockedBy: s.blockers.map((b) => ({ dependent: `${g.name[b.from]}@${g.version[b.from]}`, wants: b.range })) },
      };
    }),
    packages: packageRows(g, bfs, extras),
  };
  if (extras.cmp) {
    const d = extras.cmp.diff;
    doc.comparison = {
      against: extras.cmp.oldName, summary: d.summary,
      added: d.added.map((e) => ({ name: e.name, versions: e.to, direct: e.direct })),
      removed: d.removed.map((e) => ({ name: e.name, versions: e.from, direct: e.direct })),
      changed: d.changed.map((e) => ({ name: e.name, from: e.from, to: e.to, bump: e.bump, downgrade: e.downgrade, direct: e.direct })),
    };
  }
  return JSON.stringify(doc, null, 2);
}
