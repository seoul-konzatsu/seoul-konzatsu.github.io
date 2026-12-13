import { lazy } from 'preact/compat';
import type { ComponentType } from 'preact';

// 新しい版を配信した直後、古いページ（ブラウザや CDN に残った index.html）が
// もう無い画面のファイル（assets/MapView-xxxx.js など）を読もうとして失敗することがある。
// そのときは 1 回だけページを読み直して新しい版にする。続けて失敗しても読み直しは繰り返さない。

const KEY = 'sk-reloaded-at';
/** この時間内にもう一度失敗したら、読み直さずにエラー表示にする */
const WINDOW_MS = 5 * 60 * 1000;

/** 読み直しを始めたら true。直前に読み直したばかりなら何もせず false */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < WINDOW_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // sessionStorage が使えない時は、繰り返しを防げないので読み直さない
    return false;
  }
  location.reload();
  return true;
}

/**
 * 画面ごとの遅延読み込み。読み込みに失敗したら（Vite の vite:preloadError も、import の失敗としてここに来る）
 * 1 回だけ読み直し、それでも駄目ならエラーを投げる（ErrorBoundary が「読み直す」ボタンを出す）。
 * 動的 import はすべてこれを通す（vite:preloadError を別に拾って preventDefault すると、import が空で解決してしまうため）。
 */
export function lazyView<P>(load: () => Promise<ComponentType<P>>) {
  return lazy(() =>
    load().then(
      (c) => ({ default: c }),
      (e) => {
        if (reloadOnce()) return new Promise<never>(() => {}); // 読み直すまで待つ
        throw e;
      },
    ),
  );
}
