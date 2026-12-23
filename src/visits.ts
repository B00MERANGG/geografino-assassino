import { store } from './storage';

/** Vercel's own visitor counter: it shows nothing on the page, and the numbers are in the project's Analytics tab. Other hosts don't have it. */
export const counted = (host: string) => !/(^|\.)(localhost|github\.io)$|^[\d.:[\]]+$/.test(host);

/** Opening the game once with #my-device keeps that browser out of the numbers, #count-me puts it back. */
export const asksToSkip = (hash: string) => hash === '#my-device' ? true : hash === '#count-me' ? false : undefined;

function mark() {
  const skip = asksToSkip(location.hash);
  if (skip === undefined) return;
  // The address goes back to normal, so that a link copied from here doesn't leave a friend out.
  history.replaceState(history.state, '', location.pathname + location.search);
  store.skipVisits(skip);
  const box = document.createElement('dialog'), text = document.createElement('p'), ok = document.createElement('button');
  box.className = 'device';
  text.textContent = store.skipsVisits() !== skip ? 'This browser does not let the game remember that. Try it outside a private window.'
    : skip ? 'Done. Visits from this browser are no longer counted.' : 'Done. Visits from this browser are counted again.';
  ok.className = 'solid';
  ok.textContent = 'OK';
  ok.onclick = () => box.close();
  box.onclose = () => box.remove();
  box.append(text, ok);
  document.body.append(box);
  box.showModal();
}

export function countVisit() {
  mark();
  addEventListener('hashchange', mark);
  if (!import.meta.env.PROD || !counted(location.hostname) || store.skipsVisits()) return;
  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.append(script);
}
