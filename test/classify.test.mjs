// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classify, queries, receiptMatches} from '../src/classify.mjs';
const cases = JSON.parse(readFileSync(new URL('../fixtures/cases.json', import.meta.url), 'utf8'));

for (const c of cases) {
  test(c.id, () => {
    assert.equal(classify(c.records).rule, c.expected);
    if (c.missing !== undefined) assert.equal(classify(c.records).missing, c.missing);
  });
}
test('reject missing, null, infinite, unsafe and malformed samples', () => {
  const good = {seq:1,timeMs:10,reading:1};
  for (const bad of [null, {}, {...good,reading:NaN}, {...good,reading:Infinity}, {...good,reading:undefined}, {...good,reading:'1'}, {...good,seq:-1}, {...good,seq:Number.MAX_SAFE_INTEGER+1}, {...good,timeMs:0.5}]) {
    assert.equal(classify([good,bad]).rule, 'RULE-INVALID');
  }
  for (const invalid of [null, [], [good], [good,,good], {}]) assert.equal(classify(invalid).rule, 'RULE-INVALID');
});
test('priority is invalid > duplicate > chronology > gap > constant or moving', () => {
  const row = (seq,timeMs,reading=1) => ({seq,timeMs,reading});
  assert.equal(classify([row(1,0),row(4,1),row(3,2)]).rule, 'RULE-ORDER');
  assert.equal(classify([row(1,0),row(4,1),row(1,2)]).rule, 'RULE-REPLAY');
  assert.equal(classify([row(1,0),row(1,1),row(2,2,null)]).rule, 'RULE-INVALID');
  assert.equal(classify([row(1,0),row(2,0)]).rule, 'RULE-ORDER');
});
test('wrong-rule receipts fail case binding even when their own evidence is valid', () => {
  for (const c of cases) {
    for (const other of cases) {
      assert.equal(receiptMatches(c.records, queries[other.expected], other.expected), c.expected === other.expected);
    }
    assert.equal(receiptMatches(c.records, queries[c.expected], 'unrelated result'), false);
  }
});
