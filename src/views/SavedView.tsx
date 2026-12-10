import type { AppData } from '../app.tsx';
import type { Offset } from '../lib/data.ts';
import { useSaved } from '../lib/saved.ts';
import { AreaRow } from '../components/AreaRow.tsx';
import { t } from '../i18n/index.ts';

export function SavedView({ data, offset }: { data: AppData; offset: Offset }) {
  const saved = useSaved();
  return (
    <main class="home">
      <header class="top">
        <h1>{t('saved.title')}</h1>
        <p class="top-src">{t('saved.lead')}</p>
      </header>
      {saved.length ? (
        <ul class="rows">
          {saved.map((code) => (
            <AreaRow key={code} code={code} area={data.byCode.get(code)} offset={offset} />
          ))}
        </ul>
      ) : (
        <div class="saved-empty">
          <p>{t('saved.empty')}</p>
          <small>{t('saved.emptyNote')}</small>
          <a class="btn btn-primary" href="#/">
            {t('saved.find')}
          </a>
        </div>
      )}
    </main>
  );
}
