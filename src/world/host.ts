import gsap from 'gsap';
import type { View, World } from './engine';

/** Moves the single 3D canvas to whichever section is on screen, and draws only while it is seen. */
export const still = document.documentElement.classList.contains('still');
export let world: World | null = null;
let at: HTMLElement | null = null, seen = 0;
const views = [...document.querySelectorAll<HTMLElement>('.view')], share = new Map<HTMLElement, number>();
const lite = matchMedia('(max-width: 52rem), (pointer: coarse)').matches;

const q = new URLSearchParams(location.search), force = q.has('3d');

/** Is there a graphics chip? Drawing this scene on the processor alone would freeze the page. */
function chip() {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false;
  const x = g.getExtension('WEBGL_debug_renderer_info'), name = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; g.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}
/** Go back to the still pictures. */
function drop() { at?.classList.remove('live'); at = null; world = null; }
function fit() { if (world && at) world.size(at.clientWidth, at.clientHeight); }
function mount(el: HTMLElement) {
  if (!world || at === el) return; at?.classList.remove('live'); at = el; el.append(world.canvas); world.view = el.dataset.view as View; fit(); world.render(0); requestAnimationFrame(() => el.classList.add('live'));
}
function choose() {
  if (!world) return; const best = views.reduce((a, b) => ((share.get(b) ?? 0) > (share.get(a) ?? 0) ? b : a)); seen = share.get(best) ?? 0;
  if (seen > 0) mount(best); else if (at) { const next = views[views.indexOf(at) + 1]; if (next) world.light(next.dataset.view as View); }
}
/** Choose what one section's view shows, whether or not it is on screen. */
export const show = (el: HTMLElement, v: View) => { if (el.dataset.view === v) return; el.dataset.view = v; if (world && at === el) world.view = v; };
export const setView = (v: View) => { if (world && at) { at.dataset.view = v; world.view = v; } };

export const ready: Promise<World | null> = (async () => {
  if (q.has('flat') || (!force && !chip())) return null;
  try {
    const { World } = await import('./engine'); world = await World.create(import.meta.env.BASE_URL, lite);
    world.canvas.addEventListener('webglcontextlost', drop);
    const io = new IntersectionObserver((l) => { for (const e of l) share.set(e.target as HTMLElement, e.isIntersecting ? e.intersectionRect.height : 0); choose(); }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] }); for (const v of views) io.observe(v);
    let ro = 0; addEventListener('resize', () => { clearTimeout(ro); ro = window.setTimeout(fit, 120); });
    let last = performance.now(), once = true;
    gsap.ticker.add(() => { const now = performance.now(), dt = now - last; last = now; if (!world || !at || seen <= 0 || document.hidden || (import.meta.env.DEV && (window as { hold?: boolean }).hold)) return; if (still && !once) return; world.render(Math.min(0.05, dt / 1000)); if (still) once = false; else if (world.tune(dt, at.clientWidth, at.clientHeight) && !force && at.dataset.view !== 'flight') drop(); });
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500)); idle(() => { world?.warm('flight'); idle(() => world?.warm('rooms')); });
    if (import.meta.env.DEV) Object.assign(window, { world }); return world;
  } catch (e) { console.warn('3D view is off:', e); return null; }
})();
