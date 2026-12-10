import type { Route } from '../app.tsx';
import { IconBookmark, IconHome, IconPin } from './Icons.tsx';
import { t } from '../i18n/index.ts';

export function BottomNav({ route }: { route: Route }) {
  const items = [
    { name: 'home', href: '#/', label: t('nav.home'), Icon: IconHome },
    { name: 'map', href: '#/map', label: t('nav.map'), Icon: IconPin },
    { name: 'saved', href: '#/saved', label: t('nav.saved'), Icon: IconBookmark },
  ] as const;
  return (
    <nav class="bnav" aria-label={t('nav.aria')}>
      {items.map(({ name, href, label, Icon }) => {
        const on = route.name === name;
        return (
          <a key={name} href={href} class={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>
            <Icon filled={on} />
            <span>{label}</span>
          </a>
        );
      })}
    </nav>
  );
}
