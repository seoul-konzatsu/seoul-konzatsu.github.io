import { useLayoutEffect, useRef } from 'preact/hooks';
import { getPlaces } from '../lib/places.ts';
import { useCopy, useWakeLock } from '../lib/device.ts';
import { euro } from '../lib/josa.ts';
import { goBack } from '../lib/nav.ts';
import { NotFound } from './DetailView.tsx';
import { IconClose, IconCopy } from '../components/Icons.tsx';
import { t } from '../i18n/index.ts';

interface Card {
  /** 大きく出す韓国語 */
  big: string;
  /** コピーする文字列 */
  copy: string;
  /** 小さい 1 行（「〇〇로 가 주세요.」など） */
  say: string;
  /** 日本語の補足（場所名・マイ行き先の名前） */
  ja?: string;
}

/** 「韓国語で見せる」はマイ行き先（NAVER Map から変換した住所）だけで使う */
export function TaxiView({ placeId }: { placeId: string }) {
  let card: Card | null = null;
  const p = getPlaces().find((x) => x.id === placeId);
  if (p) {
    const label = p.nameJa || p.memo || undefined;
    // 以前の手入力で住所の無い行き先（保存済みデータとの互換）は名前を出す
    card = p.address
      ? { big: p.address, copy: p.address, say: t('taxi.goAddress'), ja: label }
      : { big: p.ko, copy: p.ko, say: goTo(p.ko), ja: label };
  }
  if (!card) return <NotFound msg={t('taxi.notFound')} />;
  return <ShowCard card={card} />;
}

/** 以前の手入力の行き先用:「{名前}으로/로 가 주세요.」 助詞が決められない名前は「{名前}까지 가 주세요.」 */
function goTo(name: string) {
  const josa = euro(name);
  return josa ? `${name}${josa} 가 주세요.` : `${name}까지 가 주세요.`;
}

/** ヘッダー・タブバーのない全画面表示。韓国語は画面に収まる最大の大きさに自動調整 */
function ShowCard({ card }: { card: Card }) {
  const wake = useWakeLock();
  const [msg, copy] = useCopy();
  const box = useRef<HTMLDivElement>(null);
  const txt = useRef<HTMLParagraphElement>(null);
  useFitText(box, txt, card.big);

  return (
    <div class="show">
      <h1 class="sr">{t('show.title')}</h1>
      <button class="show-close" onClick={goBack} aria-label={t('show.close')}>
        <IconClose size={28} />
      </button>
      <div class="show-box" ref={box}>
        <p class="show-big" lang="ko" ref={txt}>
          {/* 語（空白区切り）の途中では折り返さない（「1-1」などの番地が割れないように） */}
          {card.big.split(' ').map((w, i) => (
            <>
              {i > 0 && ' '}
              <span class="nw">{w}</span>
            </>
          ))}
        </p>
      </div>
      <p class="show-say" lang="ko">
        {card.say}
      </p>
      <div class="show-foot">
        {card.ja && <p class="show-ja">{card.ja}</p>}
        <button class="btn btn-ghost btn-s" onClick={() => copy(card.copy, t('detail.copied'), t('detail.copyFailed'))}>
          <IconCopy />
          {t('show.copy')}
        </button>
        <p class="toast" role="status" aria-live="polite">
          {msg ?? ''}
        </p>
        <p class={wake === 'on' ? 'wake on' : 'wake'} role="status">
          {wake === 'on' ? t('taxi.wakeOn') : wake === 'unsupported' ? t('taxi.wakeOff') : wake === 'failed' ? t('taxi.wakeFailed') : ''}
        </p>
      </div>
    </div>
  );
}

/**
 * 文字を枠に収まる最大サイズにする（二分探索）。単語の途中では折り返さない（keep-all）ので、
 * 1 語が枠の幅を超えず、全体が枠の高さを超えない大きさを探す。画面回転・リサイズで計算し直す。
 */
function useFitText(box: { current: HTMLElement | null }, el: { current: HTMLElement | null }, text: string) {
  useLayoutEffect(() => {
    const fit = () => {
      const b = box.current;
      const e = el.current;
      if (!b || !e) return;
      let lo = 20;
      let hi = 160;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        e.style.fontSize = `${mid}px`;
        if (e.scrollWidth <= b.clientWidth && e.offsetHeight <= b.clientHeight) lo = mid;
        else hi = mid;
      }
      e.style.fontSize = `${lo}px`;
    };
    fit();
    document.fonts?.ready.then(fit).catch(() => {});
    const ro = new ResizeObserver(fit);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [text]);
}
