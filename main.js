const dialog = document.querySelector('dialog');
const profile = dialog.querySelector('.profile');
const cards = [...document.querySelectorAll('.person')];
const fold = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('đ','d').trim();
document.addEventListener('error', event => {
  if (event.target.matches?.('.avatar img')) event.target.hidden = true;
}, true);

document.addEventListener('click', event => {
  const opener = event.target.closest('[data-person]');
  if (opener) {
    profile.replaceChildren(document.querySelector('#p-' + opener.dataset.person).content.cloneNode(true));
    dialog.showModal();
    dialog.scrollTop = 0;
    document.body.classList.add('locked');
  }
  if (event.target.closest('.close')) dialog.close();
  const work = event.target.closest('.work a');
  if (work) {
    dialog.close();
    document.querySelector(work.hash).focus();
  }
});
dialog.addEventListener('close', () => document.body.classList.remove('locked'));
dialog.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const controls = [...dialog.querySelectorAll('button,a')];
  const end = event.shiftKey ? controls[0] : controls.at(-1);
  if (document.activeElement === end) {
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0]).focus();
  }
});
const nameSearch = document.querySelector('input');
const roleFilter = document.querySelector('.directory-fields select');
function filterDirectory() {
  const query = fold(nameSearch.value);
  let count = 0;
  for (const card of cards) {
    const matchesName = fold(card.lastElementChild.textContent + ' ' + card.dataset.alias).includes(query);
    const matchesRole = !roleFilter.value || card.dataset.roles.split(' ').includes(roleFilter.value);
    card.hidden = !(matchesName && matchesRole);
    if (!card.hidden) count++;
  }
  document.querySelector('[role=status]').textContent = count ? count + ' người góp mặt' : 'Chưa tìm thấy tên này. Thử một cách viết khác.';
}
nameSearch.addEventListener('input', filterDirectory);
roleFilter.addEventListener('change', filterDirectory);

// Let the first page load finish before preparing the editorial transitions.
const motionAllowed = matchMedia('(prefers-reduced-motion: no-preference)');
let motionRequested = false;
function prepareMotion() {
  if (motionRequested || !motionAllowed.matches || navigator.connection?.saveData) return;
  motionRequested = true;
  import('./motion.js').catch(() => { /* The static page remains fully readable. */ });
}
function watchOpening() {
  if (!motionAllowed.matches || navigator.connection?.saveData || motionRequested) return;
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      prepareMotion();
    }
  });
  observer.observe(document.querySelector('#mo-sach'));
}
if (document.readyState === 'complete') watchOpening();
else window.addEventListener('load', watchOpening, {once:true});
motionAllowed.addEventListener('change', watchOpening);

// Native modal dismissal also restores focus to the opening credit.
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

const contentsNav = document.querySelector('.contents nav');
contentsNav.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const section = document.querySelector(link.hash);
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  section.focus({preventScroll:true});
  section.scrollIntoView({behavior:motionAllowed.matches ? 'smooth' : 'instant', block:'start'});
});

// Mark the current chapter as the reader moves through the printed contents.
const chapterLinks = new Map([...contentsNav.querySelectorAll('a')].map(link => [link.hash.slice(1), link]));
const visibleChapters = new Set();
const chapterObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) visibleChapters.add(entry.target.id);
    else visibleChapters.delete(entry.target.id);
  }
  const current = [...chapterLinks.keys()].find(id => visibleChapters.has(id));
  for (const [id, link] of chapterLinks) {
    if (id === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}, {rootMargin:'0px 0px -65% 0px'});
for (const id of chapterLinks.keys()) chapterObserver.observe(document.getElementById(id));


// Inline page-by-page reading sample; PDF links remain working without JavaScript.
const reader = document.querySelector('.reader');
if (reader) {
  const select = reader.querySelector('#reader-select');
  const prev = reader.querySelector('[data-reader-prev]');
  const next = reader.querySelector('[data-reader-next]');
  const zoom = reader.querySelector('[data-reader-zoom]');
  const img = reader.querySelector('#reader-image');
  const stage = reader.querySelector('.reader-stage');
  const status = reader.querySelector('#reader-status');
  const announcement = reader.querySelector('#reader-announcement');
  const chapters = [...document.querySelectorAll('.reader-chapters [data-reader-page]')];
  const total = select.options.length;
  let current = 1;
  function showPage(page) {
    page = Math.max(1,Math.min(total,Number(page)||1));
    current = page;
    select.value = String(page);
    const option = select.selectedOptions[0];
    img.src = option.dataset.src;
    img.alt = 'Trang '+page+' của bản đọc thử: '+option.dataset.label;
    status.textContent = option.dataset.label;
    announcement.textContent = 'Trang '+page+' / '+total+' · '+option.dataset.label;
    prev.disabled = page === 1;
    next.disabled = page === total;
    stage.scrollLeft = 0;
    const chapter = [...chapters].reverse().find(a => Number(a.dataset.readerPage) <= page);
    chapters.forEach(a=>a===chapter?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  }
  function movePage(page) {
    showPage(page);
    if (reader.getBoundingClientRect().top < 0) reader.scrollIntoView({block:'start',behavior:'instant'});
  }
  prev.addEventListener('click',()=>movePage(current-1));
  next.addEventListener('click',()=>movePage(current+1));
  select.addEventListener('change',()=>movePage(select.value));
  zoom.addEventListener('click',()=>{
    const active=stage.classList.toggle('is-zoomed');
    zoom.setAttribute('aria-pressed',String(active));
    zoom.textContent=active?'Thu nhỏ':'Phóng to';
    stage.scrollLeft=0;
  });
  document.addEventListener('click',event=>{
    const anchor=event.target.closest('a[data-reader-page]');
    if(!anchor||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    showPage(anchor.dataset.readerPage);
    if(location.hash!=='#doc-thu')history.pushState(null,'','#doc-thu');
    reader.focus({preventScroll:true});
    reader.scrollIntoView({behavior:motionAllowed.matches?'smooth':'instant',block:'start'});
  });
  reader.addEventListener('keydown',event=>{
    if(event.target.closest('select,button,a'))return;
    if(event.key==='ArrowLeft'){event.preventDefault();movePage(current-1)}
    if(event.key==='ArrowRight'){event.preventDefault();movePage(current+1)}
  });
  showPage(1);
}
