import { ArrowRight, Check } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { switchMode } from '@/app/learning';
import { usePreferences } from '@/app/preferences';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { StatusNotice } from '@/components/shared/status-notice';

const points = [
  ['無料で、登録もいりません', '名前やメールアドレスは入力しません。'],
  ['学習記録はこの端末の中だけ', 'ブラウザに保存し、外部へは送りません。'],
  ['問題と解説はすべて独自作成', '公式の問題や過去問は使っていません。'],
  ['回答した直後に理由がわかる', 'すべての選択肢に、正解と不正解の理由が付きます。'],
];

export default function WelcomePage() {
  const navigate = useNavigate();
  const onboarded = usePreferences((state) => state.onboarded);
  const completeOnboarding = usePreferences((state) => state.completeOnboarding);
  const [failed, setFailed] = useState(false);
  const demo = async () => {
    try {
      await switchMode('demo');
      navigate('/');
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
  };
  return (
    <>
      <header className="flex flex-col gap-4 border-b pb-8">
        <h1 className="text-2xl">AWS認定の学習を、この端末ひとつで。</h1>
        <p className="max-w-[40em] text-muted">
          CloudDrill は <span className="font-mono">CLF-C02</span> と{' '}
          <span className="font-mono">SAA-C03</span>{' '}
          の演習、模擬試験、弱点の確認ができる学習ワークベンチです。
        </p>
        <div className="flex flex-wrap gap-2">
          {onboarded ? (
            <Link to="/" className={buttonStyles({ variant: 'primary', size: 'lg' })}>
              学習を続ける
              <ArrowRight aria-hidden className="size-5" />
            </Link>
          ) : (
            <Link to="/start" className={buttonStyles({ variant: 'primary', size: 'lg' })}>
              学習を始める
              <ArrowRight aria-hidden className="size-5" />
            </Link>
          )}
          <Button size="lg" onClick={() => void demo()}>
            デモで試す
          </Button>
          {!onboarded && (
            <Button
              variant="ghost"
              size="lg"
              onClick={() => {
                completeOnboarding();
                navigate('/');
              }}
            >
              設定せずに使う
            </Button>
          )}
        </div>
        {failed && <StatusNotice tone="error" title="デモを開始できませんでした" live />}
      </header>
      <ul className="divide-y rounded-md border bg-surface">
        {points.map(([title, body]) => (
          <li key={title} className="flex gap-3 p-4">
            <Check aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
            <div>
              <h2 className="text-base">{title}</h2>
              <p className="text-sm text-muted">{body}</p>
            </div>
          </li>
        ))}
      </ul>
      <section className="max-w-[40em] text-sm text-muted">
        <h2 className="text-base text-fg">ご利用の前に</h2>
        <p>
          CloudDrill は個人の学習を目的とした非公式のツールで、Amazon Web Services, Inc.
          またはその関連会社と提携、後援、承認の関係はありません。AWS
          および関連する名称は、Amazon.com, Inc. またはその関連会社の商標です。
          正答率は学習の参考値で、公式試験の換算スコアや合否を予測・保証するものではありません。
        </p>
        <Link to="/help" className="inline-flex min-h-11 items-center text-accent underline">
          ヘルプ・出典・免責
        </Link>
      </section>
    </>
  );
}
