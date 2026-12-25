import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createVisitHandler} from './api/visits.mjs';

const origin1 = 'https://sachchoixuan2027.vercel.app';
const origin2 = 'https://sachchoixuan2027.nhanam.vn';
const env = {VISIT_COUNTER_ENABLED:'1', VERCEL_ENV:'production', VISIT_REDIS_REST_URL:'https://redis.test/', VISIT_REDIS_REST_TOKEN:'test-only-placeholder'};
async function call(handler, {token=randomUUID(),origin=origin1,method='POST',host=new URL(origin1).host,extraHeaders={},body}={}) {
  const output = {status: 0, headers: {}, data: null};
  const req = {method,headers:{origin,host,'content-type':'application/json','sec-fetch-site':'same-origin',...extraHeaders},body:body??{token}};
  const res = {setHeader(name,value){output.headers[name]=value},status(s){output.status=s;return this},json(data){output.data=data;return this}};
  await handler(req,res);return output;
}

test('Counter is disabled without explicit activation/store configuration', async () => {
  for (const config of [{}, {VISIT_COUNTER_ENABLED:'1'}, {...env, VERCEL_ENV:'preview'}]) {
    const r=await call(createVisitHandler({env:config,fetchImpl:()=>{throw new Error('unexpected store call')}}));
    assert.equal(r.status,503);assert.equal(r.data.error,'counter_unavailable');assert.match(r.headers['Cache-Control'],/no-store/);
  }
});

test('Reject wrong methods, cross-origin, mismatched host and invalid payload without contacting the store', async () => {
  const handler = createVisitHandler({env,fetchImpl:()=>{throw new Error('unexpected store call')}});
  assert.equal((await call(handler,{method:'GET'})).status,405);
  assert.equal((await call(handler,{origin:'https://other.test'})).status,403);
  assert.equal((await call(handler,{origin:origin2})).status,403);
  assert.equal((await call(handler,{extraHeaders:{'sec-fetch-site':'cross-site'}})).status,403);
  assert.equal((await call(handler,{extraHeaders:{'content-type':'text/plain'}})).status,415);
  assert.equal((await call(handler,{extraHeaders:{'content-length':'2048'}})).status,413);
  assert.equal((await call(handler,{token:'not-a-uuid'})).status,400);
  assert.equal((await call(handler,{body:{token:randomUUID(),name:'extra data'}})).status,400);
});

test('Persistent test-store fixture: same session is counted once, new sessions share one aggregate across both domains and handler instances', async () => {
  const dir = await mkdtemp(join(tmpdir(),'nha-tap-counter-'));
  const file = join(dir,'store.json');await writeFile(file,'{"count":0,"sessions":[]}');
  // A serialized, disk-backed Redis REST fixture validates the API contract; it does NOT provision production Redis.
  let chain=Promise.resolve();const captured=[];
  const fakeFetch = (url, opts) => {
    const job=chain.then(async()=>{
      const command=JSON.parse(opts.body);captured.push(command);
      assert.equal(String(url),'https://redis.test/');assert.equal(opts.headers.Authorization,'Bearer test-only-placeholder');
      assert.equal(command[0],'EVAL');assert.equal(command[2],2);assert.match(command[1],/SET.*NX.*EX/s);assert.match(command[1],/INCR/);
      assert.equal(command[3],'nha-tap-2027:visits:v1:count');assert.match(command[4],/^nha-tap-2027:visits:v1:session:[0-9a-f]{64}$/);assert.equal(command[5],86400);
      const state=JSON.parse(await readFile(file,'utf8'));
      if (!state.sessions.includes(command[4])){state.sessions.push(command[4]);state.count++;await writeFile(file,JSON.stringify(state));}
      return new Response(JSON.stringify({result:state.count}),{status:200});
    });chain=job.catch(()=>{});return job;
  };
  try {
    const handler1=createVisitHandler({env,fetchImpl:fakeFetch});const first=randomUUID();
    const a=await call(handler1,{token:first});assert.equal(a.status,200);assert.equal(a.data.count,1);
    const repeats=await Promise.all(Array.from({length:10},()=>call(handler1,{token:first})));assert.ok(repeats.every(r=>r.status===200&&r.data.count===1));
    const handler2=createVisitHandler({env,fetchImpl:fakeFetch});const b=await call(handler2,{token:first,origin:origin2,host:new URL(origin2).host});assert.equal(b.data.count,1);
    const fresh=await Promise.all(Array.from({length:5},()=>call(handler2)));assert.deepEqual(fresh.map(r=>r.data.count).sort((a,b)=>a-b),[2,3,4,5,6]);
    assert.equal(JSON.parse(await readFile(file,'utf8')).count,6);
    assert.ok(captured.every(c=>!JSON.stringify(c).includes(first))); // Only the hash leaves the function.
  } finally {await rm(dir,{recursive:true,force:true})}
});

test('Unavailable store or malformed count never produces a fake value', async () => {
  for(const fake of [()=>Promise.reject(new Error('offline')),()=>Promise.resolve(new Response(JSON.stringify({result:-1}))),()=>Promise.resolve(new Response(JSON.stringify({result:'5'}))),()=>Promise.resolve(new Response('',{status:500}))]) {
    const r=await call(createVisitHandler({env,fetchImpl:fake}));assert.equal(r.status,503);assert.ok(!('count' in r.data));
  }
});
