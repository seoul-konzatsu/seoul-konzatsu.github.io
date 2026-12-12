import { IconPhone } from './Icons.tsx';
import { t } from '../i18n/index.ts';

/**
 * 困ったときの電話。タップで発信（tel: リンク）。
 * 番号と案内文は公式の情報だけ（出典は docs/emergency-calls.md）。
 */
const CALLS = [
  { tel: '112', key: 'police' },
  { tel: '119', key: 'fire' },
  { tel: '1330', key: 'tourist' },
] as const;

export function EmergencyCalls() {
  return (
    <section class="calls" aria-labelledby="calls-title">
      <h2 id="calls-title" class="sec-title">{t('calls.title')}</h2>
      <ul>
        {CALLS.map((c) => (
          <li key={c.tel}>
            <a href={`tel:${c.tel}`}>
              <IconPhone />
              <span class="calls-name">
                {t(`calls.${c.key}`)}
                <span class="calls-note">{t(`calls.${c.key}Note`)}</span>
              </span>
              <span class="calls-num num">{c.tel}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
