import { StatusNotice } from '@/components/shared/status-notice';

export function PreviewNotice() {
  return (
    <StatusNotice tone="warning" title="技術監修前プレビュー">
      AWSの技術監修が済んでいない教材です。内容に誤りが含まれる可能性があります。回答は学習記録、成績、復習予定に反映されません。
    </StatusNotice>
  );
}
