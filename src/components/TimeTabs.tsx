import { HOME_OFFSETS, MAP_OFFSETS, offsetTime, type Offset } from '../lib/data.ts';
import { fmtHour, fmtWhen } from '../lib/format.ts';
import { t } from '../i18n/index.ts';

/** ホームの時間切り替え（区切り線つきのセグメント）。地図で 2/12 時間後を選んだ時はそのタブも出して同期を保つ */
export function TimeTabs({ value, onChange }: { value: Offset; onChange: (v: Offset) => void }) {
  const opts = HOME_OFFSETS.includes(value) ? HOME_OFFSETS : [...HOME_OFFSETS, value].sort((a, b) => a - b);
  return (
    <div class="seg" role="tablist" aria-label={t('offset.aria')}>
      {opts.map((o) => (
        <button key={o} role="tab" aria-selected={value === o} class={value === o ? 'on' : ''} onClick={() => onChange(o)}>
          <span>{t(`offset.${o}`)}</span>
          {o > 0 && <small class="num">{fmtWhen(offsetTime(o))}</small>}
        </button>
      ))}
    </div>
  );
}

/** 地図の時間バー（雨雲レーダーのように時刻で表示） */
export function MapTimeBar({
  value,
  onChange,
  playing,
  onTogglePlay,
}: {
  value: Offset;
  onChange: (v: Offset) => void;
  playing: boolean;
  onTogglePlay: () => void;
}) {
  return (
    <div class="mtime">
      <button class="mtime-play" onClick={onTogglePlay} aria-label={playing ? t('map.stop') : t('map.play')}>
        {playing ? (
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14M17 5v14" stroke="currentColor" stroke-width="3.5" /></svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5Z" fill="currentColor" /></svg>
        )}
      </button>
      <div class="mtime-opts" role="tablist" aria-label={t('offset.aria')}>
        {MAP_OFFSETS.map((o) => (
          <button key={o} role="tab" aria-selected={value === o} aria-label={t(`offset.${o}`)} class={value === o ? 'on num' : 'num'} onClick={() => onChange(o)}>
            {o === 0 ? (
              t('time.now')
            ) : (
              <>
                {fmtWhen(offsetTime(o)) !== fmtHour(offsetTime(o)) && <small>{t('time.tomorrow')}</small>}
                {fmtHour(offsetTime(o))}
              </>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
