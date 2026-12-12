import { IconMessage } from './Icons.tsx';
import { t } from '../i18n/index.ts';

/** ご意見・お問い合わせ（Instagram のプロフィール） */
export const CONTACT_URL = 'https://www.instagram.com/wasuremono.seoul/';

/** 全画面共通の緑のヘッダー: タイトルと「ご意見・お問い合わせ」だけ（移動は下のタブバー） */
export function Header(_: { back?: boolean } = {}) {
  return (
    <header class="hd">
      <a class="hd-title" href="#/">
        {t('app.name')}
      </a>
      <a class="hd-contact" href={CONTACT_URL} target="_blank" rel="noopener noreferrer">
        <IconMessage />
        {/* 狭い画面では「ご意見・」の後でだけ折り返す */}
        <span>
          {t('header.contact')
            .split('・')
            .flatMap((s, i) => (i ? ['・', <wbr key={i} />, s] : [s]))}
        </span>
        <span class="sr">（{t('detail.external')}）</span>
      </a>
    </header>
  );
}
