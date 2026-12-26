import gsap from 'gsap';
import type { View, World } from './engine';

/** Moves the single 3D canvas to whichever section is on screen, and draws only while it is seen. Phones that cannot draw it smoothly play short films of the same views instead. */
const root = document.documentElement.classList, q = new URLSearchParams(location.search), force = q.has('3d');
export const still = root.contains('still');
/** Phones and tablets: lighter pictures, and no effects that are slow to paint. The class is set in the page head. */
export const lite = root.contains('lite');
/** The phone asks for less data, and the visitor has not asked for the animations all the same. */
export const saving = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData && !root.contains('play');
export let world: World | null = null;
let at: HTMLElement | null = null, top: HTMLElement | null = null, seen = 0, why = '', ms = 0;
const views = [...document.querySelectorAll<HTMLElement>('.view')], share = new Map<HTMLElement, number>();

/** Why the 3D should not even be tried here, or nothing. Drawing this scene on the processor alone would freeze the page. */
function refuse() {
  if (q.has('flat')) return 'pictures were asked for'; if (q.has('film')) return 'films were asked for'; if (force) return '';
  if (saving) return 'data saver is on'; if (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 2) return 'little memory'; if (!('DecompressionStream' in window)) return 'older browser';
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'no WebGL 2';
  const x = g.getExtension('WEBGL_debug_renderer_info'), name = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; g.getExtension('WEBGL_lose_context')?.loseContext();
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'no graphics chip';
  // Chips known to be too small for this scene get the films at once, without waiting for a trial that would fail.
  return /Adreno \(TM\) (?:[2-5]\d\d|6[01]\d)\b|Mali-(?:[4T]\d|G(?:3\d|5[1-7])\b)|PowerVR.*(?:GE8|G6|SGX)|Vivante|VideoCore/i.test(name) ? 'small graphics chip' : '';
}

/* Films. They are upright, so a phone on its side and a wide screen keep the still pictures. */
const films = new Map([...document.querySelectorAll<HTMLVideoElement>('video[data-film]')].map((v) => [v.dataset.film!, v])), upright = matchMedia('(max-aspect-ratio: 4/5)'); let rolling = false;
const load = (v?: HTMLVideoElement) => { if (v && !v.src) { v.preload = 'auto'; v.src = v.dataset.src!; } };
/** The film of a view, if films are what this device shows. */
export const filmOf = (v: View) => { const f = rolling && upright.matches ? films.get(v) : undefined; load(f); return f; };
/** Run the film of the view on screen and rest the others. The flight's film is run by its own section, in step with the words. */
function reel() {
  const on = top && seen > 0 && !document.hidden ? top.dataset.view : '';
  for (const [n, v] of films) { if (n === 'flight') continue; if (n !== on || !rolling || !upright.matches) { if (!v.paused) v.pause(); } else if (v.paused) { load(v); v.play().catch(() => {}); } }
}
function roll() {
  if (rolling || !lite || still || saving || q.has('flat')) return; rolling = true; root.add('films'); const order = ['seat', 'hero', 'flight'].map((n) => films.get(n)!);
  order.forEach((v, i) => v.addEventListener('playing', () => { v.classList.add('on'); load(order[i + 1]); }));
  // A phone in low power mode only starts a film after a touch.
  addEventListener('touchend', reel, { passive: true }); addEventListener('click', reel); document.addEventListener('visibilitychange', reel); upright.addEventListener('change', reel); reel();
}

/** Give up the 3D: films on a phone, still pictures elsewhere. */
function drop(reason: string) { why = reason; root.remove('three'); at?.classList.remove('live'); at = null; const w = world; world = null; if (w) setTimeout(() => w.end(), 800); roll(); } // The canvas is let go once it has faded out.
/** Changing the size empties the canvas, so it is drawn again at once. */
function fit() { if (!world || !at) return; world.size(at.clientWidth, at.clientHeight); if (world.open.has(world.view)) world.render(0); }
function mount(el: HTMLElement) { if (!world || at === el) return; at?.classList.remove('live'); at = el; el.append(world.canvas); world.view = el.dataset.view as View; world.calm(); fit(); }
function choose() { top = views.reduce((a, b) => ((share.get(b) ?? 0) > (share.get(a) ?? 0) ? b : a)); seen = share.get(top) ?? 0; if (seen > 0) mount(top); reel(); }
/** Choose what one section's view shows, whether or not it is on screen. */
export const show = (el: HTMLElement, v: View) => { if (el.dataset.view === v) return; el.dataset.view = v; if (world && at === el) { world.view = v; world.calm(); } reel(); };

export const ready: Promise<World | null> = (async () => {
  const io = new IntersectionObserver((l) => { for (const e of l) share.set(e.target as HTMLElement, e.isIntersecting ? e.intersectionRect.height : 0); choose(); }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] }); for (const v of views) io.observe(v);
  if (q.has('check')) import('./check').then((m) => m.check(() => ({ showing: world ? 'live 3D' : rolling ? 'films' : 'pictures', because: why || 'the 3D runs well', 'time per picture': ms ? ms.toFixed(1) + ' ms' : 'not measured', sharpness: world ? world.scale.toFixed(2) : '-', ready: world ? [...world.open].join(' ') : [...films].map(([n, v]) => `${n} ${v.error ? 'error ' + v.error.code : v.paused ? 'resting' : 'playing'}`).join(', ') })));
  why = refuse(); if (why) { roll(); return null; }
  try {
    const { World } = await import('./engine'), w = await World.create(import.meta.env.BASE_URL, lite, innerWidth, innerHeight); ms = w.ms; if (!w.scale) { if (!force) { w.end(); why = w.fault || 'the 3D is too slow here'; roll(); return null; } w.scale = 0.5; } world = w;
    w.canvas.addEventListener('webglcontextlost', () => { if (world) drop('the graphics chip was taken away'); });
    let ro = 0; addEventListener('resize', () => { clearTimeout(ro); ro = window.setTimeout(fit, 120); }); document.addEventListener('visibilitychange', () => w.calm()); if (top && seen > 0) mount(top);
    let last = performance.now(), drawn = '';
    gsap.ticker.add(() => {
      const now = performance.now(), dt = now - last; if (!world || !at || seen <= 0 || document.hidden) { last = now; return; }
      if (!world.open.has(world.view)) { at.classList.remove('live'); last = now; return; } // Not built yet: the still picture stays.
      if (import.meta.env.DEV && (window as { hold?: boolean }).hold) { at.classList.add('live'); return; } // Tests draw by hand.
      if (lite && dt < 10) return; last = now; // Screens that refresh 120 times a second get every other picture, which saves the battery.
      const id = views.indexOf(at) + world.view; if (still && drawn === id) return; drawn = id;
      if (!still && world.tune(dt, at.clientWidth, at.clientHeight) && !force && world.view !== 'flight') { drop('the 3D ran too slowly'); return; }
      world.render(Math.min(0.05, dt / 1000)); at.classList.add('live');
    });
    w.grow().then(() => { if (world) root.add('three'); }, (e) => { console.warn('The ground is off:', e); drop('part of the 3D failed: ' + e); }); // The studio's picture gives way only once its 3D view is there.
    if (import.meta.env.DEV) Object.assign(window, { world }); return world;
  } catch (e) { console.warn('3D view is off:', e); why = 'the 3D failed: ' + e; roll(); return null; }
})();
