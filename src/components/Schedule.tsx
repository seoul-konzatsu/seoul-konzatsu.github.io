import { useState } from 'preact/hooks';
import { CATEGORY_JA, controlLabels } from '../../shared/events.ts';
import { fmtControlTime, fmtPeriod, scheduleOf, useEvents } from '../lib/events.ts';
import { IconExternal } from './Icons.tsx';
import { t } from '../i18n/index.ts';

/** 最初に見せるイベントの数（残りは「すべて表示」） */
const FIRST = 5;

/**
 * 詳細画面の「このエリアの予定」。交通規制・集会（ソウル市の突発情報）と、イベント（ソウル市の文化行事情報）。
 * どちらもこの場所の公式の領域の中にあるものだけ。集会の中身は分類も推測もせず、データの文をそのまま出す。
 */
export function Schedule({ code, now }: { code: string; now: number }) {
  const d = useEvents();
  const [all, setAll] = useState(false);

  let body;
  if (d === null) body = <p class="meta">{t('sched.loading')}</p>;
  else if (d === 'error') body = <p class="meta">{t('sched.failed')}</p>;
  else {
    const { controls, events } = scheduleOf(d, code, now);
    const none = (controls?.length ?? 0) === 0 && (events?.length ?? 0) === 0;
    const shown = events && (all ? events : events.slice(0, FIRST));
    body = (
      <>
        {none && <p class="sched-none">{t('sched.none')}</p>}
        {controls === null && <p class="meta">{t('sched.controlsStale')}</p>}
        {controls && controls.length > 0 && (
          <div class="sched-block">
            <h3>{t('sched.controls')}</h3>
            <ul class="ctl-list">
              {controls.map((c, i) => (
                <li key={i}>
                  <p class="ctl-time num">{fmtControlTime(c, now)}</p>
                  {controlLabels(c.ko).length > 0 && (
                    <p class="ctl-tags">
                      {controlLabels(c.ko).map((l) => (
                        <span key={l} class="ctl-tag">
                          {l}
                        </span>
                      ))}
                    </p>
                  )}
                  <p class="ctl-ko" lang="ko">
                    {c.ko}
                  </p>
                  {c.ja && (
                    <p class="ctl-ja">
                      {c.ja}
                      <small class="ev-mt">{t('sched.mt')}</small>
                    </p>
                  )}
                  {c.en && (
                    <p class="ctl-en" lang="en">
                      {c.en}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {events === null && <p class="meta">{t('sched.eventsStale')}</p>}
        {shown && shown.length > 0 && (
          <div class="sched-block">
            <h3>{t('sched.events')}</h3>
            <ul class="ev-list">
              {shown.map((e, i) => (
                <li key={i}>
                  <a href={e.url} target="_blank" rel="noopener noreferrer">
                    <span class="ev-name">
                      <span lang="ko">{e.t}</span>
                      {e.ja && (
                        <>
                          （<span lang="ja">{e.ja}</span>）<small class="ev-mt">{t('sched.mt')}</small>
                        </>
                      )}
                    </span>
                    <span class="ev-meta meta">
                      <span class="num">{fmtPeriod(e, now) ?? t('sched.permanent')}</span>
                      {e.free !== undefined && <span>{e.free ? t('sched.free') : t('sched.paid')}</span>}
                      {e.cat && <span lang={CATEGORY_JA[e.cat] ? 'ja' : 'ko'}>{CATEGORY_JA[e.cat] ?? e.cat}</span>}
                    </span>
                    <IconExternal />
                    <span class="sr">（{t('detail.external')}）</span>
                  </a>
                </li>
              ))}
            </ul>
            {events && events.length > FIRST && !all && (
              <button type="button" class="btn btn-text btn-s" onClick={() => setAll(true)}>
                {t('sched.more', { n: events.length })}
              </button>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <section class="sec sched" aria-labelledby="sched-title">
      <h2 id="sched-title" class="sec-title">
        {t('sched.title')}
      </h2>
      {body}
      <p class="meta">{t('sched.note')}</p>
    </section>
  );
}
