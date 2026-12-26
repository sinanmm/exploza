import gsap from 'gsap';
import { E_RING, LETTER_PATHS, PLANE } from '../art/logo';
import { lite, ready, show, still, world } from '../world/host';

const $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E>(s)!;
/** Where the pinned opening ends and the page proper begins, in pixels of scroll. */
export const landing = () => (still ? 0 : $('#top').getBoundingClientRect().top + scrollY);

/** On an upright screen the aircraft would fly behind the search card, so the skyline is raised until it sits between the text and the card. On a phone held sideways it is lowered, clear of the header. */
let lift = 0;
function clear() { const v = $('.hero .view'), b = v.getBoundingClientRect(); lift = b.width / b.height < 0.8 ? Math.min(0.18, Math.max(0, 0.506 - ($('.hero-text').getBoundingClientRect().bottom + $('.finder').getBoundingClientRect().top - 2 * b.top) / 2 / b.height)) : b.height < 480 ? -0.06 : 0; v.style.setProperty('--lift', lift.toFixed(4)); if (world) world.hero.lift = lift; }

/**
 * The opening. A cabin window with its shade down; the shade lifts by itself. Then scrolling draws the logo on the glass,
 * carries the eye out through the window, down through cloud and on to the skyline, while the emblem flies to the header.
 */
