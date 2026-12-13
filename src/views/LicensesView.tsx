import raw from '../../public/licenses.txt?raw';
import { Header } from '../components/Header.tsx';
import { Footer } from '../components/Footer.tsx';
import { t } from '../i18n/index.ts';

// licenses.txt を区切り線で分ける: [0] 説明, [1] Unicode License V3, [2] Apache License 2.0
const parts = raw.split(/\n-{20,}\n/).map((s) => s.trim());

/** ライセンス・データ出典。原文は licenses.txt と同じもの（サイトの /licenses.txt も残す） */
export function LicensesView() {
  return (
    <div class="page">
      <Header />
      <main class="main lic">
        <h1 class="page-title">{t('lic.title')}</h1>
        <p>{t('lic.intro')}</p>

        <section class="sec">
          <h2 class="sec-title">{t('lic.crowd')}</h2>
          <p>{t('lic.crowdBody')}</p>
          <p class="meta">{t('source.full')}</p>
          <p class="meta">{t('source.terms')}</p>
        </section>

        <section class="sec">
          <h2 class="sec-title">{t('lic.map')}</h2>
          <p>{t('lic.mapBody')}</p>
          <p class="meta">
            <a class="foot-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
              © OpenStreetMap contributors
            </a>
            {' / OpenMapTiles / OpenFreeMap'}
          </p>
        </section>

        <section class="sec">
          <h2 class="sec-title">{t('lic.toilet')}</h2>
          <p>{t('lic.toiletBody')}</p>
          <ul class="lic-list">
            <li>{t('lic.toiletSeoul')}</li>
            <li>{t('lic.toiletMetro')}</li>
            <li>{t('lic.toiletStationNames')}</li>
            <li>{t('lic.toiletStationCoords')}</li>
          </ul>
        </section>

        <section class="sec">
          <h2 class="sec-title">{t('lic.sched')}</h2>
          <p>{t('lic.schedBody')}</p>
          <ul class="lic-list">
            <li>{t('lic.schedControls')}</li>
            <li>{t('lic.schedEvents')}</li>
            <li>{t('lic.schedAreas')}</li>
          </ul>
          <p class="meta">{t('lic.schedMt')}</p>
        </section>

        <section class="sec">
          <h2 class="sec-title">{t('lic.addr')}</h2>
          <p>{t('lic.addrBody')}</p>
          <ul class="lic-list">
            <li>{t('lic.unihan')}</li>
            <li>{t('lic.opencc')}</li>
            <li>{t('lic.dong')}</li>
          </ul>
        </section>

        <section class="sec">
          <h2 class="sec-title">{t('lic.texts')}</h2>
          <details>
            <summary>{t('lic.notice')}</summary>
            <pre>{parts[0]}</pre>
          </details>
          <details>
            <summary>Unicode License V3</summary>
            <pre>{parts[1]}</pre>
          </details>
          <details>
            <summary>Apache License 2.0（OpenCC）</summary>
            <pre>{parts[2]}</pre>
          </details>
        </section>

        <Footer />
      </main>
    </div>
  );
}
