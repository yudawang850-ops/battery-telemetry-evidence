// SPDX-License-Identifier: Apache-2.0
// Synthetic file-level consistency only; not a physical diagnostic.
export const queries = Object.freeze({
  'RULE-GAP': 'telemetrygap',
  'RULE-REPLAY': 'telemetryreplay',
  'RULE-ORDER': 'telemetryorder',
  'RULE-CONSTANT': 'telemetryconstant',
  'RULE-MOVING': 'telemetrymoving',
  'RULE-INVALID': 'telemetryinvalid'
});

function valid(row) {
  return row !== null && typeof row === 'object' && !Array.isArray(row)
    && Object.hasOwn(row, 'seq') && Object.hasOwn(row, 'timeMs') && Object.hasOwn(row, 'reading')
    && Number.isSafeInteger(row.seq) && row.seq >= 0
    && Number.isSafeInteger(row.timeMs) && row.timeMs >= 0
    && typeof row.reading === 'number' && Number.isFinite(row.reading);
}

export function classify(records) {
  if (!Array.isArray(records) || records.length < 2 || !Array.from(records).every(valid)) return {rule: 'RULE-INVALID'};
  const seen = new Set();
  for (const row of records) {
    if (seen.has(row.seq)) return {rule: 'RULE-REPLAY'};
    seen.add(row.seq);
  }
  let missing = 0;
  for (let i = 1; i < records.length; i++) {
    const before = records[i - 1], after = records[i];
    if (after.seq <= before.seq || after.timeMs <= before.timeMs) return {rule: 'RULE-ORDER'};
    missing += after.seq - before.seq - 1;
  }
  if (missing) return {rule: 'RULE-GAP', missing};
  return {rule: records.every(row => row.reading === records[0].reading) ? 'RULE-CONSTANT' : 'RULE-MOVING'};
}

// A valid receipt is not proof that it is the relevant receipt for a case.
// Match both the independent classification and an actual retrieved rule marker.
export function receiptMatches(records, query, evidenceText) {
  const {rule} = classify(records);
  return query === queries[rule] && typeof evidenceText === 'string'
    && new RegExp('(?:^|[^A-Z0-9-])' + rule + '(?:$|[^A-Z0-9-])').test(evidenceText);
}
