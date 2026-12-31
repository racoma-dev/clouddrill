import { SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';

export default function NotFoundPage() {
  return (
    <EmptyState
      headingLevel="h1"
      icon={SearchX}
      title="ページが見つかりません"
      description="URLが変わったか、削除された可能性があります。"
      action={
        <Link to="/" className={buttonStyles({ variant: 'primary' })}>
          ダッシュボードへ戻る
        </Link>
      }
    />
  );
}