export function arrive() {
  if (still) { clear(); ready.then(() => { clear(); world?.render(0); }); return; }
  const glass = $('.pane'), shell = $('.shell'), shade = $('.shade'), shut = $('.shut'), cabin = $('.cabin'), cue = $('.cue'), view = $('.hero .view'), mark = $('.brand [data-art=mark]');
  glass.innerHTML = `<i class="veil"></i><svg viewBox="0 0 886 836"><defs><mask id="wipe" maskUnits="userSpaceOnUse" x="0" y="-100" width="886" height="836"><path class="w" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" fill="none" stroke="#fff" stroke-width="190" d="M668 410A248 256 0 1 1 676 218"/></mask></defs>
    <g class="em"><g mask="url(#wipe)"><path fill="#bbf725" d="${E_RING}"/></g><path class="p" fill="#f9f9f9" d="${PLANE}"/></g><g class="ls" fill="#f9f9f9">${LETTER_PATHS.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`;
  const q = gsap.utils.selector(glass), hero = gsap.utils.toArray<HTMLElement>('.hero-text h1 .ln, .lede, .finder'), svg = glass.querySelector('svg')!, blur = lite ? {} : { filter: 'blur(16px)' }, sharp = lite ? {} : { filter: 'blur(0px)' }, nav = $('.nav'), far = $('.far'), haze = $('.mist'), s = { mist: 0, push: 0, open: 0, turn: 0 };
  const SWAP = 8.3; let tl: gsap.core.Timeline, run = 1, size = '', rise: gsap.core.Timeline | null = null;

  const measure = () => `${cabin.offsetWidth} ${shell.offsetHeight} ${shell.offsetTop} ${view.offsetHeight} ${landing()}`;
  /** Tell the 3D view where the window is, so that it draws only what shows through it. */
  const aim = () => {
    show(view, tl.time() < SWAP ? 'seat' : 'hero');
    // Without the live 3D, a film or picture is moved and misted here instead.
    if (!world) { haze.style.opacity = s.mist.toFixed(3); far.style.transform = s.open < 1 ? `scale(${(1.14 - 0.14 * s.open).toFixed(4)})` : ''; return; } if (haze.style.opacity) haze.style.opacity = far.style.transform = ''; world.hero.lift = lift; world.mist = s.mist; world.seat.push = s.push; world.seat.turn = s.turn; world.hero.open = s.open;
    const W = view.offsetWidth, H = view.offsetHeight, k = (+gsap.getProperty(shell, 'scaleX') || 1) * shell.offsetHeight * 1.04, w = (0.3178 * k) / W, h = (0.4378 * k) / H, y = 1 - shell.offsetTop / H, x0 = Math.max(0, 0.5 - w / 2), x1 = Math.min(1, 0.5 + w / 2), y0 = Math.max(0, y - h / 2), y1 = Math.min(1, y + h / 2);
    world.seat.lift = y - 0.5; world.gap = x1 - x0 < 1 || y1 - y0 < 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  };
  const build = () => {
    const at = tl?.progress() ?? 0; tl?.kill(); size = measure(); gsap.set([shell, glass, svg, ...hero, nav, mark, cabin, cue], { clearProps: 'transform,opacity,visibility,filter' }); run = Math.max(1, landing()); clear();
    // The frame must grow until its curved opening clears the corners of the screen and the raised shade clears the top.
    const o = shell.offsetHeight / 2.6, W = cabin.offsetWidth, H = cabin.offsetHeight, n = 2.75, big = Math.max(1.05 * ((W / (0.7 * o)) ** n + ((2 * Math.max(shell.offsetTop, H - shell.offsetTop)) / o) ** n) ** (1 / n), (2.2 * shell.offsetTop) / (0.67 * o));
    const c = svg.getBoundingClientRect(), box = cabin.getBoundingClientRect(), m = mark.getBoundingClientRect(), to = m.width / 610, x = m.left - c.left - 118 * to, y = m.top - (c.top - box.top) + 4 * to;
    tl = gsap.timeline({ paused: true, onUpdate: aim });
    tl.fromTo(cue, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.5 }, 0.1)
      .fromTo(q('.veil'), { opacity: 0 }, { opacity: 1, duration: 1.4 }, 0.2)
      .fromTo(q('.w'), { attr: { 'stroke-dashoffset': 1 } }, { attr: { 'stroke-dashoffset': 0 }, duration: 2, ease: 'sine.inOut' }, 0.3)
      .fromTo(q('.p'), { x: -330, y: 92, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 1.3, ease: 'power3.out' }, 1.7)
      .fromTo(q('.ls path'), { y: 90, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.1, ease: 'power3.out' }, 2.5)
      .to(q('.ls path'), { y: 70, opacity: 0, duration: 0.5, stagger: 0.05, ease: 'power2.in' }, 4.7).to(q('.veil'), { opacity: 0, duration: 1.4 }, 4.9)
      .fromTo(s, { turn: 0 }, { turn: 1, duration: 2.2, ease: 'sine.inOut' }, 0.2).to(s, { turn: 0.1, duration: 3, ease: 'sine.inOut' }, 5)
      // Out through the window: the frame rushes past, the sky keeps its size.
      .fromTo(shell, { scale: 1 }, { scale: big, duration: 3, ease: 'power3.in' }, 4.8).to(s, { push: 1, duration: 3.4, ease: 'power2.in' }, 4.8)
      // The emblem waits on the glass until the frame has passed, then flies to the header.
      .fromTo(svg, { x: 0, y: 0, scale: 1, transformOrigin: '0 0' }, { x, y, scale: m.width / 610 / (c.width / 886), duration: 2.5, ease: 'power3.inOut' }, 6.5)
      .to(s, { mist: 1, duration: 1.3, ease: 'power1.in' }, SWAP - 1.35).to('.aloft', { opacity: 0, duration: 0.9 }, SWAP - 0.4).to(s, { mist: 0, duration: 1.4, ease: 'power1.out' }, SWAP + 0.05).to(s, { open: 1, duration: 1.7, ease: 'power2.out' }, SWAP)
      .fromTo('.skip-in', { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.5 }, SWAP - 0.6).fromTo('.scrim', { opacity: 0 }, { opacity: 1, duration: 1 }, SWAP + 0.2).fromTo('.wave', { yPercent: 100 }, { yPercent: 0, duration: 1.1, ease: 'power2.out' }, SWAP + 0.4)
      .fromTo(hero, { autoAlpha: 0, y: 28, ...blur }, { autoAlpha: 1, y: 0, ...sharp, duration: 0.8, stagger: 0.14, ease: 'power2.out' }, SWAP + 0.5)
      .fromTo(nav, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6 }, SWAP + 0.9).fromTo(mark, { opacity: 0 }, { opacity: 1, duration: 0.01 }, 9.98).set(cabin, { autoAlpha: 0 }, 9.99).set({}, {}, 10);
    tl.progress(at || 0.0001).progress(at); aim();
  };
  const follow = (now = false) => { const p = Math.min(1, Math.max(0, scrollY / run)); if (now) { gsap.killTweensOf(tl); tl.progress(p); } else if (Math.abs(p - tl.progress()) > 1e-4) gsap.to(tl, { progress: p, duration: 0.55, ease: 'power2.out', overwrite: true }); };
  const raise = () => { rise?.kill(); gsap.set(shade, { yPercent: 0 }); gsap.set(shut, { autoAlpha: 1 });
    rise = gsap.timeline().to(shade, { yPercent: -80, duration: 0.8, ease: 'power2.inOut' }, 0.55).to(shut, { autoAlpha: 0, duration: 1.1, ease: 'sine.inOut' }, 0.7); };

  build(); follow(true); addEventListener('scroll', () => follow(), { passive: true });
  // A phone changes the window's height each time its address bar slides away. Nothing in the opening depends on that, so it is ignored.
  let r = 0; addEventListener('resize', () => { clearTimeout(r); r = window.setTimeout(() => { if (measure() !== size) { build(); follow(true); } }, 160); });
  // Lift the shade as soon as there is something to see: the 3D sky, or after a moment the still picture, or at the first scroll.
  let up = false; const go = () => { if (up) return; up = true; removeEventListener('scroll', early); aim(); raise(); }, early = () => { if (scrollY > 12) go(); }, pic = ($('.shut') as HTMLImageElement).decode().catch(() => {});
  addEventListener('scroll', early, { passive: true }); Promise.all([ready, pic]).then(() => setTimeout(go, 120)); pic.then(() => setTimeout(go, 2600)); setTimeout(go, 5000);
  $('.skip-in').onclick = () => scrollTo({ top: landing(), behavior: 'smooth' });
  $('.replay').onclick = () => { scrollTo({ top: 0, behavior: 'instant' }); follow(true); raise(); };
  addEventListener('pointermove', (e) => { if (world && e.pointerType === 'mouse' && tl.time() < SWAP) gsap.to(world.seat, { px: (e.clientX / innerWidth) * 2 - 1, py: (e.clientY / innerHeight) * 2 - 1, duration: 1.6, ease: 'power2.out', overwrite: 'auto' }); }, { passive: true });
  if (import.meta.env.DEV) Object.assign(window, { arriveAt: (t: number) => { gsap.killTweensOf(tl); tl.time(t); rise?.progress(1); } });
}
