import { t } from '../i18n/index.ts';

export function Footer({ children }: { children?: preact.ComponentChildren }) {
  return (
    <footer class="foot">
      {children}
      <p>{t('source.full')}</p>
      <p>{t('source.terms')}</p>
      <p>{t('source.popNote')}</p>
      <p>{t('source.cycle')}</p>
      <p>
        <a class="foot-link" href="./licenses.txt">
          {t('source.licenses')}
        </a>
      </p>
      <p>{t('app.copyright')}</p>
    </footer>
  );
}
