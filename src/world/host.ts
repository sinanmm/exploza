import gsap from 'gsap';
import type { View, World } from './engine';

/** Moves the single 3D canvas to whichever section is on screen, and draws only while it is seen. */
export const still = document.documentElement.classList.contains('still');
/** Phones and tablets: lighter pictures, and no effects that are slow to paint. The class is set in the page head. */
export const lite = document.documentElement.classList.contains('lite');
export let world: World | null = null;
let at: HTMLElement | null = null, seen = 0;
const views = [...document.querySelectorAll<HTMLElement>('.view')], share = new Map<HTMLElement, number>();
const q = new URLSearchParams(location.search), force = q.has('3d');

/** Is there a graphics chip, and room to use it? Drawing this scene on the processor alone would freeze the page. */
function chip() {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }; if ((n.deviceMemory ?? 8) <= 2 || n.connection?.saveData || !('DecompressionStream' in window)) return false;
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false;
  const x = g.getExtension('WEBGL_debug_renderer_info'), name = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; g.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}
/** Go back to the still pictures. */
function drop() { document.documentElement.classList.remove('three'); at?.classList.remove('live'); at = null; const w = world; world = null; if (w) setTimeout(() => w.end(), 800); } // Once the canvas has faded out.
/** Changing the size empties the canvas, so it is drawn again at once. */
function fit() { if (!world || !at) return; world.size(at.clientWidth, at.clientHeight); if (world.open.has(world.view)) world.render(0); }
function mount(el: HTMLElement) { if (!world || at === el) return; at?.classList.remove('live'); at = el; el.append(world.canvas); world.view = el.dataset.view as View; world.calm(); fit(); }
function choose() { if (!world) return; const best = views.reduce((a, b) => ((share.get(b) ?? 0) > (share.get(a) ?? 0) ? b : a)); seen = share.get(best) ?? 0; if (seen > 0) mount(best); }
/** Choose what one section's view shows, whether or not it is on screen. */
export const show = (el: HTMLElement, v: View) => { if (el.dataset.view === v) return; el.dataset.view = v; if (world && at === el) { world.view = v; world.calm(); } };

export const ready: Promise<World | null> = (async () => {
  if (q.has('flat') || (!force && !chip())) return null;
  try {
    const { World } = await import('./engine'), w = await World.create(import.meta.env.BASE_URL, lite, innerWidth, innerHeight); if (!w.scale) { if (!force) { w.end(); return null; } w.scale = 0.5; } world = w;
    w.canvas.addEventListener('webglcontextlost', drop);
    const io = new IntersectionObserver((l) => { for (const e of l) share.set(e.target as HTMLElement, e.isIntersecting ? e.intersectionRect.height : 0); choose(); }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] }); for (const v of views) io.observe(v);
    let ro = 0; addEventListener('resize', () => { clearTimeout(ro); ro = window.setTimeout(fit, 120); }); document.addEventListener('visibilitychange', () => w.calm());
    let last = performance.now(), drawn = '';
    gsap.ticker.add(() => {
      const now = performance.now(), dt = now - last; if (!world || !at || seen <= 0 || document.hidden) { last = now; return; }
      if (!world.open.has(world.view)) { at.classList.remove('live'); last = now; return; } // Not built yet: the still picture stays.
      if (import.meta.env.DEV && (window as { hold?: boolean }).hold) { at.classList.add('live'); return; } // Tests draw by hand.
      if (lite && dt < 10) return; last = now; // Screens that refresh 120 times a second get every other picture, which saves the battery.
      const id = views.indexOf(at) + world.view; if (still && drawn === id) return; drawn = id;
      if (!still && world.tune(dt, at.clientWidth, at.clientHeight) && !force && world.view !== 'flight') { drop(); return; }
      world.render(Math.min(0.05, dt / 1000)); at.classList.add('live');
    });
    w.grow().then(() => { if (world) document.documentElement.classList.add('three'); }, (e) => { console.warn('The ground is off:', e); drop(); }); // The studio's picture gives way only once its 3D view is there.
    if (import.meta.env.DEV) Object.assign(window, { world }); return world;
  } catch (e) { console.warn('3D view is off:', e); return null; }
})();
