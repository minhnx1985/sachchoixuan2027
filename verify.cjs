const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const tmp = fs.mkdtempSync(require('node:os').tmpdir()+'/nha-tap-');
require('node:child_process').execFileSync('python3',['fixtures.py',tmp]);
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try {
 for(const width of [360,390,768,1440]){
  const errors=[];
  const ctx=await browser.newContext({viewport:{width,height:width>800?960:844},hasTouch:width<641});
  const p=await ctx.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
  let visitsRequests=0;
  await p.route('**/api/visits', r=>{visitsRequests++;return r.fulfill({status:200,json:{count:1234}})});
  await p.goto('http://127.0.0.1:4173/');
  await p.locator('#visit-counter').waitFor({state:'visible'});
  assert.equal(await p.locator('#visit-counter').innerText(),'Lượt truy cập: 1.234');
  assert.equal(visitsRequests,1);
  assert.ok(await p.locator('#visit-counter').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)<=12));
  assert.ok(await p.locator('footer').evaluate(e=>e.getBoundingClientRect().right<=innerWidth));
  await p.locator('footer').screenshot({path:'evidence/footer-visits-'+width+'.png'});
  assert.equal(await p.locator('h1').textContent(),'Sách chơi xuân');
  assert.ok(await p.locator('.hero figure img').evaluate(e=>e.naturalWidth>0));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const mockup=p.locator('.book-mockup img');
  await mockup.scrollIntoViewIfNeeded();
  await mockup.evaluate(i=>i.decode());
  assert.ok(await mockup.evaluate(i=>Math.abs(i.naturalWidth/i.naturalHeight-2048/1087)<.02));
  assert.equal(await p.locator('meta[property="og:image"]').getAttribute('content'),'https://sachchoixuan2027.vercel.app/images/cover/mockup-ntx-share.jpg');
  assert.equal(await p.locator('meta[property="og:image:width"]').getAttribute('content'),'1200');
  assert.equal(await p.locator('meta[property="og:image:height"]').getAttribute('content'),'630');
  assert.equal(await p.locator('meta[name="twitter:card"]').getAttribute('content'),'summary_large_image');
  assert.ok(!(await p.locator('#doc-thu').innerText()).includes('Mười trang trích từ Nhã Tập I.'));
  await p.locator('#mo-sach').screenshot({path:'evidence/mockup-'+width+'.png'});
  await p.evaluate(()=>window.scrollTo(0,0));
  await p.screenshot({path:'evidence/'+width+'.png'});
  const manuscripts = await p.locator('.features article:nth-child(2) a').evaluateAll(
    links => links.map(link => link.getBoundingClientRect().toJSON()));
  assert.ok(manuscripts.every(link => link.height >= 44));
  assert.ok(manuscripts[0].bottom <= manuscripts[1].top);
  if(width < 641) {
    const button = await p.locator('.hero .cta').first().boundingBox();
    const cover = await p.locator('.hero figure').boundingBox();
    assert.ok(button.y + button.height <= cover.y && button.y + button.height <= 844);
    console.log('CTA', width, Math.round(button.y), await p.locator('.hero figure img').evaluate(img=>img.currentSrc));
  }
  assert.equal(await p.locator('.entry-intro').count(),46);
  assert.equal(await p.locator('.section-intro').count(),9);
  await p.locator('.contents nav a[href="#g-tho"]').click();
  await p.waitForFunction(()=>Math.abs(document.querySelector('#g-tho').getBoundingClientRect().top-24)<3);
  for (const [alias, name] of [['Tran Hoang Cuong','Hoàng Cương'],['Luong Viet Dung','Uyên Thiểm'],['Vu Hoang Linh','Linh Vũ'],['Tung Nam','Nguyễn Tùng Lâm']]) {
    await p.locator('input').fill(alias);
    const card=p.locator('.person:visible');
    assert.equal(await card.last().locator('span').last().textContent(),name);
    if(name==='Uyên Thiểm') {
      assert.equal(await card.locator('.avatar img').count(),0);
      assert.equal(await card.locator('.avatar').textContent(),'UT');
    }
    await card.click();
    if(name==='Uyên Thiểm') {
      assert.equal(await p.locator('.profile img').count(),0);
      assert.equal(await p.locator('.profile .avatar').textContent(),'UT');
      assert.match(await p.locator('.profile').innerText(),/Châu chấu và dế chuông/);
    } else await p.locator('.profile img').evaluate(e=>e.decode());
    await p.mouse.click(2,2);
    assert.equal(await p.locator('dialog[open]').count(),0);
  }
  await p.locator('input').fill('');
  const refs=await p.locator('.features a').evaluateAll(es=>es.map(e=>e.hash));
  for(const ref of refs){await p.locator('.features a[href="'+ref+'"]').click();assert.equal(new URL(p.url()).hash,ref);assert.ok(await p.locator(ref).isVisible())}
  assert.equal(refs.length,2);
  assert.equal(await p.locator('.row').count(),50);
  assert.equal(await p.locator('.contents section').count(),9);
  const poems=p.locator('#g-tho .row');
  assert.deepEqual(await poems.evaluateAll(rows=>rows.map(row=>row.querySelector(':scope > span').textContent)),['122','127','130','134','137','138']);
  const nhuocLacPoem=p.locator('#tho-14-nhuoc-lac');
  assert.equal(await nhuocLacPoem.locator('.entry-title').textContent(),'14');
  assert.equal(await nhuocLacPoem.locator(':scope > span').textContent(),'134');
  assert.equal(await nhuocLacPoem.locator('button[data-person="nhuoc-lac"]').textContent(),'Nhược Lạc');
  await nhuocLacPoem.locator('button[data-person="nhuoc-lac"]').click();
  assert.equal(await p.locator('.profile .work a[href="#tho-14-nhuoc-lac"]').textContent(),'14');
  assert.match(await p.locator('.profile p').first().innerText(),/Chị góp bài thơ “14” trong Nhã Tập I\./);
  assert.ok(!(await p.locator('.profile p').first().innerText()).includes('trang 134'));
  assert.match(await p.locator('.profile .work small').innerText(),/tr\. 134/);
  await p.locator('.close').click();
  assert.match(await p.locator('.person[data-person="nhuoc-lac"]').getAttribute('data-roles'),/\bauthor\b/);
  assert.equal((await p.locator('.row>span').allTextContents()).filter(Boolean).length,50);
  assert.equal(await p.locator('#tet-cua-nguoi-gai-mong button').count(),2);
  assert.equal(await p.locator('.person').count(),54);
  for (const [pid,name] of [['dao-le-kim-oanh','Đào Lê Kim Oanh'],['nguyen-hong-nhung','Nguyễn Hồng Nhung']]) {
    assert.equal(await p.locator('[data-person="'+pid+'"]').count(),0);
    assert.equal(await p.locator('#p-'+pid).count(),0);
    await p.locator('input').fill(name);
    assert.equal(await p.locator('.person:visible').count(),0);
    assert.match(await p.locator('#nguoi [role="status"]').innerText(),/Chưa tìm thấy tên này/);
  }
  await p.locator('input').fill('');
  assert.equal(await p.locator('.person:visible').count(),54);
  assert.equal(await p.locator('#nguoi [role="status"]').innerText(),'54 người góp mặt');
  const roleFilter = p.getByRole('combobox', {name:'Lọc người góp mặt theo vai trò'});
  await roleFilter.selectOption('illustrator');
  assert.equal(await p.locator('.person:visible').count(),3);
  await roleFilter.selectOption('translator');
  await p.locator('input').fill('Vu Hoang Linh');
  assert.equal(await p.locator('.person:visible').count(),1);
  assert.equal(await p.locator('.person:visible').getAttribute('data-person'),'linh-vu');
  await p.locator('input').fill('');
  await roleFilter.selectOption('');

  for(const [pid,n] of [['hien-trang',2],['tu-chau',2],['le-bich',2],['anh-tram',1]]){
   const card=p.locator('.person[data-person="'+pid+'"]');
   if(width<641)await card.tap();else await card.click();
   assert.equal(await p.locator('.work').count(),n);
   if(pid==='hien-trang')assert.equal(await p.locator('.work small').filter({hasText:/^Dịch/}).count(),1);
   if(pid==='tu-chau')assert.equal(await p.locator('.work small').filter({hasText:/^Dịch/}).count(),2);
   if(pid==='anh-tram')assert.match(await p.locator('.profile p').first().innerText(),/thực hiện/);
   await p.keyboard.press('Shift+Tab');
   assert.ok(await p.locator('dialog').evaluate(d=>d.contains(document.activeElement)));
   const a=p.locator('.work a').first(),dest=await a.getAttribute('href');
   await a.click();assert.ok(await p.locator(dest).evaluate(e=>document.activeElement===e));
  }
  for(const id of ['phao-xuan','xuan-ha-noi']){
   assert.equal(await p.locator('#'+id+'>span').textContent(),id==='phao-xuan'?'340':'348');
   await p.locator('#'+id+' button').first().click();
   assert.ok(await p.locator('dialog').isVisible());
   await p.locator('.close').click();
  }
  const card=p.locator('.person[data-person="anne-carson"]');
  await card.scrollIntoViewIfNeeded();
  await card.locator('img').evaluate(img=>img.src='data:image/webp;base64,AA==');
  await p.waitForFunction(()=>document.querySelector('.person[data-person="anne-carson"] img').hidden);
  assert.ok(await card.locator('.avatar').isVisible());
  await p.locator('input').fill('che lan vien');
  assert.equal(await p.locator('.person:visible').count(),1);
  await p.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await p.locator('.person:visible .avatar').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
  assert.equal(await p.locator('.editions .edition-order').count(),0);
  const publisher=p.locator('#dat-mua .dealer-link--publisher');
  const ordinaryBuy=p.getByRole('link',{name:'Mua bản thường tại Nhã Nam',exact:true});
  const specialBuy=p.getByRole('link',{name:'Mua bản đặc biệt tại Nhã Nam',exact:true});
  assert.equal(await ordinaryBuy.locator('.dealer-logo img').getAttribute('src'),'/brand/nha-nam.png');
  assert.equal(await specialBuy.locator('.dealer-logo img').getAttribute('src'),'/brand/nha-nam.png');
  assert.equal(await ordinaryBuy.getAttribute('href'),'https://nhanam.vn/sach-choi-xuan-nha-tap-1');
  assert.equal(await specialBuy.getAttribute('href'),'https://nhanam.vn/sach-choi-xuan-nha-tap-1-ban-dac-biet');
  assert.match(await ordinaryBuy.innerText(),/Nhã Nam\s+Bản thường/);
  assert.match(await specialBuy.innerText(),/Nhã Nam\s+Bản đặc biệt/);
  for (const buy of [ordinaryBuy,specialBuy]) {assert.equal(await buy.getAttribute('target'),'_blank'); assert.ok((await buy.boundingBox()).height>=44);}
  assert.equal(await publisher.count(),2);
  assert.equal(await p.locator('#dat-mua .dealer-publisher').count(),0);
  const dealerLinks = p.locator('#dat-mua .dealer-link:not(.dealer-link--publisher)');
  assert.equal(await p.locator('#dat-mua h3').textContent(),'Đặt mua sách tại đây:');
  assert.deepEqual(await dealerLinks.evaluateAll(links => links.map(a=>a.getAttribute('href'))),[
    'https://tiki.vn/product-p279910928.html?spid=279910938',
    'https://www.fahasa.com/sach-choi-xuan-dinh-mui-2027-nha-tap-i.html',
    'https://www.fahasa.com/sach-choi-xuan-dinh-mui-2027-nha-tap-i-an-ban-dac-biet-s365-bia-cung.html',
    'https://www.facebook.com/binhbanbookofficial', 'https://www.facebook.com/sach.thanhvinh',
    'https://www.facebook.com/TiemSachNhungvisao',
    'https://www.facebook.com/congio.langthang.9/posts/pfbid026fQzEotcRZhq1fMBwHMoEbZAiWf1jPXLYLJcgkuF2R97ABQQBJjAogp42Y8hXvrYl'
  ]);
  await p.locator('#dat-mua').scrollIntoViewIfNeeded();
  assert.equal(await dealerLinks.count(),7);
  const regularFahasa=p.getByRole('link',{name:'FAHASA Bản thường',exact:true});
  const specialFahasa=p.getByRole('link',{name:'FAHASA Bản đặc biệt',exact:true});
  const hoang=p.getByRole('link',{name:'Hoàng Thu Phố',exact:true});
  const tiki=p.getByRole('link',{name:'Tiki',exact:true});
  for(const card of [regularFahasa,specialFahasa]) assert.equal(await card.locator('img').getAttribute('src'),'/images/dealers/fahasa.webp');
  assert.equal(await tiki.locator('img').getAttribute('src'),'/images/dealers/tiki.webp');
  assert.equal(await hoang.locator('img,.dealer-logo').count(),0);
  assert.equal(await hoang.evaluate(e=>getComputedStyle(e).justifyContent),'center');
  for(const card of [specialFahasa,hoang,tiki]) {
    const href=await card.getAttribute('href');
    // Simulate actual link navigation without contacting third-party sellers.
    await ctx.route(href,r=>r.fulfill({status:200,contentType:'text/html',body:'<title>Test purchase destination</title>'}));
    const [popup]=await Promise.all([p.waitForEvent('popup'),card.click()]);
    await popup.waitForLoadState('domcontentloaded');
    assert.equal(popup.url(),href);
    await popup.close();await ctx.unroute(href);
  }
  assert.ok(await dealerLinks.evaluateAll(links => links.every(a=>a.target==='_blank' && a.rel.includes('noopener') && a.getBoundingClientRect().height>=44)));
  for(const logo of await p.locator('#dat-mua img').all()) { await logo.evaluate(i=>i.decode()); assert.ok(await logo.evaluate(i=>i.naturalWidth>0)); }
  assert.equal(await p.locator('#dat-mua img').count(),8);
  assert.equal(await p.locator('#dat-mua .dealer-link').count(),9);
  assert.equal(await p.locator('#dat-mua .dealer-link .dealer-link').count(),0);
  const dealerBoxes=await p.locator('#dat-mua .dealer-link').evaluateAll(links=>links.map(a=>a.getBoundingClientRect().toJSON()));
  assert.ok(dealerBoxes.every(box=>Math.abs(box.width-dealerBoxes[0].width)<1 && Math.abs(box.height-dealerBoxes[0].height)<1));
  assert.equal(new Set(dealerBoxes.map(b=>Math.round(b.x))).size,3);
  assert.equal(new Set(dealerBoxes.map(b=>Math.round(b.y))).size,3);
  assert.ok(await p.locator('#dat-mua img').evaluateAll(images => images.every(img=>getComputedStyle(img).mixBlendMode==='multiply')));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.mouse.move(0,0);
  await p.locator('#dat-mua').screenshot({path:'evidence/dealers-'+width+'.png'});
  assert.ok(!(await p.locator('#an-ban').innerText()).includes('Thông tin đặt sách sẽ được cập nhật tại đây.'));
  await p.locator('input').fill('');
  const calligrapher=p.locator('.person[data-person="nguyen-van-de"]');
  await roleFilter.selectOption('calligrapher');
  assert.equal(await p.locator('.person:visible').count(),1);
  await calligrapher.click();
  assert.match(await p.locator('.profile').innerText(),/viết thư pháp chữ “Nhã Tập Xuân” trên bìa và trong trang 3/);
  await p.locator('.close').click();
  await roleFilter.selectOption('');
  const nhuHien=p.locator('.person[data-person="nguyen-thi-nhu-hien"]');
  await nhuHien.click();
  await p.locator('.profile img').evaluate(i=>i.decode());
  assert.match(await p.locator('.profile').innerText(),/sinh năm 1990, quê Nông Sơn/);
  assert.match(await p.locator('.profile').innerText(),/Đất nở hoa/);
  assert.equal(await p.locator('.profile .photo-credit a').getAttribute('href'),'https://baodanang.vn/nguyen-thi-nhu-hien-que-nha-bam-re-trong-tung-con-chu-3129535.html');
  await p.locator('.close').click();
  await p.locator('.person[data-person="ngo-hai-son"]').click();
  assert.match(await p.locator('.profile').innerText(),/Everest Triple Crown/);
  assert.match(await p.locator('.profile').innerText(),/Người tìm mình trên núi cao/);
  await p.locator('.close').click();
  await p.locator('.person[data-person="vu-mai-huong"]').click();
  await p.locator('.profile img').evaluate(i=>i.decode());
  assert.match(await p.locator('.profile').innerText(),/Vừ Thị Mai Hương/);
  assert.match(await p.locator('.profile').innerText(),/Bay trong gió núi/);
  assert.match(await p.locator('.profile').innerText(),/Tết của người gái Mông/);
  assert.equal(await p.locator('.profile .photo-credit a').getAttribute('href'),'https://baotuyenquang.com.vn/van-hoa/202412/vu-thi-mai-huong-nguoi-ke-truyen-thay-loi-da-nui-10e3ed0');
  await p.locator('.close').click();
  await p.locator('.person[data-person="nguyen-minh-tien"]').click();
  assert.match(await p.locator('.profile').innerText(),/sáng lập Sense Food Lab/);
  assert.match(await p.locator('.profile').innerText(),/Bún gạo lứt trộn chay/);
  await p.locator('.close').click();
  assert.equal(await p.locator('#doc-thu .reader-original').getAttribute('href'),'/samples/sach-choi-xuan-2027-doc-thu.pdf');
  assert.equal(await p.locator('.hero-actions .cta').count(),2);
  assert.equal(await p.locator('.hero-actions .cta').first().textContent(),'Đặt mua sách');
  assert.equal(await p.locator('.hero-actions .cta').first().getAttribute('href'),'#dat-mua');
  await p.locator('.hero-actions .cta').first().click();
  assert.equal(new URL(p.url()).hash,'#dat-mua');
  assert.equal(await p.locator('.hero-actions .cta').last().textContent(),'Đọc thử');
  const heroBoxes=await p.locator('.hero-actions a').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));
  assert.equal(heroBoxes[0].height,heroBoxes[1].height);
  assert.equal(heroBoxes[0].top,heroBoxes[1].top);
  assert.ok(heroBoxes[1].left-heroBoxes[0].right>=10);
  await p.locator('.hero-actions .cta').last().click();
  assert.equal(await p.locator('#reader-select').inputValue(),'1');
  await p.locator('#reader-image').evaluate(e=>e.decode());
  assert.equal(await p.locator('[data-reader-prev]').isDisabled(),true);
  await p.locator('[data-reader-next]').click();
  assert.equal(await p.locator('#reader-select').inputValue(),'2');
  await p.locator('#reader-select').selectOption('10');
  assert.equal(await p.locator('[data-reader-next]').isDisabled(),true);
  assert.equal(await p.locator('.row .entry-preview').count(),4);
  const entry = p.locator('#thuy-trieu-xuan');
  assert.equal(await entry.locator('.entry-title').textContent(),'Thủy triều xuân');
  assert.equal(await entry.locator('.entry-preview').textContent(),'Đọc thử');
  assert.equal(await entry.locator('.entry-title a').count(),0);
  assert.ok(await entry.locator('.entry-preview').evaluate(e=>getComputedStyle(e).textDecorationLine==='none'));
  const titleBox=await entry.locator('.entry-title').boundingBox(),previewBox=await entry.locator('.entry-preview').boundingBox();
  assert.ok(previewBox.y>=titleBox.y+titleBox.height);
  await entry.screenshot({path:'evidence/entry-preview-'+width+'.png'});
  await entry.locator('.entry-preview').click();
  assert.equal(await p.locator('#reader-select').inputValue(),'5');
  await p.locator('#reader-image').evaluate(e=>e.decode());
  await p.locator('[data-reader-zoom]').click();
  assert.equal(await p.locator('[data-reader-zoom]').getAttribute('aria-pressed'),'true');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.locator('[data-reader-zoom]').click();
  assert.equal(await p.locator('[data-reader-zoom]').getAttribute('aria-pressed'),'false');
  for (let i=1;i<=10;i++){const response=await p.request.get(new URL('/samples/reader/page-'+i+'.webp',p.url()).href); assert.equal(response.status(),200);}
  await p.locator('#reader-select').selectOption('1');
  await p.locator('#reader-image').evaluate(img=>img.decode());
  await p.locator('.reader').screenshot({path:'evidence/reader-'+width+'.png'});
  await p.locator('.hero-actions').screenshot({path:'evidence/hero-actions-'+width+'.png'});
  for(const [id,pdfPage,printPage] of [['loi-ngo',1,4],['mot-ba-hai-ong',3,8],['thuy-trieu-xuan',5,172],['mot-ngay-o-cam-pha',7,297]]){
    assert.equal(await p.locator('#'+id+' a').getAttribute('href'),'/samples/sach-choi-xuan-2027-doc-thu.pdf#page='+pdfPage);
    assert.equal(await p.locator('#'+id+'>span').textContent(),String(printPage));
  }
  assert.equal(await p.locator('#tren-canh-dong-vang>span').textContent(),'319');
  assert.equal(await p.locator('#mua-xuan-dep-nhat>span').textContent(),'378');
  const sampleResponse=await p.request.get(new URL('/samples/sach-choi-xuan-2027-doc-thu.pdf',p.url()).href);
  assert.equal(sampleResponse.status(),200);
  assert.equal((await sampleResponse.body()).length,1056592);
  assert.match(await p.locator('#an-ban').innerText(),/365 bản đánh số từ 1 đến 365/);
  assert.match(await p.locator('#an-ban').innerText(),/Bìa cứng carton nhập ngoại/);
  assert.match(await p.locator('#an-ban').innerText(),/Giấy mỹ thuật 100 g\/m²/);
  assert.match(await p.locator('#an-ban').innerText(),/Bụng sách mạ nhũ vàng/);
  assert.match(await p.locator('#an-ban').innerText(),/Đóng triện Nhã Nam/);
  assert.match(await p.locator('.edition--ban-dac-biet').innerText(),/Dành cho người sưu tầm và bạn thích sách đẹp/);
  for(const mode of ['ready','missing']){
   await p.route('**/fixture-'+mode,r=>r.fulfill({path:path.join(tmp,mode,'index.html'),contentType:'text/html'}));
   await p.goto('http://127.0.0.1:4173/fixture-'+mode);
   if(mode==='ready'){
    assert.equal(await p.locator('#loi-ngo a').getAttribute('href'),'/samples/test.pdf#page=1');
    assert.equal(await p.locator('#loi-ngo>span').textContent(),'4');
    assert.equal(await p.locator('#doc-thu a').getAttribute('target'),'_blank');
    assert.deepEqual(await p.locator('#an-ban a').allTextContents(),['Mua bản thường','Đặt trước bản đặc biệt']);
    assert.match(await p.locator('#an-ban').innerText(),/123.000 ₫/);
   }else{
    assert.match(await p.locator('#doc-thu').innerText(),/Tạm thời chưa mở/);
    assert.match(await p.locator('#an-ban').innerText(),/Đã hết lượt đặt/);
    assert.equal(await p.locator('#an-ban a,#doc-thu a').count(),0);
   }
  }
  assert.deepEqual(errors,[]);
  await ctx.close();console.log(width+' PASS');
 }
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
