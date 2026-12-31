# 教材カバレッジ（QUESTION_COVERAGE）

最終確認日: 2026-12-29
集計元: `pnpm report:content`（`scripts/report-content.ts`）の実測出力および `content/` 全 JSON のレビュー状態集計
対象資格: CLF-C02（AWS Certified Cloud Practitioner）・SAA-C03（AWS Certified Solutions Architect – Associate）
状態の正本: `docs/CONTENT_REVIEW.md` / レビュー記録: `docs/CONTENT_REVIEW_LOG.md`

## 1. 全体サマリー

- **全 601 教材 / 601 件が `verified`（100%）**
- `draft`: 0 / `reviewed`: 0 / `needs_revision`: 0 / `archived`: 0 / 未検証: 0 / 修正待ち: 0
- `verified` は一次レビューと独立技術監修に合格し、出典・スキーマ検証を完了した完成教材のみを指す。
- `lastVerifiedAt`: 最終 6 件は `2026-12-29T17:37:00+09:00`、その他 595 件は `2026-12-29T17:30:00+09:00`。

### 教材種別カバー率（重複なしの実ファイル件数）

| 教材種別 | 作成済み | 確認済み（`verified`） | 未検証 | 修正待ち | カバー率 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 問題（CLF-C02 150 + SAA-C03 200） | 350 | 350 | 0 | 0 | 100% |
| サービス図鑑（CLF/SAA 共通） | 94 | 94 | 0 | 0 | 100% |
| サービス比較（CLF/SAA 共通） | 25 | 25 | 0 | 0 | 100% |
| 単語カード（CLF 50 + SAA 50） | 100 | 100 | 0 | 0 | 100% |
| ミニレッスン（CLF 10 + SAA 10） | 20 | 20 | 0 | 0 | 100% |
| 構成図問題（SAA-C03 12、うち 3 件は CLF-C02 にも表示） | 12 | 12 | 0 | 0 | 100% |
| **合計（重複なし）** | **601** | **601** | **0** | **0** | **100%** |

> 注: サービス図鑑・サービス比較は両資格で共有し、構成図問題 3 件（`diag-002`・`diag-003`・`diag-008`）は CLF-C02 と SAA-C03 の両方のスコープに含まれる。下記の資格別表は `pnpm report:content` のスコープ別集計であり、共有教材を各資格に含めて表示するため、資格別の行を単純合算すると重複が生じる。

## 2. CLF-C02（AWS Certified Cloud Practitioner）

### 教材種別

| 区分 | 作成済み | 確認済み | 未検証 | 下書き | 一次レビュー済み | 修正待ち | アーカイブ | カバー率 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 問題 | 150 | 150 | 0 | 0 | 0 | 0 | 0 | 100% |
| サービス図鑑 | 94 | 94 | 0 | 0 | 0 | 0 | 0 | 100% |
| サービス比較 | 25 | 25 | 0 | 0 | 0 | 0 | 0 | 100% |
| 単語カード | 50 | 50 | 0 | 0 | 0 | 0 | 0 | 100% |
| ミニレッスン | 10 | 10 | 0 | 0 | 0 | 0 | 0 | 100% |
| 構成図問題 | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 100% |

### 分野別の問題

| 分野 | 公式配分 | 作成済み | 確認済み | 未検証 | 修正待ち | カバー率 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| D1 クラウドのコンセプト | 24% | 36 | 36 | 0 | 0 | 100% |
| D2 セキュリティとコンプライアンス | 30% | 45 | 45 | 0 | 0 | 100% |
| D3 クラウドテクノロジーとサービス | 34% | 51 | 51 | 0 | 0 | 100% |
| D4 請求・料金・サポート | 12% | 18 | 18 | 0 | 0 | 100% |
| **合計** | **100%** | **150** | **150** | **0** | **0** | **100%** |

### 難易度別・出題形式別の問題

| 区分 | 作成済み | 確認済み | 未検証 | 修正待ち | カバー率 |
| --- | ---: | ---: | ---: | ---: | ---: |
| beginner | 67 | 67 | 0 | 0 | 100% |
| standard | 60 | 60 | 0 | 0 | 100% |
| applied | 23 | 23 | 0 | 0 | 100% |
| practical | 0 | 0 | 0 | 0 | — |
| 単一選択 | 120 | 120 | 0 | 0 | 100% |
| 複数選択 | 30 | 30 | 0 | 0 | 100% |

## 3. SAA-C03（AWS Certified Solutions Architect – Associate）

### 教材種別

