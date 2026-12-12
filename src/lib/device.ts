// 端末の機能: クリップボード、画面の自動消灯防止（Wake Lock）、外部地図リンク
import { useEffect, useState } from 'preact/hooks';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 古いブラウザ向けの予備
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** コピー結果を数秒だけ表示する */
export function useCopy(): [string | null, (text: string, okMsg: string, ngMsg: string) => void] {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2500);
    return () => clearTimeout(id);
  }, [msg]);
  return [msg, async (text, ok, ng) => setMsg((await copyText(text)) ? ok : ng)];
}

export type WakeState = 'on' | 'unsupported' | 'failed' | 'pending';

/**
 * 表示中は画面が消えないようにする（Screen Wake Lock API 対応ブラウザのみ）。
 * タブを切り替えると自動で解除されるので、戻ってきたら取り直す。
 */
export function useWakeLock(): WakeState {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [state, setState] = useState<WakeState>(supported ? 'pending' : 'unsupported');
  useEffect(() => {
    if (!supported) return;
    let lock: WakeLockSentinel | null = null;
    let alive = true;
    const req = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (!alive) return void lock.release();
        setState('on');
        lock.addEventListener('release', () => alive && setState('pending'));
      } catch {
        if (alive) setState('failed');
      }
    };
    req();
    const vis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', vis);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', vis);
      lock?.release().catch(() => {});
    };
  }, [supported]);
  return state;
}

/** NAVER Map の公式 Web 検索 URL（アプリスキームや API キーは使わない） */
export const naverSearchUrl = (query: string) => `https://map.naver.com/p/search/${encodeURIComponent(query)}`;
