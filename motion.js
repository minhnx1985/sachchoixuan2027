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
gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
  // Only the three editorial passages move. Each tween follows native scrolling.
  for (const section of document.querySelectorAll('#mo-sach, .features, #an-ban')) {
    const heading = section.matches('.features')
      ? section.previousElementSibling : section.querySelector('h2');
    const details = section.matches('.features')
      ? section.querySelector('article:nth-child(2) h3') : section.querySelector('p');
    const travel = matchMedia('(max-width:640px)').matches ? 5 : 10;
    gsap.timeline({
      defaults: {ease:'power1.out'},
      scrollTrigger: {trigger:section, start:'top 95%', end:'top 62%', scrub:true}
    }).from(heading, {y:travel, duration:1})
      .from(details, {y:travel / 2, duration:0.8}, 0.2);
  }
  // A name search changes the vertical position of the editions section.
  const observer = new ResizeObserver(() => ScrollTrigger.refresh());
  observer.observe(document.querySelector('#nguoi'));
  return () => observer.disconnect();
});
