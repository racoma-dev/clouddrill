export function ScoreDisclaimer({ code }: { code: string }) {
  return (
    <ul className="max-w-[40em] list-disc pl-6 text-sm text-muted">
      <li>独自に作成した非公式の模擬試験です。AWS公式の問題や過去問ではありません。</li>
      <li>
        表示するのは CloudDrill
        独自評価の正答率です。公式の換算スコア（100〜1000点）ではなく、合否を予測・保証しません。
      </li>
      <li>
        公式の {code} は65問のうち50問を採点し、合格に必要な換算スコアは
        {code === 'CLF-C02' ? 700 : 720}
        です。CloudDrill はこの判定をしません。
      </li>
      <li>試験仕様は2026-12-29時点で公式試験ガイドを確認したものです。</li>
    </ul>
  );
}
