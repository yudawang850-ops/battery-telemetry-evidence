// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, mkdir, readFile, writeFile, cp, rm, copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {classify, queries, receiptMatches} from '../src/classify.mjs';

const root = fileURLToPath(new URL('..',import.meta.url));
const cases = JSON.parse(await readFile(path.join(root,'fixtures/cases.json'),'utf8'));
const output = path.join(root,'evidence');
const scratch = await mkdtemp(path.join(tmpdir(),'telemetry-demo-'));
const publisher = path.join(scratch,'publisher');
const receiver = path.join(scratch,'receiver');
const staging = path.join(scratch,'evidence');
const bins = {box:'@knolo/box/bin/knolo-box.mjs', cli:'@knolo/cli/bin/knolo.mjs', mcp:'@knolo/mcp/bin/knolo-mcp.mjs'};
function isolated(home) {
  const env = {...process.env};
  for (const key of Object.keys(env)) if (/^KNOLO_|^GROK_|^XDG_/i.test(key)) delete env[key];
  return {...env,HOME:home,USERPROFILE:home};
}
function run(bin,args,home=receiver) {
  const r = spawnSync(process.execPath,[path.join(root,'node_modules',bins[bin]),...args],{env:isolated(home),cwd:root,encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
  if (r.error) throw r.error;
  assert.equal(r.status,0,r.stderr || r.stdout);
  return r.stdout.trim();
}
const json = (bin,args,home) => JSON.parse(run(bin,args,home));
let child;
try {
  await mkdir(publisher,{recursive:true}); await mkdir(receiver,{recursive:true});
  await mkdir(staging); await mkdir(path.join(publisher,'managed'));
  await cp(path.join(root,'skills'),path.join(publisher,'skills'),{recursive:true});
  const config = path.join(publisher,'box.config.json');
  run('box',['init','--config',config,'--root',publisher,'--skills',path.join(publisher,'skills'),'--managed-skills',path.join(publisher,'managed'),'--agent','synthetic-publisher'],publisher);
  run('box',['build','--config',config],publisher);
  const report = json('box',['export','--config',config,'--out',path.join(publisher,'share'),'--license','Apache-2.0'],publisher);
  assert.equal(report.ok,true); assert.deepEqual(report.findings,[]);
  assert.deepEqual(report.images.map(i=>i.scope),['skills']);
  const pin = report.images[0];
  const image = path.join(staging,'skills.v5'), policy = path.join(staging,'policy.json');
  await copyFile(path.join(publisher,'share','skills.v5'),image);
  await copyFile(path.join(publisher,'.knolo','box','policy.json'),policy);
  assert.equal(createHash('sha256').update(await readFile(image)).digest('hex'),pin.sha256);
  await writeFile(path.join(staging,'pin.json'),JSON.stringify({license:'Apache-2.0',sha256:pin.sha256,stateRoot:pin.stateRoot,bytes:pin.bytes,chunks:pin.chunks},null,2)+'\n');
  const verifyImage = json('cli',['verify',image]);
  const mount = path.join(receiver,'knolo-mcp.json'),audit = path.join(receiver,'audit');
  await mkdir(audit);
  run('cli',['mount','add','sha256:'+pin.sha256,'--path',image,'--policy',policy,'--config',mount,'--id','skills','--agent','synthetic-reader','--audit-dir',audit]);
  child = spawn(process.execPath,[path.join(root,'node_modules',bins.mcp),'--config',mount],{env:isolated(receiver),cwd:root,stdio:['pipe','pipe','pipe']});
  let stderr=''; child.stderr.setEncoding('utf8');child.stderr.on('data',chunk=>stderr+=chunk);
  let next=1; const pending=new Map();
  const lines=createInterface({input:child.stdout});
  lines.on('line',line=>{let m;try{m=JSON.parse(line)}catch{return}
    if (pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}
  });
  function failPending(err){for(const p of pending.values()){clearTimeout(p.timer);p.reject(err)}pending.clear()}
  child.on('error',failPending);child.on('exit',code=>failPending(Error('MCP exited: '+code+' '+stderr)));
  function request(method,params={}){const id=next++;return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('MCP timeout: '+method+' '+stderr));},20000);
    pending.set(id,{resolve,reject,timer});
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  })}
  const init=await request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'telemetry-demo',version:'1.0.0'}});
  assert.equal(init.serverInfo.name,'knolo');
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const available=await request('tools/list');
  for (const tool of ['knolo_search','knolo_get','knolo_verify']) assert(available.tools.some(t=>t.name===tool));
  async function call(name,args) {
    const data=await request('tools/call',{name,arguments:args});
    assert.notEqual(data.isError,true,JSON.stringify(data));
    assert(data.structuredContent);
    return data.structuredContent;
  }
  const imageCheck=await call('knolo_verify',{imageId:'skills'});
  assert.equal(imageCheck.results[0].valid,true); assert.equal(imageCheck.results[0].stateRoot,pin.stateRoot);
  const entries=[];
  for(const c of cases) {
    const actual=classify(c.records);
    assert.equal(actual.rule,c.expected);
    const query=queries[actual.rule];
    const search=await call('knolo_search',{query,imageIds:['skills']});
    assert(search.hits.length>0,'No evidence for '+query);
    const hit=search.hits.find(h=>h.excerpt.includes(actual.rule)) ?? search.hits[0];
    const loaded=await call('knolo_get',{imageId:hit.imageId,objectId:hit.objectId,stateRoot:hit.stateRoot});
    assert.equal(hit.stateRoot,pin.stateRoot);
    assert(receiptMatches(c.records,query,loaded.content),JSON.stringify(loaded));
    assert(search.receipts.length===1);
    const receipt=search.receipts[0];
    const source=JSON.parse(await readFile(path.join(audit,receipt.receiptId+'.json'),'utf8'));
    assert.equal(source.version,'openclaw-knolo-query-v1');
    const bundle=path.join(staging,c.id+'.receipt.json');
    run('cli',['receipt','export',receipt.receiptId,'--config',mount,'--redact','--out',bundle]);
    const verified=json('cli',['receipt','verify',bundle,'--pack',image]);
    const cited=json('cli',['receipt','cite',bundle,'--pack',image]);
    entries.push({caseId:c.id,classification:actual,query,evidenceText:loaded.content,objectId:hit.objectId,receiptId:receipt.receiptId,bundle:c.id+'.receipt.json',verified,cited});
    console.log('PASS',c.id,actual.rule,receipt.receiptId);
  }
  // Each wrong, yet independently verified, query must still be rejected for a case.
  let mismatches=0;
  for(const c of cases)for(const e of entries) if(e.caseId!==c.id){assert.equal(receiptMatches(c.records,e.query,e.evidenceText),false);mismatches++}
  assert.equal(mismatches,30);
  await writeFile(path.join(staging,'results.json'),JSON.stringify({imageVerified:verifyImage,receiptCount:entries.length,rejectedWrongCaseBindings:mismatches,entries},null,2)+'\n');
  // Publish only after the entire demonstration succeeds.
  await rm(output,{recursive:true,force:true});
  await cp(staging,output,{recursive:true});
  console.log('PIN:',JSON.stringify({sha256:pin.sha256,stateRoot:pin.stateRoot}));
  console.log('Verified and cited',entries.length,'receipts; rejected',mismatches,'wrong case pairings.');
} finally {
  if(child) child.kill();
  await rm(scratch,{recursive:true,force:true});
}
