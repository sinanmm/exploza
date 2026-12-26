import gsap from 'gsap';
import { contact, phases } from '../config';
import { ready, still, world } from '../world/host';
import { landing } from './arrive';

const $ = <E extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<E>(s)!, $$ = <E extends HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<E>(s)];
export function openPhase(id: number) { for (const p of $$('.panel')) { const on = +p.dataset.phase! === id; p.classList.toggle('on', on); $('button', p).setAttribute('aria-expanded', String(on)); } }

export function page() {
  // Only play film that is on screen.
  const films = new IntersectionObserver((l) => { for (const e of l) { const v = e.target as HTMLVideoElement; if (e.isIntersecting && !still) { if (!v.src) v.src = v.dataset.src!; v.play().catch(() => {}); } else v.pause(); } }, { rootMargin: '120px' }); for (const v of $$('video')) films.observe(v);

  for (const p of $$('.panel')) { const id = +p.dataset.phase!; $('button', p).onclick = () => openPhase(id); if (matchMedia('(hover: hover) and (min-width: 62rem)').matches) { let t = 0; p.onmouseenter = () => { t = window.setTimeout(() => openPhase(id), 160); }; p.onmouseleave = () => clearTimeout(t); } }

  // Finder and enquiry form share the same list of goods.
  const goods = $<HTMLSelectElement>('#goods'), form = $<HTMLFormElement>('.enquiry'), pick = form.elements.namedItem('goods') as HTMLSelectElement, who = form.elements.namedItem('who') as HTMLSelectElement;
  goods.innerHTML = pick.innerHTML = phases.map((p) => `<optgroup label="Phase ${p.id}, ${p.dates}">${p.goods.map((g) => `<option data-p="${p.id}">${g}</option>`).join('')}</optgroup>`).join('');
  const phaseOf = (s: HTMLSelectElement) => phases[+s.selectedOptions[0].dataset.p! - 1];
  goods.onchange = () => { const p = phaseOf(goods); $('#found-phase').textContent = `Phase ${p.id}`; $('#found-dates').textContent = p.dates; openPhase(p.id); if (!still) gsap.fromTo('#found-phase', { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35 }); };
  $('.finder').onsubmit = (e) => { e.preventDefault(); pick.value = goods.value; who.value = $<HTMLSelectElement>('#who').value; $('.desk').scrollIntoView(); (form.elements.namedItem('name') as HTMLInputElement).focus({ preventScroll: true }); };
  const wa = $<HTMLButtonElement>('[value=whatsapp]', form); if (!contact.whatsapp) { wa.remove(); $('[value=email]', form).className = 'pill lime'; }
  form.onsubmit = (e) => {
    e.preventDefault(); const d = new FormData(form), p = phaseOf(pick), g = (k: string) => String(d.get(k) ?? '').trim();
    const text = [`Hello Exploza, I would like to join the Canton Fair 2027 tour.`, `Name: ${g('name')}`, g('city') && `City: ${g('city')}`, `I buy: ${g('goods')} (Phase ${p.id}, ${p.dates} 2027)`, `Travellers: ${g('who')}`, g('note')].filter(Boolean).join('\n');
    if ((e.submitter as HTMLButtonElement | null)?.value === 'email' || !contact.whatsapp) location.href = `mailto:${contact.email}?subject=${encodeURIComponent('Canton Fair 2027 tour')}&body=${encodeURIComponent(text)}`; else Object.assign(document.createElement('a'), { href: `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener' }).click();
  };

  // The itinerary strip: drag it, swipe it, or use the arrow keys.
  const strip = $('.strip'); let from = 0, at = 0, down = false;
  const track = () => { const p = strip.scrollLeft / Math.max(1, strip.scrollWidth - strip.clientWidth); $('.route').style.setProperty('--p', p.toFixed(4)); }; strip.onscroll = track; track();
  strip.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; from = e.clientX; at = strip.scrollLeft; }); addEventListener('pointermove', (e) => { if (!down) return; if (Math.abs(e.clientX - from) > 4) strip.classList.add('drag'); strip.scrollLeft = at - (e.clientX - from); }); addEventListener('pointerup', () => { down = false; strip.classList.remove('drag'); });
  strip.onkeydown = (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); strip.scrollBy({ left: d * 340, behavior: still ? 'auto' : 'smooth' }); } };

  // Header, progress ring, hero camera.
  const nav = $('.nav'), ring = $('.ring'), hero = $('.hero'), secs = $$('.nav nav a').map((a) => [a, $(a.getAttribute('href')!)] as const); let crossed = false;
  const scroll = () => {
    const y = scrollY - landing(), h = hero.offsetHeight; nav.classList.toggle('float', y > 60); const f = form.getBoundingClientRect(), covers = f.top < innerHeight - 20 && f.bottom > innerHeight - 90 && f.right > innerWidth - 90; ring.classList.toggle('show', y > h * 0.8 && !covers); ring.style.setProperty('--p', String(Math.max(0, y) / Math.max(1, document.documentElement.scrollHeight - innerHeight - landing())));
    if (world && !still) world.hero.scroll = Math.min(1, Math.max(0, y / h)); for (const [a, s] of secs) { const r = s.getBoundingClientRect(); a.classList.toggle('at', r.top < innerHeight * 0.5 && r.bottom > innerHeight * 0.5); }
    if (!still && !crossed && y > h * 0.22) { crossed = true; gsap.set('.crosser', { visibility: 'visible' }); gsap.fromTo('.crosser', { x: -120, y: 10 }, { x: innerWidth + 160, y: -innerWidth * 0.055, duration: 5, ease: 'none', onComplete: () => gsap.set('.crosser', { visibility: 'hidden' }) }); }
  }; addEventListener('scroll', scroll, { passive: true }); scroll();

  // The studio aircraft: a beam of light turns the drawing into the finished plane, then it can be turned by hand.
  const studio = $('.studio'), beam = $('.beam'); let grab = false, px = 0, py = 0;
  studio.addEventListener('pointerdown', (e) => { grab = true; px = e.clientX; py = e.clientY; }); addEventListener('pointerup', () => { grab = false; }); addEventListener('pointercancel', () => { grab = false; });
  addEventListener('pointermove', (e) => { if (!grab || !world) return; const b = world.board; gsap.to(b, { yaw: b.yaw + (e.clientX - px) * 0.012, pitch: Math.max(-0.5, Math.min(0.9, b.pitch + (e.clientY - py) * 0.006)), duration: 0.5, ease: 'power2.out', overwrite: 'auto' }); px = e.clientX; py = e.clientY; });
  if (still) { ready.then((w) => { if (w) w.board.beam = -0.2; }); return; }

  hero.addEventListener('pointermove', (e) => { if (world && e.pointerType === 'mouse') gsap.to(world.hero, { px: (e.clientX / innerWidth) * 2 - 1, py: (e.clientY / innerHeight) * 2 - 1, duration: 1.6, ease: 'power2.out', overwrite: 'auto' }); });
  const when = (el: Element, f: () => void, m = '0px 0px -18% 0px') => { const o = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { o.disconnect(); f(); } }, { rootMargin: m }); o.observe(el); };
  const rise = (sel: string, v: gsap.TweenVars = {}) => { const l = $$(sel); if (!l.length) return; gsap.set(l, { opacity: 0, y: 36, ...v }); when(l[0], () => gsap.to(l, { opacity: 1, y: 0, x: 0, rotationY: 0, duration: 0.9, stagger: 0.09, ease: 'power3.out', clearProps: 'transform,opacity' })); };
  rise('.phases .head > *'); rise('.panel', { x: 60, y: 0 }); rise('.days .head > *'); rise('.strip li', { x: 90, y: 0 }); rise('.main li'); rise('.ideal > *'); rise('.desk > *');
  gsap.set('.meet .en', { x: '-60vw', opacity: 0 }); gsap.set('.meet .zh', { x: '60vw', opacity: 0 }); when($('.meet'), () => gsap.to('.meet > *', { x: 0, opacity: 1, duration: 1.1, ease: 'expo.out' }));
  when(studio, () => { const b = { v: 1.12 }; const set = () => { if (world) world.board.beam = b.v; beam.style.left = `${b.v * 100}%`; }; set(); if (world) gsap.to(world.board, { yaw: '+=0.5', duration: 4.6, ease: 'power2.out' }); gsap.timeline().to(beam, { opacity: 1, duration: 0.3 }, 0.7).to(b, { v: -0.15, duration: 1.9, ease: 'power2.inOut', onUpdate: set }, 0.75).to(beam, { opacity: 0, duration: 0.4 }, 2.4); }, '0px 0px -45% 0px');
  const ticket = $('.ticket'); if (matchMedia('(hover: hover)').matches) { ticket.onpointermove = (e) => { const r = ticket.getBoundingClientRect(); ticket.style.setProperty('--ry', `${(((e.clientX - r.left) / r.width) * 2 - 1) * 3.5}deg`); ticket.style.setProperty('--rx', `${(1 - ((e.clientY - r.top) / r.height) * 2) * 3}deg`); }; ticket.onpointerleave = () => { ticket.style.setProperty('--ry', '0deg'); ticket.style.setProperty('--rx', '0deg'); }; }
}
