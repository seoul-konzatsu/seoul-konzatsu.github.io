// マイ行き先（ホテルなど自分で登録する行き先）: この端末の localStorage にだけ保存する。
// サーバーや外部サービスには送らない。
import { useEffect, useState } from 'preact/hooks';

export interface Place {
  id: string;
  /** 韓国語の名前（「韓国語で見せる」に大きく出す） */
  ko: string;
  /** 韓国語の住所 */
  address: string;
  /** 目印（韓国語） */
  landmark: string;
  /** 自分用の日本語メモ（一覧の表示名） */
  memo: string;
  /** ホテルとして登録（1 件だけ） */
  hotel: boolean;
  /** NAVER Map から貼り付けた店名など（日本語訳のまま） */
  nameJa: string;
  /** NAVER Map の短縮リンク（保存するだけ。アプリからは開かない・取りに行かない） */
  link: string;
  createdAt: number;
}

export const PLACE_LIMITS = { ko: 60, address: 120, landmark: 80, memo: 40, nameJa: 60 } as const;
const LINK = /^https:\/\/naver\.me\/[A-Za-z0-9]{4,16}$/;
const MAX_PLACES = 30;
const KEY = 'konzatsu:places:v1';
const EVT = 'konzatsu:places';

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function clean(x: any): Place | null {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[a-z0-9]{6,20}$/.test(x.id)) return null;
  const ko = str(x.ko, PLACE_LIMITS.ko);
  const address = str(x.address, PLACE_LIMITS.address);
  if (!ko && !address) return null; // NAVER Map から貼り付けたものは住所だけ
  const link = str(x.link, 40);
  return {
    id: x.id,
    ko,
    address,
    landmark: str(x.landmark, PLACE_LIMITS.landmark),
    memo: str(x.memo, PLACE_LIMITS.memo),
    hotel: x.hotel === true,
    nameJa: str(x.nameJa, PLACE_LIMITS.nameJa),
    link: LINK.test(link) ? link : '',
    createdAt: typeof x.createdAt === 'number' ? x.createdAt : 0,
  };
}

export function getPlaces(): Place[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? (v.map(clean).filter(Boolean) as Place[]) : [];
  } catch {
    return [];
  }
}

function write(list: Place[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    return false; // プライベートモードなど
  }
  dispatchEvent(new Event(EVT));
  return true;
}

export type PlaceInput = Pick<Place, 'ko' | 'address' | 'landmark' | 'memo' | 'hotel'> & Partial<Pick<Place, 'nameJa' | 'link'>>;

/** 一覧などに出す名前 */
export const placeLabel = (p: Place) => p.memo || p.nameJa || p.ko || p.address;
/** NAVER Map から貼り付けた行き先（韓国語の住所だけを見せる） */
export const isPasted = (p: Place) => !p.ko && !!p.address;

/** 追加（または id 指定で更新）。ホテルは 1 件だけ。保存できなければ null */
export function savePlace(input: PlaceInput, id?: string): Place | null {
  const list = getPlaces();
  const prev = id ? list.find((p) => p.id === id) : undefined;
  const p = clean({
    ...prev,
    ...input,
    id: prev?.id ?? Math.random().toString(36).slice(2, 10).padEnd(8, '0'),
    createdAt: prev?.createdAt ?? Date.now(),
  });
  if (!p) return null;
  let next = list.filter((x) => x.id !== p.id);
  if (p.hotel) next = next.map((x) => ({ ...x, hotel: false }));
  next = [p, ...next].slice(0, MAX_PLACES);
  return write(next) ? p : null;
}

export function deletePlace(id: string) {
  write(getPlaces().filter((p) => p.id !== id));
}

export function usePlaces(): Place[] {
  const [s, setS] = useState(getPlaces);
  useEffect(() => {
    const on = () => setS(getPlaces());
    addEventListener(EVT, on);
    addEventListener('storage', on);
    return () => {
      removeEventListener(EVT, on);
      removeEventListener('storage', on);
    };
  }, []);
  return s;
}

export const hotelOf = (list: Place[]) => list.find((p) => p.hotel);
