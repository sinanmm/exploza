import gsap from 'gsap';
import { E_RING, LETTER_PATHS, PLANE } from '../art/logo';
import { ready, world } from '../world/host';

const root = document.documentElement, X = 428, Y = 308;
/** The opening: the logo's "e" is a window. Its shade lifts, the plane leaves, and the eye follows it through. */
export function intro() {
  const box = document.querySelector<HTMLElement>('.intro-art')!, skip = document.querySelector<HTMLElement>('.intro-skip')!, hero = gsap.utils.toArray<HTMLElement>('.hero-text h1 .ln, .lede, .finder'), nav = document.querySelector('.nav')!;
  box.innerHTML = `<svg viewBox="0 0 886 836"><defs><clipPath id="hole"><ellipse cx="${X}" cy="${Y}" rx="262" ry="268"/></clipPath><mask id="wipe" maskUnits="userSpaceOnUse" x="0" y="-100" width="886" height="836"><path class="w" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" fill="none" stroke="#fff" stroke-width="190" d="M668 410A248 256 0 1 1 676 218"/></mask></defs>
    <g class="far"><path fill="#012f2c" fill-rule="evenodd" d="M-9000-9000H9900V9900H-9000ZM${X - 262} ${Y}a262 268 0 1 0 524 0a262 268 0 1 0-524 0Z"/><g clip-path="url(#hole)"><g class="shade"><rect x="140" y="-10" width="580" height="630" fill="#063d38"/><path d="M140 80H720M140 160H720M140 240H720M140 320H720M140 400H720M140 480H720" stroke="#04332f" stroke-width="3"/><rect x="368" y="540" width="120" height="16" rx="8" fill="#0d5b53"/></g></g><g mask="url(#wipe)"><path fill="#bbf725" d="${E_RING}"/></g></g>
    <path class="p" fill="#f9f9f9" d="${PLANE}"/><g class="ls" fill="#f9f9f9">${LETTER_PATHS.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`;
  const q = gsap.utils.selector(box), end = () => { root.classList.remove('opening'); try { localStorage.setItem('exploza-intro', '1'); } catch { /* private window */ } gsap.set([...hero, nav], { clearProps: 'all' }); if (world) world.hero.open = 1; box.innerHTML = ''; };
  gsap.set(hero, { opacity: 0, filter: 'blur(16px)', y: 24 }); gsap.set(nav, { opacity: 0 });
  const tl = gsap.timeline({ onComplete: end }); if (import.meta.env.DEV) Object.assign(window, { tlIntro: tl });
  tl.to(q('.w'), { attr: { 'stroke-dashoffset': 0 }, duration: 1.1, ease: 'power2.inOut' }, 0.15)
    .fromTo(q('.p'), { x: -330, y: 92, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 0.9, ease: 'power3.out' }, 0.75)
    .fromTo(q('.ls path'), { y: 90, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, stagger: 0.05, ease: 'power3.out' }, 0.95).addLabel('wait', 1.7).addPause('wait', () => { let open = false; const go = () => { if (!open) { open = true; if (world) world.hero.open = 0; tl.play(); } }; ready.then(() => setTimeout(go, 60)); setTimeout(go, 5000); })
    .to(q('.shade'), { y: -600, duration: 0.8, ease: 'power2.inOut' }, 1.75)
    .to(q('.p'), { x: 3400, y: -930, duration: 1.35, ease: 'power2.in' }, 2.75)
    .to(q('.ls path'), { y: 60, opacity: 0, duration: 0.35, stagger: 0.03, ease: 'power2.in' }, 2.7)
    .to(q('.far'), { scale: 9, svgOrigin: `${X} ${Y}`, duration: 1.15, ease: 'power3.in' }, 2.8)
    .to({ v: 0 }, { v: 1, duration: 2.3, ease: 'power2.out', onUpdate() { if (world) world.hero.open = this.targets()[0].v; } }, 2.9)
    .to(hero, { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.85, stagger: 0.13, ease: 'power2.out' }, 3.75).to(nav, { opacity: 1, duration: 0.6 }, 3.95);
  const stop = () => { tl.kill(); end(); }; skip.onclick = stop; addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('opening')) stop(); });
}
export function replay() { scrollTo({ top: 0, behavior: 'instant' }); root.classList.add('opening'); intro(); }