| 区分 | 作成済み | 確認済み | 未検証 | 下書き | 一次レビュー済み | 修正待ち | アーカイブ | カバー率 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 問題 | 200 | 200 | 0 | 0 | 0 | 0 | 0 | 100% |
| サービス図鑑 | 94 | 94 | 0 | 0 | 0 | 0 | 0 | 100% |
| サービス比較 | 25 | 25 | 0 | 0 | 0 | 0 | 0 | 100% |
| 単語カード | 50 | 50 | 0 | 0 | 0 | 0 | 0 | 100% |
| ミニレッスン | 10 | 10 | 0 | 0 | 0 | 0 | 0 | 100% |
| 構成図問題 | 12 | 12 | 0 | 0 | 0 | 0 | 0 | 100% |

### 分野別の問題

| 分野 | 公式配分 | 作成済み | 確認済み | 未検証 | 修正待ち | カバー率 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| D1 セキュアなアーキテクチャの設計 | 30% | 60 | 60 | 0 | 0 | 100% |
| D2 レジリエントなアーキテクチャの設計 | 26% | 52 | 52 | 0 | 0 | 100% |
| D3 高パフォーマンスなアーキテクチャの設計 | 24% | 48 | 48 | 0 | 0 | 100% |
| D4 コストを最適化したアーキテクチャの設計 | 20% | 40 | 40 | 0 | 0 | 100% |
| **合計** | **100%** | **200** | **200** | **0** | **0** | **100%** |

### 難易度別・出題形式別の問題

| 区分 | 作成済み | 確認済み | 未検証 | 修正待ち | カバー率 |
| --- | ---: | ---: | ---: | ---: | ---: |
| beginner | 0 | 0 | 0 | 0 | — |
| standard | 91 | 91 | 0 | 0 | 100% |
| applied | 79 | 79 | 0 | 0 | 100% |
| practical | 30 | 30 | 0 | 0 | 100% |
| 単一選択 | 160 | 160 | 0 | 0 | 100% |
| 複数選択 | 40 | 40 | 0 | 0 | 100% |

## 4. 主要公式資料（出典の基準）

教材の事実・仕様・試験範囲は、`docs/CONTENT_GUIDELINES.md` の出典優先順位（S1: AWS 公式 Exam Guide・認定資格ページ、S2: AWS 公式ドキュメント・Well-Architected・ホワイトペーパー・料金ページ等）に基づいて作成・レビューされている。`content/` 配下の教材には 360 件の一意な出典 URL が記録されている。

### 試験仕様（S1）

- CLF-C02 認定資格ページ: https://aws.amazon.com/certification/certified-cloud-practitioner/
- CLF-C02 Exam Guide PDF: https://d1.awsstatic.com/training-and-certification/docs-cloud-practitioner/AWS-Certified-Cloud-Practitioner_Exam-Guide.pdf
- SAA-C03 認定資格ページ: https://aws.amazon.com/certification/certified-solutions-architect-associate/
- SAA-C03 Exam Guide PDF: https://d1.awsstatic.com/training-and-certification/docs-solutions-architect-associate/AWS-Certified-Solutions-Architect-Associate_Exam-Guide.pdf

### 主な技術・ベストプラクティス資料（S2）

- AWS 公式ドキュメント（`https://docs.aws.amazon.com/`）: Amazon S3、Amazon EC2、Amazon VPC、Amazon RDS、Amazon DynamoDB、AWS IAM、Amazon CloudFront、Elastic Load Balancing、AWS Backup、AWS KMS、Amazon EBS、Amazon EFS、AWS Lambda、Amazon SQS、Amazon SNS、Amazon EventBridge、AWS CloudTrail、AWS Config、AWS Organizations、Amazon Route 53 等
- AWS Well-Architected Framework（`https://docs.aws.amazon.com/wellarchitected/latest/`）
- AWS ホワイトペーパー（`https://docs.aws.amazon.com/whitepapers/latest/`）
- AWS 共有責任モデル（`https://aws.amazon.com/compliance/shared-responsibility-model/`）
- AWS 料金ページ・サポートプラン・各サービスの料金モデル（`https://aws.amazon.com/` 配下の公式ページ）

## 5. 既知の注意事項

- 難易度分布の警告（既存コンテンツ由来・本カバレッジ集計時点でも継続）:
  - `clf-c02: Difficulty imbalance: practical 0/150`
  - `saa-c03: Difficulty imbalance: beginner 0/200`
- 上記は `pnpm validate:content` の警告であり、エラーではない。教材の検証状態（`verified`）やカバレッジには影響しない。
- 本アプリの正答率・独自評価は公式換算スコア（CLF-C02 700/1000、SAA-C03 720/1000）とは別物であり、合格を保証しない。
