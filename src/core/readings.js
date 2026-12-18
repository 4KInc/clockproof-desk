// Tier B and C readings. The demo files use a simple, made-up CSV layout modelled on typical
// telematics and registry exports; no real provider's format is claimed.
//
//   # any comment line
//   date,odometer_km,tier,source
//   2026-03-14,41200,B,Telematics export (sample data)
//
// tier: B = trusted third-party snapshot (telematics, registry); C = document typed in
// (inspection, service record, roadworthiness certificate).

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KM = /^\d+(\.\d+)?$/; // plain decimal kilometres: no blanks, signs, hex or exponents
const realDate = (d) => {
  if (!DATE.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
};

export function looksLikeReadings(text) {
  return /^\s*date\s*,\s*odometer_km\s*,/im.test(text);
}

export function parseReadings(text, fileName) {
  const out = [];
  const errors = [];
  let header = null;
  const lines = String(text).split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const cells = line.split(',').map((c) => c.trim());
    if (!header) {
      header = cells.map((c) => c.toLowerCase());
      if (header[0] !== 'date' || header[1] !== 'odometer_km') errors.push(`line ${i + 1}: expected header date,odometer_km,tier,source`);
      return;
    }
    const [date, kmText, tierText = 'C', ...rest] = cells;
    const km = KM.test(kmText) ? Number(kmText) : NaN;
    const tier = tierText.toUpperCase();
    if (!realDate(date) || !Number.isFinite(km) || km < 0 || !['B', 'C'].includes(tier)) {
      errors.push(`line ${i + 1}: not a valid reading`);
      return;
    }
    out.push({ date, km, tier, source: rest.join(',') || fileName, file: fileName, line: i + 1 });
  });
  return { readings: out, errors };
}

export function daysBetween(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}
