import {
  Bookmark,
  BookOpen,
  Layers,
  NotebookPen,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast-store';
import { learningTransaction } from '@/repositories/database';
import { rowSchemas } from '@/schemas/database';
import type { LearningContext } from '@/types/context';
import type { DatabaseRows } from '@/types/learning';
import { setBookmark } from '@/features/quiz/content';
import { formatDateTime } from '@/features/quiz/format';
import { loadReviewData, type ReviewData } from './data';
import {
  readFlashcardFavorites,
  readServiceBookmarks,
  writeFlashcardFavorites,
  writeServiceBookmarks,
} from './extras';
import { startPracticeNow } from './session';

export default function BookmarksPage() {
  const { context, data, error, reload } = useLearningData(loadReviewData);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return (
    <BookmarksView
      key={`${context.mode}:${context.examId}`}
      context={context}
      data={data}
    />
  );
}

function BookmarksView({ context, data }: { context: LearningContext; data: ReviewData }) {
  const navigate = useNavigate();
  const { content, rows } = data;
  const [bookmarks, setBookmarks] = useState<DatabaseRows['bookmarks'][]>(() => rows.bookmarks);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [favoriteCards, setFavoriteCards] = useState(() => readFlashcardFavorites(context));
  const [serviceIds, setServiceIds] = useState(() => readServiceBookmarks(context));
  const [serviceToAdd, setServiceToAdd] = useState('');
  const [busy, setBusy] = useState(false);

  const questionMap = new Map(content.verified.questions.map((question) => [question.id, question]));
  const cardMap = new Map(
    content.all.flashcards
      .filter((card) => card.reviewStatus !== 'archived' && card.reviewStatus !== 'needs_revision')
      .map((card) => [card.id, card]),
  );
  const serviceMap = new Map(
    content.all.services
      .filter((service) => service.reviewStatus !== 'archived' && service.reviewStatus !== 'needs_revision')
      .map((service) => [service.id, service]),
  );
  const bookmarkQuestions = bookmarks
    .map((row) => ({ row, question: questionMap.get(row.questionId) }))
    .filter((item) => !!item.question);
  const missingBookmarks = bookmarks.filter((row) => !questionMap.has(row.questionId));
  const extraServices = serviceIds
    .map((id) => ({ id, service: serviceMap.get(id) }))
    .filter((item) => !!item.service);
  const availableServices = [...serviceMap.values()].filter((service) => !serviceIds.includes(service.id));
  const cards = favoriteCards
    .map((id) => ({ id, card: cardMap.get(id) }))
    .filter((item) => !!item.card);
  const markdownNotes = rows.notes.filter((note) => questionMap.has(note.questionId));
  const allEmpty =
    bookmarkQuestions.length === 0 &&
    missingBookmarks.length === 0 &&
    extraServices.length === 0 &&
    cards.length === 0;

  const removeBookmark = async (questionId: string) => {
    try {
      await setBookmark(context, questionId, false);
      setBookmarks((current) => current.filter((row) => row.questionId !== questionId));
      toast({ title: 'ブックマークを解除しました' });
    } catch (error) {
      console.error(error);
      toast({ title: '解除できませんでした', tone: 'error' });
    }
  };

  const startEditNote = (row: DatabaseRows['bookmarks']) => {
    setEditingId(row.id);
    setNoteDraft(row.note ?? '');
  };

  const saveBookmarkNote = async (row: DatabaseRows['bookmarks']) => {
    try {
      await learningTransaction(context, 'rw', ['bookmarks'], async (db) => {
        const current = await db.rows('bookmarks').get(row.id);
        if (!current) return;
        const next: DatabaseRows['bookmarks'] = { ...current };
        if (noteDraft.trim()) next.note = noteDraft.trim();
        else delete next.note;
        await db.rows('bookmarks').put(rowSchemas.bookmarks.parse(next));
      });
      const trimmed = noteDraft.trim();
      setBookmarks((current) =>
        current.map((item) => {
          if (item.id !== row.id) return item;
          const next = { ...item };
          if (trimmed) next.note = trimmed;
          else delete next.note;
          return next;
        }),
      );
      setEditingId(null);
      toast({ title: 'メモを保存しました' });
    } catch (error) {
      console.error(error);
      toast({ title: 'メモを保存できませんでした', tone: 'error' });
    }
  };

  const practice = async (questions: typeof bookmarkQuestions) => {
    if (!questions.length) return;
    setBusy(true);
    try {
      await startPracticeNow(
        context,
        questions.map((item) => item.question!),
        { title: 'ブックマークした問題の演習' },
      );
      navigate('/practice/session');
    } catch (error) {
      console.error(error);
      toast({ title: '演習を開始できませんでした', tone: 'error' });
      setBusy(false);
    }
  };

  const removeFavoriteCard = (id: string) => {
    const next = favoriteCards.filter((value) => value !== id);
    if (!writeFlashcardFavorites(context, next)) {
      toast({ title: 'お気に入りを更新できませんでした', tone: 'error' });
      return;
    }
    setFavoriteCards(next);
    toast({ title: '単語カードのお気に入りを解除しました' });
  };

  const addService = () => {
    if (!serviceToAdd) return;
    const next = [...new Set([...serviceIds, serviceToAdd])];
    if (!writeServiceBookmarks(context, next)) {
      toast({ title: 'ブックマークを保存できませんでした', tone: 'error' });
      return;
    }
    setServiceIds(next);
    setServiceToAdd('');
    toast({ title: 'サービスをブックマークしました' });
  };

  const removeService = (id: string) => {
    const next = serviceIds.filter((value) => value !== id);
    if (!writeServiceBookmarks(context, next)) {
      toast({ title: 'ブックマークを更新できませんでした', tone: 'error' });
      return;
    }
    setServiceIds(next);
    toast({ title: 'サービスのブックマークを解除しました' });
  };

  return (
    <>
      <PageHeader
        title="ブックマーク"
        description="あとで見返したい問題・単語カード・AWSサービスをまとめて確認します。"
        meta={<span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>}
        actions={
          bookmarkQuestions.length > 0 ? (
            <Button variant="primary" loading={busy} onClick={() => void practice(bookmarkQuestions)}>
              <Play aria-hidden className="size-4" />
              ブックマークした問題を演習（{bookmarkQuestions.length}問）
            </Button>
          ) : undefined
        }
      />

      {allEmpty && (
        <EmptyState
          icon={Bookmark}
          title="ブックマークはまだありません"
          description="演習中に B キーまたは「ブックマーク」ボタンで問題を保存できます。単語カードは F キーでお気に入りに追加でき、下のフォームからサービスも追加できます。"
          action={
            <Link to="/practice" className={buttonStyles({ variant: 'primary' })}>
              問題演習へ
            </Link>
          }
        />
      )}

      <Panel title="問題のブックマーク" bodyClassName="p-0 sm:p-0">
        {bookmarks.length === 0 ? (
          <p className="p-4 text-sm text-muted sm:p-6">
            問題のブックマークはありません。演習中の「ブックマーク」または B キーで追加できます。
          </p>
        ) : (
          <ul className="divide-y">
            {bookmarks.map((row) => {
              const question = questionMap.get(row.questionId);
              return (
                <li key={row.id} className="flex flex-col gap-3 p-4 sm:p-6">
                  {question ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="accent">
                          <Bookmark aria-hidden className="size-4" />
                          保存済み
                        </Badge>
                        <Badge tone="neutral">
                          {content.exam.domains.find((domain) => domain.id === question.domain)?.shortName ?? question.domain}
                        </Badge>
                        <span className="text-xs text-muted">{formatDateTime(row.createdAt)} に保存</span>
                      </div>
                      <Link
                        to={`/questions/${question.id}`}
                        className="inline-flex min-h-11 items-center text-base font-semibold text-accent underline-offset-2 hover:underline"
                      >
                        {question.question}
                      </Link>
                      {row.note && editingId !== row.id && (
                        <p className="max-w-[40em] whitespace-pre-wrap rounded-sm bg-subtle px-3 py-2 text-sm">{row.note}</p>
                      )}
                      {editingId === row.id ? (
                        <div className="flex max-w-[40em] flex-col gap-2">
                          <Field label="ブックマークのメモ">
                            {(control) => (
                              <Textarea
                                {...control}
                                value={noteDraft}
                                onChange={(event) => setNoteDraft(event.target.value)}
                              />
                            )}
                          </Field>
                          <div className="flex flex-wrap gap-2">
                            <Button variant="primary" onClick={() => void saveBookmarkNote(row)}>
                              保存
                            </Button>
                            <Button onClick={() => setEditingId(null)}>キャンセル</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button onClick={() => startEditNote(row)}>
                            <NotebookPen aria-hidden className="size-4" />
                            {row.note ? 'メモを編集' : 'メモを追加'}
                          </Button>
                          <Button loading={busy} onClick={() => void practice([{ row, question }])}>
                            <Play aria-hidden className="size-4" />
                            この問題を解く
                          </Button>
                          <Link to={`/questions/${question.id}`} className={buttonStyles()}>
                            問題の詳細
                          </Link>
                          <Button variant="danger" onClick={() => void removeBookmark(row.questionId)}>
                            <Trash2 aria-hidden className="size-4" />
                            解除
                          </Button>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <StatusNotice
                        tone="warning"
                        title="この教材は現在利用できません（アーカイブ）"
                      >
                        問題ID: <span className="font-mono">{row.questionId}</span>。教材の更新で参照先が変わった可能性があります。解除して整理できます。
                      </StatusNotice>
                      <div>
                        <Button variant="danger" onClick={() => void removeBookmark(row.questionId)}>
                          <Trash2 aria-hidden className="size-4" />
                          解除
                        </Button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="単語カードのお気に入り">
        {cards.length === 0 ? (
          <p className="text-sm text-muted">
            お気に入りの単語カードはありません。単語カード画面で F キーを押すと追加できます。
          </p>
        ) : (
          <ul className="divide-y">
            {cards.map(({ id, card }) => {
              if (!card) return null;
              return (
                <li key={id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">
                      <Layers aria-hidden className="size-4" />
                      単語カード
                    </Badge>
                    {card.reviewStatus !== 'verified' && <Badge tone="warning">技術監修前</Badge>}
                  </div>
                  <p className="text-sm font-semibold">{card.front}</p>
                  <p className="max-w-[40em] text-sm text-muted">{card.back}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" size="sm" onClick={() => removeFavoriteCard(id)}>
                      <Trash2 aria-hidden className="size-4" />
                      お気に入りを解除
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Link to="/flashcards" className={buttonStyles({ className: 'mt-4' })}>
          <Layers aria-hidden className="size-4" />
          単語カードを開く
        </Link>
      </Panel>

      <Panel title="AWSサービスのブックマーク">
        <p className="text-sm text-muted">
          サービス図鑑のサービスをここに保存できます。追加したサービスはこの端末に保存されます。
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Field label="サービスを追加">
              {(control) => (
                <Select value={serviceToAdd} onValueChange={setServiceToAdd}>
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue placeholder="サービスを選ぶ" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableServices.map((service) => (
                      <SelectItem key={service.id} value={service.id}>
                        {service.shortName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          </div>
          <Button variant="primary" disabled={!serviceToAdd} onClick={addService}>
            <Plus aria-hidden className="size-4" />
            追加
          </Button>
        </div>
        {availableServices.length === 0 && (
          <p className="mt-2 text-xs text-muted">
            追加できるサービスがありません。教材の監修が進むと、ここから選べます。
          </p>
        )}
        {extraServices.length > 0 && (
          <ul className="mt-4 divide-y">
            {extraServices.map(({ id, service }) => {
              if (!service) return null;
              return (
                <li key={id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="accent">
                      <BookOpen aria-hidden className="size-4" />
                      サービス
                    </Badge>
                    {service.reviewStatus !== 'verified' && <Badge tone="warning">技術監修前</Badge>}
                  </div>
                  <Link
                    to={`/services/${service.id}`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-2 hover:underline"
                  >
                    {service.shortName}
                  </Link>
                  <p className="max-w-[40em] text-sm text-muted">{service.oneLiner}</p>
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/services/${service.id}`} className={buttonStyles({ size: 'sm' })}>
                      図鑑で見る
                    </Link>
                    <Link
                      to={`/practice?mode=service&serviceId=${encodeURIComponent(service.id)}`}
                      className={buttonStyles({ size: 'sm', variant: 'primary' })}
                    >
                      <Play aria-hidden className="size-4" />
                      関連問題を演習
                    </Link>
                    <Button variant="danger" size="sm" onClick={() => removeService(id)}>
                      <Trash2 aria-hidden className="size-4" />
                      解除
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {markdownNotes.length > 0 && (
        <Panel title="問題のメモ">
          <p className="text-sm text-muted">問題に付けたメモは学習ノートからまとめて編集できます。</p>
          <Link to="/notes" className={buttonStyles({ className: 'mt-3' })}>
            <NotebookPen aria-hidden className="size-4" />
            学習ノートを開く
          </Link>
        </Panel>
      )}
    </>
  );
}
