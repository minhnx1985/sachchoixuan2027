function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(src, import.meta.url);
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

await loadScript('./vendor/gsap.min.js');
await loadScript('./vendor/ScrollTrigger.min.js');

const {gsap, ScrollTrigger} = window;
gsap.registerPlugin(ScrollTrigger);
const media = gsap.matchMedia();
media.add({
  allowed: '(prefers-reduced-motion: no-preference)',
  desktop: '(min-width: 781px)'
}, ({conditions}) => {
  if (!conditions.allowed) return;
  const distance = conditions.desktop ? 12 : 5;
  const opening = document.querySelector('#mo-sach');
  const timeline = gsap.timeline({
    defaults: {ease: 'none'},
    scrollTrigger: {trigger: opening, start: 'top bottom', end: 'center 50%', scrub: true}
  });
  timeline.from(opening.querySelector('.sprig'), {y: distance, rotation: -2, duration: 1})
    .from(opening.querySelector('h2'), {y: distance / 3, duration: .7}, .15);
});
