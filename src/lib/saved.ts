// 保存（お気に入り）: この端末の localStorage のみ
import { useEffect, useState } from 'preact/hooks';

const KEY = 'konzatsu:saved:v1';
const EVT = 'konzatsu:saved';

export function getSaved(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && /^POI\d{3}$/.test(x)) : [];
  } catch {
    return [];
  }
}

export function toggleSaved(code: string) {
  const cur = getSaved();
  const next = cur.includes(code) ? cur.filter((c) => c !== code) : [code, ...cur];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  dispatchEvent(new Event(EVT));
}

export function useSaved(): string[] {
  const [s, setS] = useState(getSaved);
  useEffect(() => {
    const on = () => setS(getSaved());
    addEventListener(EVT, on);
    addEventListener('storage', on);
    return () => {
      removeEventListener(EVT, on);
      removeEventListener('storage', on);
    };
  }, []);
  return s;
}
