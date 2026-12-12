import { AREA_BY_CODE } from '../../shared/areas.ts';
import { deletePlace, hotelOf, placeLabel, usePlaces, type Place } from '../lib/places.ts';
import { toggleSaved, useSaved } from '../lib/saved.ts';
import { Header } from '../components/Header.tsx';
import { IconChevronRight, IconCopy, IconTrash } from '../components/Icons.tsx';
import { t } from '../i18n/index.ts';

export function MyView() {
  const places = usePlaces();
  const saved = useSaved();
  const hotel = hotelOf(places);
  const others = places.filter((p) => !p.hotel);

  function del(p: Place) {
    if (confirm(t('my.deleteConfirm', { name: placeLabel(p) }))) deletePlace(p.id);
  }

  return (
    <div class="page">
      <Header />
      <main class="main">
        <h1 class="page-title">{t('my.title')}</h1>

        <section class="sec">
          <h2 class="sec-title">{t('my.hotel')}</h2>
          {hotel ? (
            <ul class="rows">
              <PlaceRow p={hotel} onDelete={() => del(hotel)} />
            </ul>
          ) : (
            <a class="btn btn-ghost btn-s" href="#/my/naver?hotel=1">
              <IconCopy />
              {t('my.addHotel')}
            </a>
          )}
        </section>

        <section class="sec">
          <h2 class="sec-title">{t('my.places')}</h2>
          {others.length ? (
            <ul class="rows">
              {others.map((p) => (
                <PlaceRow key={p.id} p={p} onDelete={() => del(p)} />
              ))}
            </ul>
          ) : (
            <p class="empty">{t('my.empty')}</p>
          )}
          <a class="btn btn-ghost btn-s" href="#/my/naver">
            <IconCopy />
            {t('my.add')}
          </a>
        </section>

        <section class="sec">
          <h2 class="sec-title">{t('my.areas')}</h2>
          {saved.length ? (
            <ul class="rows">
              {saved
                .filter((c) => AREA_BY_CODE[c])
                .map((c) => (
                  <li key={c} class="row-wrap">
                    <a class="row" href={`#/a/${c}`}>
                      <span class="row-main">
                        <span class="row-name">{AREA_BY_CODE[c].short}</span>
                      </span>
                      <IconChevronRight />
                    </a>
                    <button class="icon-btn row-del" onClick={() => toggleSaved(c)} aria-label={`${AREA_BY_CODE[c].short}：${t('my.remove')}`}>
                      <IconTrash />
                    </button>
                  </li>
                ))}
            </ul>
          ) : (
            <p class="empty">{t('my.areasEmpty')}</p>
          )}
        </section>
        <p class="meta local-note">{t('my.localNote')}</p>
      </main>
    </div>
  );
}

function PlaceRow({ p, onDelete }: { p: Place; onDelete: () => void }) {
  const label = placeLabel(p);
  // 一覧の 2 行目: 韓国語（住所。古い手入力の行き先は名前）
  const ko = p.address || p.ko;
  const sub = label === ko ? '' : ko;
  return (
    <li class="row-wrap">
      <a class="row" href={`#/taxi/p/${p.id}`}>
        <span class="row-main">
          <span class="row-name" lang={label === p.ko || label === p.address ? 'ko' : undefined}>{label}</span>
          {sub && (
            <span class="row-hint" lang="ko">
              {sub}
            </span>
          )}
        </span>
        <span class="meta">{t('show.short')}</span>
        <IconChevronRight />
      </a>
      <button class="icon-btn row-del" onClick={onDelete} aria-label={`${label}：${t('my.delete')}`}>
        <IconTrash />
      </button>
    </li>
  );
}
