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
document.querySelector('input').addEventListener('input', event => {
  const query = fold(event.target.value);
  let count = 0;
  for (const card of cards) {
    card.hidden = !fold(card.lastElementChild.textContent + ' ' + card.dataset.alias).includes(query);
    if (!card.hidden) count++;
  }
  document.querySelector('[role=status]').textContent = count ? count + ' người góp mặt' : 'Chưa tìm thấy tên này. Thử một cách viết khác.';
});

// Let the first page load finish before preparing the editorial transitions.
const motionAllowed = matchMedia('(prefers-reduced-motion: no-preference)');
let motionRequested = false;
function prepareMotion() {
  if (motionRequested || !motionAllowed.matches || navigator.connection?.saveData) return;
  motionRequested = true;
  import('./motion.js').catch(() => { /* The static page remains fully readable. */ });
}
if (document.readyState === 'complete') prepareMotion();
else window.addEventListener('load', prepareMotion, {once:true});
motionAllowed.addEventListener('change', prepareMotion);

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
