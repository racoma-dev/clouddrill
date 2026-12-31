import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { initDemo, switchMode } from '@/app/learning';
import { usePreferences } from '@/app/preferences';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast-store';

export default function DemoPage() {
  const demo = usePreferences((state) => state.mode === 'demo');
  const navigate = useNavigate();
  // モードを切り替えると画面を作り直すため、結果はトーストで伝える。
  const run = async (action: () => Promise<void>, done: string) => {
    try {
      await action();
      toast({ title: done });
    } catch (error) {
      console.error(error);
      toast({ title: '操作できませんでした', tone: 'error' });
    }
  };
  return (
    <>
      <PageHeader
        title="デモモード"
        description="架空の学習データで画面を試せます。通常の学習記録は読み書きしません。"
      />
      <ul className="list-disc pl-6 text-sm">
        <li>表示する成績と履歴は、すべてサンプルです。</li>
        <li>デモ用の保存領域は、通常の記録と別にあります。</li>
        <li>監修済みの教材がない間は、サンプルは学習時間などに限られます。</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        {demo ? (
          <>
            <Button variant="primary" onClick={() => navigate('/')}>
              ダッシュボードを見る
            </Button>
            <Button onClick={() => void run(() => initDemo(true), 'デモデータを初期化しました')}>
              デモデータを初期化
            </Button>
            <Button
              onClick={() => void run(() => switchMode('personal'), '通常モードに戻りました')}
            >
              通常モードに戻る
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            onClick={() => void run(() => switchMode('demo'), 'デモモードを開始しました')}
          >
            デモを始める
          </Button>
        )}
      </div>
    </>
  );
}
