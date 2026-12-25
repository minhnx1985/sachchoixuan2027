const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const baseline='http://127.0.0.1:4173/';
const words='Mở sách đầu năm. Tết, kiếm, ấm, cuốn, đến, mắm, rất, hết. Đặng Nguyễn Võ Lưỡng Thuỷ, Ả Ắ Ằ Ẳ Ẵ Ặ Ấ Ầ Ẩ Ẫ Ậ Ế Ề Ể Ễ Ệ Ố Ồ Ổ Ỗ Ộ Ớ Ờ Ở Ỡ Ợ Ứ Ừ Ử Ữ Ự Ỳ Ỵ Ỷ Ỹ';
const ua='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
(async()=>{
 assert.equal(fs.readFileSync('public/index.html','utf8').normalize('NFC'),fs.readFileSync('public/index.html','utf8'));
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const width of [390,1440]){
   const ctx=await b.newContext({viewport:{width,height:900},userAgent:ua});
   const p=await ctx.newPage();let external=0;
   await p.route('**/*',r=>{const url=new URL(r.request().url());if(url.hostname!=='127.0.0.1'){external++;return r.abort()}if(url.pathname==='/api/visits')return r.fulfill({status:200,json:{count:1234}});return r.continue()});
   await p.goto(baseline);
   await p.evaluate(()=>document.fonts.ready);
   const c=await ctx.newCDPSession(p);
   await c.send('DOM.enable');await c.send('CSS.enable');
   const root=(await c.send('DOM.getDocument')).root.nodeId;
   for(const [sel,expected] of [['#mo-sach h2','Gelasio'],['#mo-sach p','Gelasio'],['#mo-sach figcaption','Gelasio'],['.person>span:last-child','Gelasio'],['header nav a','Arimo'],['.dealer-link','Arimo'],['#visit-counter','Arimo'],['.hero .series span','Noto Serif SC']]){
    const nodeId=(await c.send('DOM.querySelector',{nodeId:root,selector:sel})).nodeId;
    assert.ok(nodeId,sel);
    const fonts=(await c.send('CSS.getPlatformFontsForNode',{nodeId})).fonts;
    console.log(width,sel,fonts.map(f=>f.familyName+':'+f.glyphCount).join(', '));
    assert.ok(fonts.length&&fonts.every(f=>f.isCustomFont&&f.familyName.includes(expected)),sel+' fell back to OS font '+JSON.stringify(fonts));
   }
   const widths=await p.evaluate(async text=>{
    const c=document.createElement('canvas'),g=c.getContext('2d');const out=[];
    for(const style of ['400 28px "Nha Serif"','italic 400 28px "Nha Serif"','600 28px "Nha Sans"']){
     await document.fonts.load(style,text);
     g.font=style;out.push([style,g.measureText(text.normalize('NFC')).width,g.measureText(text.normalize('NFD')).width]);
    }return out;
   },words);
   for(const [family,nfc,nfd] of widths){assert.ok(Math.abs(nfc-nfd)<.01,family+' NFD differs '+nfc+' '+nfd)}
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.equal(external,0,'Fonts or assets requested a third-party host');
   await p.locator('#mo-sach').screenshot({path:'evidence/font-fixed-'+width+'.png'});
   await ctx.close();
  }
  // If network/browser rejects webfonts, a complete traditional fallback remains usable.
  const ctx=await b.newContext({viewport:{width:390,height:900},userAgent:ua});
  const p=await ctx.newPage();await p.route('**/fonts/*',r=>r.abort());await p.route('**/api/visits',r=>r.fulfill({status:503,json:{error:'test'}}));
  await p.goto(baseline);await p.evaluate(()=>document.fonts.ready);
  assert.ok(await p.locator('#mo-sach h2').isVisible());assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.locator('#mo-sach').screenshot({path:'evidence/font-fallback-390.png'});
  await ctx.close();
  console.log('Font regression PASS (Windows UA emulated; custom font glyph runs verified; not actual Windows OS).');
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
