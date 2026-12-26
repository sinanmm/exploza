// Runs before everything else. If this script came so late that the page already gave up on the opening, leave the page as it is.
const c = document.documentElement.classList; if (!c.contains('js')) c.add('js', 'still');
export {};
