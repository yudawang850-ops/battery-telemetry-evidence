// SPDX-License-Identifier: Apache-2.0
// Recheck published artifacts independently of the demo's results.json.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {classify, queries, receiptMatches} from '../src/classify.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const at=(name)=>path.join(root,'evidence',name);
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const pin=await read(at('pin.json'));
const image=at('skills.v5');
const imageBytes=await readFile(image);
const cases=await read(path.join(root,'fixtures/cases.json'));
const temp=await mkdtemp(path.join(tmpdir(),'telemetry-verify-'));
function cli(args,shouldPass=true) {
  const r=spawnSync(process.execPath,[path.join(root,'node_modules/@knolo/cli/bin/knolo.mjs'),...args],{cwd:root,encoding:'utf8',timeout:30000});
  if(r.error)throw r.error;
  if(!shouldPass){assert.notEqual(r.status,0,'tampered item was accepted');return}
  assert.equal(r.status,0,r.stderr||r.stdout);
  return JSON.parse(r.stdout);
}
try{
  assert.equal(createHash('sha256').update(imageBytes).digest('hex'),pin.sha256);
  const v=cli(['verify',image]);
  assert.equal(v.verified,true);
  const evidence=[];
  for(const c of cases){
    const file=at(c.id+'.receipt.json'),bundle=await read(file);
    const verify=cli(['receipt','verify',file,'--pack',image]);
    const cite=cli(['receipt','cite',file,'--pack',image]);
    assert.equal(verify.ok,true);assert.equal(verify.decision,'allow');
    assert.equal(verify.byteSha256,pin.sha256);assert.equal(verify.stateRoot,pin.stateRoot);
    assert.equal(cite.bundleSha256,'sha256-'+createHash('sha256').update(await readFile(file)).digest('hex'));
    const qr=bundle.receipt.queryResult;
    const term=qr.plan.textQuery.terms;
    assert.equal(term.length,1);assert.match(term[0].text,/^telemetry[a-z]+$/);
    const query=term[0].text;
    // Use the verified plan term, not an editable label in results.json.
    const result=cli(['query','FROM chunk SEARCH "'+query+'" LIMIT 8','--pack',image,'--json']);
    assert.equal(result.stateRoot,pin.stateRoot);
    assert.equal(result.hits.length,1);
    const hit=result.hits[0];
    assert(qr.hits.some(h=>h.objectId===hit.objectId));
    assert(bundle.receipt.authorization.allowedHits.some(h=>h.objectId===hit.objectId));
    assert(bundle.receipt.returned.some(h=>h.objectId===hit.objectId));
    assert.equal(classify(c.records).rule,c.expected);
    assert.equal(query,queries[c.expected]);
    assert(receiptMatches(c.records,query,hit.snippet));
    evidence.push({caseId:c.id,query,text:hit.snippet});
    console.log('VERIFIED',c.id,c.expected,verify.receiptId);
  }
  let wrong=0;
  for(const c of cases)for(const e of evidence)if(e.caseId!==c.id){assert.equal(receiptMatches(c.records,e.query,e.text),false);wrong++}
  assert.equal(wrong,30);
  const tampered=Buffer.from(imageBytes);tampered[tampered.length-1]^=1;
  const badImage=path.join(temp,'bad.v5');await writeFile(badImage,tampered);
  const first=at(cases[0].id+'.receipt.json');
  cli(['receipt','verify',first,'--pack',badImage],false);
  const badReceipt=await read(first);
  badReceipt.receipt.queryResult.plan.textQuery.terms[0].text='telemetryinvalid';
  const badFile=path.join(temp,'bad.json');await writeFile(badFile,JSON.stringify(badReceipt));
  cli(['receipt','verify',badFile,'--pack',image],false);
  console.log('6 receipts verified and cited; 30 wrong-case pairings rejected; 2 tamper probes rejected.');
}finally{await rm(temp,{recursive:true,force:true})}
