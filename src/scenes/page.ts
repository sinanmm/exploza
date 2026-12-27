import gsap from 'gsap';
import { contact, phases } from '../config';
import { lite, ready, saving, still, world } from '../world/host';
import { landing } from './arrive';

const $ = <E extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<E>(s)!, $$ = <E extends HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<E>(s)];
const narrow = matchMedia('(max-width: 62rem)'), playing = new Map<HTMLVideoElement, boolean>();
/** Play a film only while it can be seen. On phones just one phase plays at a time, and never when the visitor is saving data. */
const roll = (v: HTMLVideoElement) => { const p = v.closest('.panel'); if (playing.get(v) && !still && !saving && (!lite || !p || p.classList.contains('on'))) { if (!v.src) v.src = v.dataset.src!; v.play().catch(() => {}); } else if (!v.paused) v.pause(); };
export function openPhase(id: number) { for (const p of $$('.panel')) { const on = +p.dataset.phase! === id; p.classList.toggle('on', on); $('button', p).setAttribute('aria-expanded', String(on)); roll($<HTMLVideoElement>('video', p)); } }
/** Stacked panels: the one above closes as this one opens, so hold the page still under the finger, then bring the whole panel into view. */
function tapPhase(p: HTMLElement) {
  const id = +p.dataset.phase!; if (!narrow.matches || p.classList.contains('on')) { openPhase(id); return; }
  const top = p.getBoundingClientRect().top, small = p.offsetHeight; openPhase(id); scrollBy({ top: p.getBoundingClientRect().top - top, behavior: 'instant' });
  const r = p.getBoundingClientRect(), bar = $('.nav').getBoundingClientRect().bottom + 12, by = r.height > innerHeight - bar || r.top < bar ? r.top - bar : Math.max(0, r.bottom - innerHeight + 12); if (Math.abs(by) > 4) scrollBy({ top: by, behavior: still ? 'instant' : 'smooth' });
  if (!still) gsap.fromTo(p, { clipPath: `inset(0px 0px ${r.height - small}px 0px round 22px)` }, { clipPath: 'inset(0px 0px 0px 0px round 22px)', duration: 0.6, ease: 'power3.out', clearProps: 'clipPath' });
}

