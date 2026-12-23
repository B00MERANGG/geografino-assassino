/** Vercel's own visitor counter: it shows nothing on the page, and the numbers are in the project's Analytics tab. Other hosts don't have it. */
export const counted = (host: string) => !/(^|\.)(localhost|github\.io)$|^[\d.:[\]]+$/.test(host);
export function countVisit() {
  if (!import.meta.env.PROD || !counted(location.hostname)) return;
  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.append(script);
}
