// Registers the service worker (v3 R7) under the Vite base. The dev server has no sw.js, so
// registration fails quietly there; only a built site has a worker.
export function registerServiceWorker(base: string = import.meta.env.BASE_URL): void {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {
      /* offline install is optional; the app works without it */
    });
  });
}