export function page() {
  const films = new IntersectionObserver((l) => { for (const e of l) { playing.set(e.target as HTMLVideoElement, e.isIntersecting && e.intersectionRatio >= (lite ? 0.45 : 0)); roll(e.target as HTMLVideoElement); } }, lite ? { threshold: [0, 0.45] } : { rootMargin: '120px' }); for (const v of $$<HTMLVideoElement>('video:not([data-film])')) films.observe(v); // The films of the 3D views are run by the host.

  for (const p of $$('.panel')) { const id = +p.dataset.phase!; $('button', p).onclick = () => tapPhase(p); if (matchMedia('(hover: hover) and (min-width: 62rem)').matches) { let t = 0; p.onmouseenter = () => { t = window.setTimeout(() => openPhase(id), 160); }; p.onmouseleave = () => clearTimeout(t); } }

  // Phone menu. On narrow screens "Enquire" goes straight to the form, past the aircraft.
  const bar = $('.nav'), menu = $<HTMLButtonElement>('.menu'), fold = (on: boolean) => { bar.classList.toggle('open', on); menu.setAttribute('aria-expanded', String(on)); };
  menu.onclick = () => fold(!bar.classList.contains('open')); for (const a of $$('.nav a')) a.addEventListener('click', () => fold(false));
  addEventListener('pointerdown', (e) => { if (!bar.contains(e.target as Node)) fold(false); }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && bar.classList.contains('open')) { fold(false); menu.focus(); } });
  for (const a of $$('a[href="#enquire"]')) a.addEventListener('click', (e) => { if (narrow.matches) { e.preventDefault(); $('.desk').scrollIntoView(); } });

  // Finder and enquiry form share the same list of goods.
  const goods = $<HTMLSelectElement>('#goods'), form = $<HTMLFormElement>('.enquiry'), pick = form.elements.namedItem('goods') as HTMLSelectElement, who = form.elements.namedItem('who') as HTMLSelectElement;
  goods.innerHTML = pick.innerHTML = phases.map((p) => `<optgroup label="Phase ${p.id}, ${p.dates}">${p.goods.map((g) => `<option data-p="${p.id}">${g}</option>`).join('')}</optgroup>`).join('');
  const phaseOf = (s: HTMLSelectElement) => phases[+s.selectedOptions[0].dataset.p! - 1];
  goods.onchange = () => { const p = phaseOf(goods); $('#found-phase').textContent = `Phase ${p.id}`; $('#found-dates').textContent = p.dates; openPhase(p.id); if (!still) gsap.fromTo('#found-phase', { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35 }); };
  $('.finder').onsubmit = (e) => { e.preventDefault(); pick.value = goods.value; who.value = $<HTMLSelectElement>('#who').value; $('.desk').scrollIntoView(); if (matchMedia('(pointer: fine)').matches) (form.elements.namedItem('name') as HTMLInputElement).focus({ preventScroll: true }); };
  const wa = $<HTMLButtonElement>('[value=whatsapp]', form); if (!contact.whatsapp) { wa.remove(); $('[value=email]', form).className = 'pill lime'; }
  form.onsubmit = (e) => {
    e.preventDefault(); const d = new FormData(form), p = phaseOf(pick), g = (k: string) => String(d.get(k) ?? '').trim();
    const text = [`Hello Exploza, I would like to join the Canton Fair 2027 tour.`, `Name: ${g('name')}`, g('city') && `City: ${g('city')}`, `I buy: ${g('goods')} (Phase ${p.id}, ${p.dates} 2027)`, `Travellers: ${g('who')}`, g('note')].filter(Boolean).join('\n');
    if ((e.submitter as HTMLButtonElement | null)?.value === 'email' || !contact.whatsapp) location.href = `mailto:${contact.email}?cc=${contact.copy}&subject=${encodeURIComponent('Canton Fair 2027 tour')}&body=${encodeURIComponent(text)}`; else Object.assign(document.createElement('a'), { href: `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener' }).click();
  };

  // The itinerary strip: drag it, swipe it, or use the arrow keys.
  const strip = $('.strip'); let from = 0, at = 0, down = false;
  const route = $('.route'), flyer = $('.flyer'), done = $('.dash i');
  const track = () => { const p = Math.min(1, Math.max(0, strip.scrollLeft / Math.max(1, strip.scrollWidth - strip.clientWidth))), w = route.clientWidth - flyer.offsetWidth; flyer.style.transform = `translateX(${(p * w).toFixed(1)}px)`; done.style.transform = `scaleX(${p.toFixed(4)})`; }; strip.addEventListener('scroll', track, { passive: true }); track();
  strip.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; from = e.clientX; at = strip.scrollLeft; }); addEventListener('pointermove', (e) => { if (!down) return; if (Math.abs(e.clientX - from) > 4) strip.classList.add('drag'); strip.scrollLeft = at - (e.clientX - from); }); addEventListener('pointerup', () => { down = false; strip.classList.remove('drag'); });
  strip.onkeydown = (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); strip.scrollBy({ left: d * 340, behavior: still ? 'auto' : 'smooth' }); } };

  // Header, progress ring, hero camera.
  const nav = $('.nav'), ring = $('.ring'), arc = $<SVGCircleElement & HTMLElement>('.ring .p'), hero = $('.hero'), secs = $$('.nav nav a[href^="#"]').map((a) => [a, $(a.getAttribute('href')!)] as const); let crossed = false, before = scrollY, rising = false;
  const scroll = () => {
    // Measure first, change afterwards, so the browser lays the page out once per scroll and not several times.
    const to = landing(), y = scrollY - to, h = hero.offsetHeight, all = Math.max(1, document.documentElement.scrollHeight - innerHeight - to), f = form.getBoundingClientRect(), covers = f.top < innerHeight - 20 && f.bottom > innerHeight - 90 && f.right > innerWidth - 90, mid = innerHeight * 0.5, on = secs.map(([, s]) => { const r = s.getBoundingClientRect(); return r.top < mid && r.bottom > mid; });
    if (Math.abs(scrollY - before) > 6) { rising = scrollY < before; before = scrollY; }
    nav.classList.toggle('float', y > 60); ring.classList.toggle('show', y > h * 0.8 && !covers && (rising || !narrow.matches)); arc.style.strokeDasharray = `${(Math.max(0, y) / all).toFixed(3)} 1`; secs.forEach(([a], i) => a.classList.toggle('at', on[i]));
    if (world && !still) world.hero.scroll = Math.min(1, Math.max(0, y / h));
    if (!still && !crossed && y > h * 0.22 && y < h * 1.2) { crossed = true; gsap.set('.crosser', { visibility: 'visible' }); gsap.fromTo('.crosser', { x: -120, y: 10 }, { x: innerWidth + 160, y: -innerWidth * 0.055, duration: 5, ease: 'none', onComplete: () => gsap.set('.crosser', { visibility: 'hidden' }) }); }
  };
  let due = 0; const soon = () => { due ||= requestAnimationFrame(() => { due = 0; scroll(); }); }; addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon); scroll();

  // The studio aircraft: a beam of light turns the drawing into the finished plane, then it can be turned by hand.
  const studio = $('.studio'), beam = $('.beam'); let grab = false, px = 0, py = 0;
  studio.addEventListener('pointerdown', (e) => { grab = true; px = e.clientX; py = e.clientY; }); addEventListener('pointerup', () => { grab = false; }); addEventListener('pointercancel', () => { grab = false; });
  addEventListener('pointermove', (e) => { if (!grab || !world) return; const b = world.board; gsap.to(b, { yaw: b.yaw + (e.clientX - px) * 0.012, pitch: Math.max(-0.5, Math.min(0.9, b.pitch + (e.clientY - py) * 0.006)), duration: 0.5, ease: 'power2.out', overwrite: 'auto' }); px = e.clientX; py = e.clientY; });
  // The phone asked for no animations, or for less data. That is respected, but the visitor can still choose to see them.
  const motion = $('.motion'); motion.hidden = !(still || saving); motion.onclick = () => { try { localStorage.setItem('motion', 'on'); } catch { /* storage is off: the address carries it */ } location.href = location.pathname + '?play'; };
  if (still) { ready.then((w) => { if (w) w.board.beam = -0.2; }); return; }

  hero.addEventListener('pointermove', (e) => { if (world && e.pointerType === 'mouse') gsap.to(world.hero, { px: (e.clientX / innerWidth) * 2 - 1, py: (e.clientY / innerHeight) * 2 - 1, duration: 1.6, ease: 'power2.out', overwrite: 'auto' }); });
  // The tall margin above counts everything already scrolled past as seen, so a fast swipe can never leave a part of the page empty.
  const watch = (els: Element[], f: (seen: Element[]) => void, below: string) => { const o = new IntersectionObserver((l) => { const s = l.filter((e) => e.isIntersecting).map((e) => e.target); if (s.length) { s.forEach((e) => o.unobserve(e)); f(s); } }, { rootMargin: `99999px 0px ${below} 0px` }); els.forEach((e) => o.observe(e)); };
  const when = (el: Element, f: () => void, below = '-12%') => watch([el], f, below);
  /** Parts slide in as they arrive: a row all together, a tall stack one by one. */
  const rise = (sel: string, v: gsap.TweenVars = {}, each = true) => { const l = $$(sel); if (!l.length) return; gsap.set(l, { opacity: 0, y: 36, ...v }); const go = (s: Element[]) => gsap.to(s, { opacity: 1, y: 0, x: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out', clearProps: 'transform,opacity' }); if (each) watch(l, go, '-6%'); else when(l[0], () => go(l)); };
  const side = narrow.matches ? {} : { x: 60, y: 0 };
  rise('.phases .head > *'); rise('.panel', side, narrow.matches); rise('.days .head > *'); rise('.strip li', { x: 90, y: 0 }, false); rise('.main li'); rise('.ideal > *'); rise('.desk-text > *'); rise('.enquiry > *');
  gsap.set('.meet .en', { x: '-60vw', opacity: 0 }); gsap.set('.meet .zh', { x: '60vw', opacity: 0 }); when($('.meet'), () => gsap.to('.meet > *', { x: 0, opacity: 1, duration: 1.1, ease: 'expo.out' }));
  when(studio, () => { const b = { v: 1.12 }; const set = () => { if (world) world.board.beam = b.v; beam.style.transform = `translateX(${(b.v * studio.clientWidth).toFixed(1)}px)`; }; set(); if (!world) gsap.from('.studio picture, .studio img', { x: -70, rotation: -3, duration: 2.4, ease: 'power2.out', clearProps: 'transform' }); if (world) gsap.to(world.board, { yaw: '+=0.5', duration: 4.6, ease: 'power2.out' }); gsap.timeline().to(beam, { opacity: 1, duration: 0.3 }, 0.7).to(b, { v: -0.15, duration: 1.9, ease: 'power2.inOut', onUpdate: set }, 0.75).to(beam, { opacity: 0, duration: 0.4 }, 2.4); }, '-45%');
  const ticket = $('.ticket'); if (matchMedia('(hover: hover)').matches) { ticket.onpointermove = (e) => { const r = ticket.getBoundingClientRect(); ticket.style.setProperty('--ry', `${(((e.clientX - r.left) / r.width) * 2 - 1) * 3.5}deg`); ticket.style.setProperty('--rx', `${(1 - ((e.clientY - r.top) / r.height) * 2) * 3}deg`); }; ticket.onpointerleave = () => { ticket.style.setProperty('--ry', '0deg'); ticket.style.setProperty('--rx', '0deg'); }; }
}
