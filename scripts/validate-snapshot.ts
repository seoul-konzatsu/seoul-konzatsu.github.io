// 使い方: node scripts/validate-snapshot.ts <latest.json>
import { readFileSync } from 'node:fs';
import { validateSnapshot } from '../shared/validate.ts';

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/validate-snapshot.ts <latest.json>');
  process.exit(2);
}
const errors = validateSnapshot(JSON.parse(readFileSync(file, 'utf8')));
if (errors.length) {
  console.error(`形式エラー ${errors.length} 件:\n` + errors.slice(0, 30).join('\n'));
  process.exit(1);
}
console.log(`形式チェック OK: ${file}`);
