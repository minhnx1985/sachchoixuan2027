const assert = require('node:assert/strict');
const {chromium} = require('playwright');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const context=await browser.newContext({viewport:{width:390,height:844}});
    const sessions=new Set();const ids=[];let posts=0;
    await context.route('**/api/visits',route=>{
      const body=route.request().postDataJSON();assert.deepEqual(Object.keys(body),['token']);
      assert.equal(route.request().method(),'POST');
      assert.match(body.token,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      ids.push(body.token);posts++;sessions.add(body.token);
      return route.fulfill({status:200,json:{count:sessions.size}});
    });
    const p=await context.newPage();await p.goto('http://127.0.0.1:4173/');
    await p.locator('#visit-counter').waitFor({state:'visible'});assert.equal(await p.locator('#visit-counter').innerText(),'Lượt truy cập: 1');
    assert.equal(posts,1);
    await p.addScriptTag({url:'/visits.js'}); // Simulate an accidental repeated script initialization.
    await p.locator('.hero-actions a[href="#dat-mua"]').click();
    assert.equal(posts,1);
    await p.reload();await p.locator('#visit-counter').waitFor({state:'visible'});
    assert.equal(await p.locator('#visit-counter').innerText(),'Lượt truy cập: 1');assert.equal(posts,2);assert.equal(ids[0],ids[1]);
    const q=await context.newPage();await q.goto('http://127.0.0.1:4173/');await q.locator('#visit-counter').waitFor({state:'visible'});
    assert.equal(await q.locator('#visit-counter').innerText(),'Lượt truy cập: 2');assert.notEqual(ids[1],ids[2]);
    await context.close();
    const offline=await browser.newContext();await offline.route('**/api/visits',r=>r.fulfill({status:503,json:{error:'counter_unavailable'}}));
    const fail=await offline.newPage();await Promise.all([fail.waitForResponse(r=>r.url().includes('/api/visits')),fail.goto('http://127.0.0.1:4173/')]);
    assert.equal(await fail.locator('#visit-counter').isVisible(),false);assert.equal(await fail.locator('#visit-counter').textContent(),'');
    await offline.close();console.log('Browser counter PASS: duplicate script/hash/reload, fresh tab, unavailable-store hide. No production requests.');
  } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
