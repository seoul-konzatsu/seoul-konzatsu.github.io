import type { Route } from '../lib/nav.ts';
import { hotelOf, usePlaces } from '../lib/places.ts';
import { IconHome, IconMap, IconBed, IconPin } from './Icons.tsx';
import { t } from '../i18n/index.ts';

/** 画面下のタブバー: ホーム / 地図 / ホテルへ / マイ行き先 */
export function TabBar({ route }: { route: Route['name'] }) {
  const hotel = hotelOf(usePlaces());
  const items = [
    { key: 'home', href: '#/', label: t('tab.home'), icon: <IconHome />, on: route === 'home' || route === 'area' || route === 'share' },
    { key: 'map', href: '#/map', label: t('tab.map'), icon: <IconMap />, on: route === 'map' },
    // ホテルが登録済みなら「韓国語で見せる」、なければ NAVER Map からの貼り付け画面
    { key: 'hotel', href: hotel ? `#/taxi/p/${hotel.id}` : '#/my/naver?hotel=1', label: t('tab.hotel'), icon: <IconBed />, on: false },
    { key: 'my', href: '#/my', label: t('tab.my'), icon: <IconPin />, on: ['my', 'naverPaste'].includes(route) },
  ];
  return (
    <nav class="tabbar" aria-label={t('tab.aria')}>
      {items.map((it) => (
        <a key={it.key} href={it.href} class={it.on ? 'on' : ''} aria-current={it.on ? 'page' : undefined}>
          {it.icon}
          <span>{it.label}</span>
        </a>
      ))}
    </nav>
  );
}
