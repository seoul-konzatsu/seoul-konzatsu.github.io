import { useEffect, useState } from 'preact/hooks';
import { castVote, getSummary, VOTE_MODE, VOTE_OPTIONS, type Choice, type VoteSummary } from '../lib/votes.ts';
import { t } from '../i18n/index.ts';

/** 現地レポート（1タップの体感）。公式データとは別枠で表示し、公式値の補正には使わない */
export function VoteBox({ code, name }: { code: string; name: string }) {
  const [sum, setSum] = useState<VoteSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setSum(null);
    getSummary(code)
      .then((s) => alive && setSum(s))
      .catch(() => alive && setErr(t('report.loadFailed')));
    return () => {
      alive = false;
    };
  }, [code]);

  async function vote(c: Choice) {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      setSum(await castVote(code, c));
    } catch {
      setErr(t('report.sendFailed'));
    } finally {
      setBusy(false);
    }
  }

  const total = sum ? sum.counts.reduce((a, b) => a + b, 0) : 0;

  return (
    <section class="block report">
      <div class="block-head">
        <h2>{t('report.title')}</h2>
        <span class="meta num">{t('report.count', { n: total })}</span>
      </div>
      <p class="report-q">{t('report.question', { name })}</p>
      <div class="report-btns">
        {VOTE_OPTIONS.map((v) => (
          <button key={v} class={sum?.mine === v ? 'report-btn on' : 'report-btn'} aria-pressed={sum?.mine === v} disabled={busy} onClick={() => vote(v)}>
            {t(`report.vote.${v}`)}
            <small class="num">{sum ? t('report.unit', { n: sum.counts[v] }) : '—'}</small>
          </button>
        ))}
      </div>
      <p class="note">
        {err ?? (total === 0 ? t('report.empty') : t('report.lead'))}
        <br />
        {t('report.note')}
        {VOTE_MODE === 'local' && <span class="tag">{t('report.demo')}</span>}
      </p>
    </section>
  );
}
