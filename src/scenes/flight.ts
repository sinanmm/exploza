import gsap from 'gsap';
import type { World } from '../world/engine';
import { filmOf, lite, show, still, world } from '../world/host';

/** The set piece: the headline parts for the plane, the page becomes sky, and the plane lands as a switch. */
export function flight() {
  const sec = document.querySelector<HTMLElement>('.flight')!, stage = sec.querySelector<HTMLElement>('.stage')!, sw = sec.querySelector<HTMLButtonElement>('.switch')!, view = sec.querySelector<HTMLElement>('.view')!, $ = gsap.utils.selector(stage);
  sw.onclick = () => sw.setAttribute('aria-checked', String(sw.getAttribute('aria-checked') !== 'true'));
  if (still) { view.dataset.view = 'rooms'; return; }
  stage.addEventListener('pointermove', (e) => { if (world && e.pointerType === 'mouse') gsap.to(world.rooms, { px: (e.clientX / innerWidth) * 2 - 1, py: (e.clientY / innerHeight) * 2 - 1, duration: 1.2, overwrite: 'auto' }); });
  sec.classList.add('armed'); stage.classList.add('armed'); gsap.set($('.booth'), { autoAlpha: 0 }); gsap.set(stage, { '--veil': 0 });
  let tl: gsap.core.Timeline | null = null, done = false, asked = false, stop = () => {};
  const land = () => { done = true; stage.classList.remove('playing'); sec.classList.remove('armed'); stage.classList.remove('armed'); if (world) gsap.set(world.canvas, { clearProps: 'opacity' }); gsap.set($('.dusk'), { clearProps: 'opacity' }); stop(); };
  const finish = () => { if (done) return; tl ? tl.progress(1) : rest(); };
  const rest = () => { show(view, 'rooms'); sw.setAttribute('aria-checked', 'true'); gsap.set(stage, { '--veil': 1 }); gsap.set($('.booth'), { autoAlpha: 1 }); land(); };
  const plain = () => { rest(); gsap.from($('.booth > *'), { opacity: 0, y: 30, stagger: 0.1, duration: 0.7 }); };
  /** Start the film, and the words with it. If it has not started within a moment, the section opens without it. */
  const start = (film: HTMLVideoElement) => {
    asked = true; let was = -1, held = 0, t: gsap.core.Timeline;
    // The film keeps the time, so the words never run ahead of the picture. If it sticks, the words go on alone.
    const step = () => { const now = film.currentTime; if (film.ended || now > film.duration - 0.06 || held > 90) { gsap.ticker.remove(step); t.time(Math.max(now, 6.7)); t.play(); return; } held = now === was ? held + 1 : 0; was = now; t.time(now); };
    const go = () => { clearTimeout(out); if (done || tl) return; fly(film); t = tl!.pause(); gsap.ticker.add(step); }, out = window.setTimeout(() => { if (!tl) plain(); }, 1800);
    stop = () => { clearTimeout(out); film.removeEventListener('playing', go); gsap.ticker.remove(step); film.pause(); film.style.visibility = 'hidden'; };
    film.addEventListener('playing', go, { once: true }); film.play().catch(() => {});
  };
  const play = () => {
    if (tl || done || asked) return; if (world?.open.has('flight')) { fly(null); return; } const film = filmOf('flight'); if (film) start(film); else plain();
  };
  const fly = (film: HTMLVideoElement | null) => {
    const f = film || !world ? ({} as World['fly']) : world.fly, pic = film ?? world!.canvas, disc = sw.querySelector('.disc')!.getBoundingClientRect(), box = stage.getBoundingClientRect(), tx = ((disc.left + disc.width / 2 - box.left) / box.width) * 2 - 1, ty = 1 - ((disc.top + disc.height / 2 - box.top) / box.height) * 2, words = $('.split > span'), room = (box.width - (words[1].getBoundingClientRect().right - words[0].getBoundingClientRect().left)) / 2, part = Math.min(box.width * 0.13, 190, Math.max(8, (room - 8) / 1.12)), wide = sw.offsetWidth, glass = lite ? 'rgba(66,92,92,0.92)' : 'rgba(249,249,249,0.14)', small = (disc.width * 0.62) / Math.min(box.height * 0.8, box.width * 1.1), size = { v: 0 };
    // Where the film's aircraft ends up, and how far that is from the switch on this screen.
    const k = film ? Math.max(film.offsetWidth / 640, film.offsetHeight / 1280) : 0, dx = disc.left + disc.width / 2 - box.left - (box.width / 2 + (0.1814 - 0.5) * 640 * k), dy = disc.top + disc.height / 2 - box.top - (box.height / 2 + (0.3977 - 0.5) * 1280 * k); if (film) { gsap.set(film, { x: 0, y: 0, opacity: 1 }); stage.classList.add('filmed'); }
    Object.assign(f, { x: 0, y: -1.9, size: 1, roll: 0, pitch: 0, yaw: 0, boost: 0, trail: 0, ground: 0, reveal: 0, white: 1, deck: 1, plane: 1, shadow: 0.34 }); sw.setAttribute('aria-checked', 'false'); stage.classList.add('playing'); show(view, 'flight');
    const lines = $('.booth h2, .talk'), rest2 = $('.lab, .tog'); gsap.set(lines, { opacity: 0, y: 26 }); gsap.set(rest2, { opacity: 0 }); gsap.set(sw, { width: disc.width + 11, paddingRight: 0, background: 'rgba(249,249,249,0)' });
    tl = gsap.timeline({ onComplete: land }); if (import.meta.env.DEV) { Object.assign(window, { tlFlight: tl }); if ((window as { hold?: boolean }).hold) tl.pause(); }
    tl.from($('.split b'), { yPercent: 115, duration: 0.6, stagger: 0.12, ease: 'power3.out' }, 0)
      .to(f, { y: 0, duration: 1.25, ease: 'power3.out' }, 0.45).to($('.l'), { x: -part, duration: 0.75, ease: 'power3.inOut' }, 0.62).to($('.r'), { x: part * 1.12, duration: 0.75, ease: 'power3.inOut' }, 0.62)
      .to(f, { size: 0.95, shadow: 0.26, duration: 0.7, ease: 'power2.inOut' }, 1.95).to($('.split b'), { yPercent: 118, duration: 0.45, stagger: 0.05, ease: 'power2.in' }, 1.8)
      .set(f, { reveal: 1 }, 2.4).to(f, { white: 0, duration: 1.15, ease: 'power1.inOut' }, 2.42).to(f, { deck: 0.24, duration: 1.8, ease: 'power1.out' }, 2.42).to(f, { ground: 1, duration: 4.5, ease: 'power1.inOut' }, 2.2)
      .to(f, { trail: 0.8, duration: 0.8 }, 2.6).to(f, { roll: -0.34, yaw: 0.07, duration: 1, ease: 'sine.inOut' }, 2.6).to(f, { roll: 0.2, yaw: -0.05, duration: 1.1, ease: 'sine.inOut' }, 3.6).to(f, { roll: 0, yaw: 0, duration: 0.8, ease: 'sine.inOut' }, 4.7)
      .to(f, { boost: 1, duration: 0.22, ease: 'power2.out' }, 3.35).to(f, { size: 1.02, duration: 0.25 }, 3.35).to(f, { boost: 0, duration: 0.7, ease: 'power2.in' }, 4.35)
      // Halves in size at a steady rate, the way a thing does when it flies straight away from you.
      .to(size, { v: 1, duration: 1.45, ease: 'none', onUpdate: () => { f.size = 1.02 * Math.pow(small / 1.02, size.v); } }, 5.15).to(f, { x: tx, y: ty, duration: 1.45, ease: 'power2.inOut' }, 5.15).to(f, { trail: 0, shadow: 0.1, duration: 0.6 }, 5.1)
      .to(pic, { opacity: 0, duration: 0.45 }, 6.25).set(stage, { background: '#012f2c' }, 2.6).to($('.booth'), { autoAlpha: 1, duration: 0.2 }, 6.35)
      .fromTo($('.disc'), { scale: 0.35 }, { scale: 1, duration: 0.6, ease: 'back.out(2.2)' }, 6.4).fromTo($('.i-plane'), { rotation: 0 }, { rotation: 90, duration: 0.7, ease: 'back.out(1.8)', transformOrigin: '50% 50%' }, 6.45)
      .call(() => { show(view, 'rooms'); }, [], 6.75).to(film ? $('.dusk') : pic, { opacity: 1, duration: 1 }, 6.85).to(stage, { '--veil': 1, duration: 0.8 }, 6.6)
      .to(sw, { width: wide, paddingRight: 20, background: glass, duration: 0.5, ease: 'power3.out' }, 6.95).to(rest2, { opacity: 1, duration: 0.35, stagger: 0.08 }, 7.1).to(lines, { opacity: 1, y: 0, duration: 0.7, stagger: 0.12, ease: 'power3.out' }, 7.05)
      .call(() => sw.setAttribute('aria-checked', 'true'), [], 8.5).set(sw, { clearProps: 'width,paddingRight,background' }, 8.6);
    if (film) tl.to(film, { x: dx, y: dy, duration: 1.45, ease: 'power2.inOut' }, 5.15);
  };
  // A quick swipe can pass the whole section between two checks, so "already gone by" counts as seen.
  const watch = () => { const r = sec.getBoundingClientRect(); if (!tl && !done && r.top < innerHeight * 0.12 && r.bottom > innerHeight * 0.6) play(); if (r.bottom < innerHeight * 0.4) finish(); if (done) removeEventListener('scroll', watch); };
  addEventListener('scroll', watch, { passive: true });
}
