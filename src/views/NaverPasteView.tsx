// NAVER Map（日本語版）の「共有」テキストを貼り付けて、韓国語の地番住所に直す画面。
// 変換は端末の中だけ（shared/naver-addr.ts）。貼り付けた内容も結果もどこにも送らない。
import { useMemo, useRef, useState } from 'preact/hooks';
import { convertShared, type FailReason } from '../../shared/naver-addr.ts';
import { savePlace } from '../lib/places.ts';
import { replaceTo, goBack } from '../lib/nav.ts';
import { Header } from '../components/Header.tsx';
import { IconCopy } from '../components/Icons.tsx';
import { t, type MsgKey } from '../i18n/index.ts';

const REASON: Record<FailReason, MsgKey> = {
  empty: 'paste.why.empty',
  noAddress: 'paste.why.noAddress',
  notSeoul: 'paste.why.notSeoul',
  roadName: 'paste.why.roadName',
  gu: 'paste.why.notFound',
  dong: 'paste.why.notFound',
  guMany: 'paste.why.many',
  dongMany: 'paste.why.many',
  format: 'paste.why.format',
};

export function NaverPasteView({ hotel: hotelDefault = false }: { hotel?: boolean }) {
  const [text, setText] = useState('');
  const [manual, setManual] = useState(false);
  const [clipMsg, setClipMsg] = useState<string | null>(null);
  const [hotel, setHotel] = useState(hotelDefault);
  const [err, setErr] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const r = useMemo(() => (text.trim() ? convertShared(text) : null), [text]);

  async function readClipboard() {
    setClipMsg(null);
    try {
      if (!navigator.clipboard?.readText) throw new Error('unsupported');
      const v = await navigator.clipboard.readText();
      if (!v.trim()) throw new Error('empty');
      setText(v.slice(0, 1000));
    } catch {
      // 読めない（許可されない・未対応・空）ときは手で貼る欄を出す
      setManual(true);
      setClipMsg(t('paste.clipFailed'));
      setTimeout(() => area.current?.focus(), 0);
    }
  }

  function save() {
    if (!r?.ok) return;
    const p = savePlace({ ko: '', address: r.address, landmark: '', memo: '', nameJa: r.nameJa, link: r.link, hotel });
    if (!p) return setErr(t('form.saveFailed'));
    replaceTo(`#/taxi/p/${p.id}`);
  }

  return (
    <div class="page">
      <Header />
      <main class="main">
        <h1 class="page-title">{hotelDefault ? t('paste.titleHotel') : t('paste.title')}</h1>

        <section class="sec">
          <h2 class="sec-title">{t('paste.howTitle')}</h2>
          <ol class="steps">
            <li>{t('paste.step1')}</li>
            <li>{t('paste.step2')}</li>
            <li>{t('paste.step3')}</li>
          </ol>
        </section>

        <div class="btn-col">
          <button class="btn btn-primary" type="button" onClick={readClipboard}>
            <IconCopy />
            {t('paste.read')}
          </button>
          {!manual && (
            <button class="btn btn-text" type="button" onClick={() => setManual(true)}>
              {t('paste.manual')}
            </button>
          )}
        </div>
        {clipMsg && (
          <p class="meta" role="status">
            {clipMsg}
          </p>
        )}

        {manual && (
          <label class="field">
            <span class="field-label">{t('paste.areaLabel')}</span>
            <textarea
              ref={area}
              rows={5}
              maxLength={1000}
              value={text}
              placeholder={'[NAVER マップ]\nミソン屋\nソウル特別市 中区 明洞一街 54-6\nhttps://naver.me/…'}
              onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
            />
          </label>
        )}

        {r && (
          <section class="sec" aria-live="polite">
            <h2 class="sec-title">{t('paste.result')}</h2>
            {r.ok ? (
              <div class="card paste-ok">
                <p class="paste-ko" lang="ko">
                  {r.address}
                </p>
                {r.nameJa && <p class="meta">{r.nameJa}</p>}
                <p class="meta">
                  {t('paste.from')}
                  {r.addressJa}
                </p>
              </div>
            ) : (
              <div class="card paste-ng" role="alert">
                <p class="paste-ng-title">{t('paste.failed')}</p>
                <p class="meta">{t(REASON[r.reason])}</p>
              </div>
            )}
          </section>
        )}

        {r?.ok && (
          <div class="form">
            <p class="meta">{t('paste.checkNote')}</p>
            <label class="check">
              <input type="checkbox" checked={hotel} onChange={(e) => setHotel((e.target as HTMLInputElement).checked)} />
              <span>{t('form.hotel')}</span>
            </label>
            {err && (
              <p class="error" role="alert">
                {err}
              </p>
            )}
            <p class="meta">{t('my.localNote')}</p>
            <button class="btn btn-primary" type="button" onClick={save}>
              {t('paste.save')}
            </button>
          </div>
        )}
        <p class="meta local-note">{t('paste.localNote')}</p>
        <p class="meta">
          <a class="foot-link" href="./licenses.txt">
            {t('source.licenses')}
          </a>
        </p>
        <button class="btn btn-text btn-wide" type="button" onClick={goBack}>
          {t('form.cancel')}
        </button>
      </main>
    </div>
  );
}
