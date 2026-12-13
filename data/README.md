# data/

## metro-toilets.csv

ソウル交通公社「서울교통공사_역사공중화장실정보」（1〜8 号線の駅のトイレ）。

- 出典: ソウル・オープンデータ広場 OA-22501 https://data.seoul.go.kr/dataList/OA-22501/F/1/datasetView.do
- 提供: 서울교통공사（영업지원처）
- ファイル: 서울교통공사_역사공중화장실정보_20241127.csv（ページ上の修正日 2025-10-14、データ基準日はほぼ 2024-06-28）
- 取得日: 2026-12-12
- 利用許諾範囲: 이용허락범위 제한 없음
- 変更点: 文字コードを EUC-KR から UTF-8 に変えただけ（中身はそのまま。末尾の空行・断片 253 行も残している。読み込み時に飛ばす）

`scripts/collect-toilets.ts` が、ソウル市「서울시 공중화장실 위치정보」（OA-22586、Open API）と合わせて
サイトの `data/toilets.json` を作る（`.github/workflows/toilets.yml`、1 日 1 回）。
