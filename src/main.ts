import './start';
import { icon } from './art/icons';
import { mark, planeMark, word } from './art/logo';
import { flight } from './scenes/flight';
import { arrive } from './scenes/arrive';
import { page } from './scenes/page';

const art: Record<string, () => string> = { mark: () => mark(), word: () => word(), plane: () => planeMark() };
for (const e of document.querySelectorAll<HTMLElement>('[data-art]')) e.innerHTML = art[e.dataset.art!]();
for (const e of document.querySelectorAll<HTMLElement>('[data-icon]')) e.innerHTML = icon(e.dataset.icon!);
page(); flight(); arrive(); document.documentElement.classList.add('up'); try { sessionStorage.removeItem('again'); } catch { /* storage is off */ }
