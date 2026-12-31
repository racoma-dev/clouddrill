import { Database, Home, RotateCcw, TriangleAlert } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';

type Props = { children: ReactNode; resetKey?: string };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  componentDidUpdate(previous: Props) {
    // 別の画面へ移ったらエラー表示を解除する。
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert">
        <EmptyState
          headingLevel="h1"
          icon={TriangleAlert}
          title="画面を表示できませんでした"
          description="再読み込みしても直らない場合は、ホームへ戻るか、データ管理画面からバックアップを確認してください。"
          action={
            <>
              <Button variant="primary" onClick={() => window.location.reload()}>
                <RotateCcw aria-hidden className="size-4" />
                再読み込み
              </Button>
              <a href="#/" className={buttonStyles()}>
                <Home aria-hidden className="size-4" />
                ホームへ戻る
              </a>
              <a href="#/data" className={buttonStyles()}>
                <Database aria-hidden className="size-4" />
                バックアップ画面へ
              </a>
            </>
          }
        />
      </div>
    );
  }
}
