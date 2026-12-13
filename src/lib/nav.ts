// Moving between the website's two pages without reloading: the game (the home page, /) and Pizzeria Pool's
// pizza-ordering site (/pizzeria). Links stay real links, so search engines and "open in new tab" still work.

/** Where Pizzeria Pool's own site lives. */
export const PIZZERIA_PATH = '/pizzeria';
export const isPizzeriaPath = (path: string) => /^\/pizzeria\/?$/.test(path);

export function go(path: string) {
  window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/** An onClick for a link to one of our pages: opens it in place (a modified click opens a new tab as usual). */
export const linkTo = (path: string) => (e: { preventDefault(): void; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean }) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  go(path);
};
