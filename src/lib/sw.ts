// Service Worker の登録。
// 配信直後は CDN に古い sw.js が最大 10 分残り、それが消えた古い workbox-xxxx.js を読もうとして
// 登録に失敗することがある（オフライン用の保存ができないだけで、画面は普通に使える）。
// 失敗はコンソールに警告として残し、未処理のエラーにはしない。次に開いた時にまた登録を試す。
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch((e) => {
      console.warn('Service Worker を登録できませんでした（次回また試します）', e);
    });
  });
}
