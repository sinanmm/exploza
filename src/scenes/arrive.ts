import gsap from 'gsap';
import { E_RING, LETTER_PATHS, PLANE } from '../art/logo';
import { ready, show, still, world } from '../world/host';

const $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E>(s)!;
/** Where the pinned opening ends and the page proper begins, in pixels of scroll. */
export const landing = () => (still ? 0 : $('#top').getBoundingClientRect().top + scrollY);

/**
 * The opening. A cabin window with its shade down; the shade lifts by itself. Then scrolling draws the logo on the glass,
 * carries the eye out through the window, down through cloud and on to the skyline, while the emblem flies to the header.
 */
export function arrive() {
  if (still) return;
  const glass = $('.pane'), shell = $('.shell'), shade = $('.shade'), shut = $('.shut'), cabin = $('.cabin'), cue = $('.cue'), view = $('.hero .view'), mark = $('.brand [data-art=mark]');
  glass.innerHTML = `<svg viewBox="0 0 886 836"><defs><mask id="wipe" maskUnits="userSpaceOnUse" x="0" y="-100" width="886" height="836"><path class="w" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" fill="none" stroke="#fff" stroke-width="190" d="M668 410A248 256 0 1 1 676 218"/></mask></defs>
    <g class="em"><g mask="url(#wipe)"><path fill="#bbf725" d="${E_RING}"/></g><path class="p" fill="#f9f9f9" d="${PLANE}"/></g><g class="ls" fill="#f9f9f9">${LETTER_PATHS.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`;
  const q = gsap.utils.selector(glass), hero = gsap.utils.toArray<HTMLElement>('.hero-text h1 .ln, .lede, .finder'), nav = $('.nav'), s = { mist: 0, push: 0, open: 0, turn: 0 };
  const SWAP = 8.3; let tl: gsap.core.Timeline, run = 1, lift: gsap.core.Timeline | null = null;

  const build = () => {
    const at = tl?.progress() ?? 0; tl?.kill(); gsap.set([shell, glass, ...q('.em'), ...hero, nav, mark, cabin, cue], { clearProps: 'transform,opacity,visibility,filter' }); run = Math.max(1, landing());
    // The frame must grow until its curved opening clears the corners of the screen and the raised shade clears the top.
    const o = shell.offsetHeight / 2.6, W = cabin.offsetWidth, H = cabin.offsetHeight, n = 2.75, big = Math.max(1.05 * ((W / (0.7 * o)) ** n + (H / o) ** n) ** (1 / n), (1.1 * H) / (0.67 * o));
    const svg = q('svg')[0].getBoundingClientRect(), box = cabin.getBoundingClientRect(), k = svg.width / 886, m = mark.getBoundingClientRect(), to = m.width / 610, x = (m.left - svg.left) / k - (118 * to) / k, y = (m.top - (svg.top - box.top)) / k + (4 * to) / k;
    tl = gsap.timeline({ paused: true, onUpdate: () => { show(view, tl.time() < SWAP ? 'seat' : 'hero'); if (world) { world.mist = s.mist; world.seat.push = s.push; world.seat.turn = s.turn; world.hero.open = s.open; } } });
    tl.fromTo(cue, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.5 }, 0.1)
      .fromTo(glass, { '--veil': 0 }, { '--veil': 1, duration: 1.4 }, 0.2)
      .fromTo(q('.w'), { attr: { 'stroke-dashoffset': 1 } }, { attr: { 'stroke-dashoffset': 0 }, duration: 2, ease: 'sine.inOut' }, 0.3)
      .fromTo(q('.p'), { x: -330, y: 92, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 1.3, ease: 'power3.out' }, 1.7)
      .fromTo(q('.ls path'), { y: 90, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.1, ease: 'power3.out' }, 2.5)
      .to(q('.ls path'), { y: 70, opacity: 0, duration: 0.5, stagger: 0.05, ease: 'power2.in' }, 4.7).to(glass, { '--veil': 0, duration: 1.4 }, 4.9)
      .fromTo(s, { turn: 0 }, { turn: 1, duration: 2.2, ease: 'sine.inOut' }, 0.2).to(s, { turn: 0.1, duration: 3, ease: 'sine.inOut' }, 5)
      // Out through the window: the frame rushes past, the sky keeps its size.
      .fromTo(shell, { scale: 1 }, { scale: big, duration: 3, ease: 'power3.in' }, 4.8).to(s, { push: 1, duration: 3.4, ease: 'power2.in' }, 4.8)
      // The emblem waits on the glass until the frame has passed, then flies to the header.
      .fromTo(q('.em'), { x: 0, y: 0, scale: 1, svgOrigin: '0 0' }, { x, y, scale: to / k, duration: 2.5, ease: 'power3.inOut' }, 6.5)
      .to(s, { mist: 1, duration: 1.3, ease: 'power1.in' }, SWAP - 1.35).to('.aloft', { opacity: 0, duration: 0.9 }, SWAP - 0.4).to(s, { mist: 0, duration: 1.4, ease: 'power1.out' }, SWAP + 0.05).to(s, { open: 1, duration: 1.7, ease: 'power2.out' }, SWAP)
      .fromTo('.skip-in', { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.5 }, SWAP - 0.6).fromTo('.scrim', { opacity: 0 }, { opacity: 1, duration: 1 }, SWAP + 0.2).fromTo('.wave', { yPercent: 100 }, { yPercent: 0, duration: 1.1, ease: 'power2.out' }, SWAP + 0.4)
      .fromTo(hero, { autoAlpha: 0, filter: 'blur(16px)', y: 28 }, { autoAlpha: 1, filter: 'blur(0px)', y: 0, duration: 0.8, stagger: 0.14, ease: 'power2.out' }, SWAP + 0.5)
      .fromTo(nav, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6 }, SWAP + 0.9).fromTo(mark, { opacity: 0 }, { opacity: 1, duration: 0.01 }, 9.98).set(cabin, { autoAlpha: 0 }, 9.99).set({}, {}, 10);
    tl.progress(at || 0.0001).progress(at);
  };
  const follow = (now = false) => { const p = Math.min(1, Math.max(0, scrollY / run)); if (now) { gsap.killTweensOf(tl); tl.progress(p); } else if (Math.abs(p - tl.progress()) > 1e-4) gsap.to(tl, { progress: p, duration: 0.55, ease: 'power2.out', overwrite: true }); };
  const raise = () => { lift?.kill(); gsap.set(shade, { yPercent: 0 }); gsap.set(shut, { opacity: 1 });
    lift = gsap.timeline().to(shade, { yPercent: -80, duration: 0.8, ease: 'power2.inOut' }, 0.55).to(shut, { opacity: 0, duration: 1.1, ease: 'sine.inOut' }, 0.7); };

  build(); follow(true); addEventListener('scroll', () => follow(), { passive: true });
  let r = 0; addEventListener('resize', () => { clearTimeout(r); r = window.setTimeout(() => { build(); follow(true); }, 160); });
  // Lift the shade once there is something to see, or after a few seconds with the still picture.
  let up = false; const go = () => { if (!up) { up = true; follow(true); raise(); } }; Promise.all([ready, ($('.shut') as HTMLImageElement).decode().catch(() => {})]).then(() => setTimeout(go, 120)); setTimeout(go, 5000);
  $('.skip-in').onclick = () => scrollTo({ top: landing(), behavior: 'smooth' });
  $('.replay').onclick = () => { scrollTo({ top: 0, behavior: 'instant' }); follow(true); raise(); };
  addEventListener('pointermove', (e) => { if (world && e.pointerType === 'mouse' && tl.time() < SWAP) gsap.to(world.seat, { px: (e.clientX / innerWidth) * 2 - 1, py: (e.clientY / innerHeight) * 2 - 1, duration: 1.6, ease: 'power2.out', overwrite: 'auto' }); }, { passive: true });
  if (import.meta.env.DEV) Object.assign(window, { arriveAt: (t: number) => { gsap.killTweensOf(tl); tl.time(t); lift?.progress(1); } });
}
