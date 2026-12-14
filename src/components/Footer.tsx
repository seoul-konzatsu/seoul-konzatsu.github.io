import { t } from '../i18n/index.ts';

export function Footer({ children }: { children?: preact.ComponentChildren }) {
  return (
    <footer class="foot">
      {children}
      <p>{t('source.full')}</p>
      <p>{t('source.terms')}</p>
      <p>{t('source.popNote')}</p>
      <p>{t('source.cycle')}</p>
      <section class="foot-privacy" aria-labelledby="foot-privacy">
        <h2 id="foot-privacy">{t('privacy.title')}</h2>
        <ul>
          <li>{t('privacy.location')}</li>
          <li>{t('privacy.storage')}</li>
          <li>{t('privacy.analytics')}</li>
        </ul>
      </section>
      <p>
        <a class="foot-link" href="#/licenses">
          {t('source.licenses')}
        </a>
      </p>
      <p>{t('app.copyright')}</p>
    </footer>
  );
}
