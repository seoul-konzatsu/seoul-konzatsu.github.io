import type { Route } from '../lib/nav.ts';
import { IconHome, IconMap, IconPin } from './Icons.tsx';
import { t } from '../i18n/index.ts';

/** 画面下のタブバー: ホーム / 地図 / マイ行き先（項目が増えても等幅で並ぶ。今後「トイレ」を 3 番目に入れる予定） */
export function TabBar({ route }: { route: Route['name'] }) {
  const items = [
    { key: 'home', href: '#/', label: t('tab.home'), icon: <IconHome />, on: route === 'home' || route === 'area' || route === 'share' },
    { key: 'map', href: '#/map', label: t('tab.map'), icon: <IconMap />, on: route === 'map' },
    { key: 'my', href: '#/my', label: t('tab.my'), icon: <IconPin />, on: route === 'my' || route === 'naverPaste' },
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
