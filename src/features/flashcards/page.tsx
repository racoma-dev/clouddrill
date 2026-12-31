import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Layers,
  RotateCcw,
  Shuffle,
  Star,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { readLocal, timeZone, writeLocal } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { LoadState } from '@/components/shared/load-state';
import { MetricBlock, MetricList } from '@/components/shared/metric-block';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { RadioGroup, RadioItem } from '@/components/ui/choice';
import { cn } from '@/components/ui/cn';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { explainReview } from '@/domain/repetition';
import { shuffle } from '@/domain/random';
import { rateFlashcard } from '@/repositories/learning';
import type { LearningContext } from '@/types/context';
import type { DatabaseRows } from '@/types/learning';
import {
  cardsForMode,
  flashcardCategoryLabel,
  FLASHCARD_MODE_HINTS,
  FLASHCARD_MODE_LABELS,
  FLASHCARD_MODES,
  FLASHCARD_RATINGS,
  loadFlashcardContent,
  type FlashcardContent,
  type FlashcardMode,
} from './catalog';
import { flashcardShortcutFor } from './shortcuts';

function favoritesKey(context: LearningContext) {
  return `clouddrill:favorites:flashcards:${context.mode}:${context.examId}`;
}

const favoritesSchema = z.array(z.string().min(1));

export function parseFlashcardFavorites(raw: unknown): string[] | null {
  const parsed = favoritesSchema.safeParse(raw);
  return parsed.success ? [...new Set(parsed.data)] : null;
}

function readFavorites(context: LearningContext) {
  const raw = readLocal<unknown>(favoritesKey(context));
  if (raw === null) return new Set<string>();
  const parsed = parseFlashcardFavorites(raw);
  if (!parsed) {
    writeLocal(favoritesKey(context), null);
    return new Set<string>();
  }
  return new Set(parsed);
}

type RatingValue = (typeof FLASHCARD_RATINGS)[number]['value'];

export default function FlashcardsPage() {
  const { context, data, error, reload } = useLearningData(loadFlashcardContent);
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return (
    <FlashcardStudy
      key={`${context.mode}:${context.examId}`}
      context={context}
      data={data}
    />
  );
}

type ShortcutHandlers = {
  flip: () => void;
  rate: (index: number) => void;
  previous: () => void;
  next: () => void;
  favorite: () => void;
};

function FlashcardStudy({ context, data }: { context: LearningContext; data: FlashcardContent }) {
  const [preview, setPreview] = useState(false);
  const [mode, setMode] = useState<FlashcardMode>('name-to-description');
  const [category, setCategory] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => readFavorites(context));
  const [progressUpdates, setProgressUpdates] = useState<
    Record<string, DatabaseRows['flashcardProgress']>
  >({});
  const [lastResult, setLastResult] = useState('');
  const [failure, setFailure] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [sessionRated, setSessionRated] = useState(0);
  const ratingLock = useRef(false);

  const source = preview ? data.preview : data.verified;
  const modeCards = useMemo(() => cardsForMode(source, mode), [source, mode]);
  const categoryOptions = useMemo(
    () =>
      [...new Set(modeCards.map((card) => card.category))].sort((a, b) =>
        flashcardCategoryLabel(a).localeCompare(flashcardCategoryLabel(b), 'ja'),
      ),
    [modeCards],
  );
  const currentCategory =
    category === 'all' || categoryOptions.includes(category) ? category : 'all';
  const filtered = useMemo(
    () =>
      modeCards.filter(
        (card) =>
          (currentCategory === 'all' || card.category === currentCategory) &&
          (!onlyFavorites || favorites.has(card.id)),
      ),
    [modeCards, currentCategory, onlyFavorites, favorites],
  );
  const deck = useMemo(
    () => (shuffleSeed === null ? filtered : shuffle(filtered, shuffleSeed)),
    [filtered, shuffleSeed],
  );
  const safeIndex = deck.length === 0 ? 0 : Math.min(index, deck.length - 1);
  const card = deck[safeIndex];
  const progress = useMemo(() => {
    const map = new Map<string, DatabaseRows['flashcardProgress']>();
    for (const row of data.progress) map.set(row.cardId, row);
    for (const row of Object.values(progressUpdates)) map.set(row.cardId, row);
    return map;
  }, [data.progress, progressUpdates]);
  const serviceMap = useMemo(
    () => new Map(data.services.map((service) => [service.id, service])),
    [data.services],
  );

  const resetView = () => {
    setIndex(0);
    setFlipped(false);
  };
  const changeMode = (next: FlashcardMode) => {
    setMode(next);
    resetView();
  };
  const changePreview = (next: boolean) => {
    setPreview(next);
    setCategory('all');
    resetView();
  };
  const changeCategory = (next: string) => {
    setCategory(next);
    resetView();
  };
  const changeOnlyFavorites = (next: boolean) => {
    setOnlyFavorites(next);
    resetView();
  };
  const shuffleDeck = () => {
    setShuffleSeed((current) => (current ?? Date.now() % 1_000_000) + 1);
    resetView();
  };

  const flip = () => setFlipped((value) => !value);

  const go = (step: number) => {
    if (deck.length === 0) return;
    const next = (safeIndex + step + deck.length) % deck.length;
    setIndex(next);
    setFlipped(false);
  };

  const toggleFavorite = () => {
    if (!card) return;
    const next = new Set(favorites);
    if (next.has(card.id)) next.delete(card.id);
    else next.add(card.id);
    setFavorites(next);
    if (!writeLocal(favoritesKey(context), [...next])) {
      setFailure('お気に入りを保存できませんでした。ブラウザの保存設定を確認してください。');
    }
  };

  const rate = async (value: RatingValue) => {
    if (!flipped || !card || ratingLock.current) return;
    const rating = FLASHCARD_RATINGS.find((item) => item.value === value);
    if (!rating) return;
    ratingLock.current = true;
    setRatingBusy(true);
    setFailure('');
    const advance = (message: string) => {
      if (deck.length > 0) setIndex((safeIndex + 1) % deck.length);
      setFlipped(false);
      setSessionRated((count) => count + 1);
      setLastResult(message);
      ratingLock.current = false;
      setRatingBusy(false);
    };
    if (preview) {
      advance(
        `プレビューで「${card.front}」を「${rating.label}」と評価しました。学習記録には保存されません。`,
      );
      return;
    }
    try {
      const ratedAt = Date.now();
      const row = await rateFlashcard(context, {
        eventId: `${card.id}:${ratedAt}:${Math.random().toString(36).slice(2, 8)}`,
        card,
        rating: rating.rating,
        ratedAt,
        timeZone,
      });
      setProgressUpdates((current) => ({ ...current, [card.id]: row }));
      advance(`「${card.front}」を「${rating.label}」と評価しました。${explainReview(row)}`);
    } catch (cause) {
      console.error(cause);
      setFailure('評価を保存できませんでした。時間をおいてもう一度お試しください。');
      ratingLock.current = false;
      setRatingBusy(false);
    }
  };

  const shortcutHandlers = useRef<ShortcutHandlers>({
    flip: () => {},
    rate: () => {},
    previous: () => {},
    next: () => {},
    favorite: () => {},
  });
  useEffect(() => {
    shortcutHandlers.current = {
      flip,
      rate: (index) => void rate((index + 1) as RatingValue),
      previous: () => go(-1),
      next: () => go(1),
      favorite: toggleFavorite,
    };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const action = flashcardShortcutFor(event, !!document.querySelector('[role="dialog"]'));
      if (!action) return;
      if (action.name === 'flip') shortcutHandlers.current.flip();
      else if (action.name === 'rate') shortcutHandlers.current.rate(action.index);
      else if (action.name === 'previous') shortcutHandlers.current.previous();
      else if (action.name === 'next') shortcutHandlers.current.next();
      else shortcutHandlers.current.favorite();
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const studiedCount = source.filter((item) => progress.has(item.id)).length;
  const dueCount = [...progress.values()].filter((row) => row.dueAt <= data.now).length;
  const favoriteCount = source.filter((item) => favorites.has(item.id)).length;
  const relatedServiceIds = card
    ? card.serviceId
      ? [card.serviceId]
      : card.relatedServices.slice(0, 3)
    : [];

  return (
    <>
      <PageHeader
        title="単語カード"
        description="カードをめくって、サービスと用語の役割・違いを思い出します。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{data.exam.code}</span>
            <Badge tone="neutral">{modeCards.length} 枚</Badge>
            {preview && <Badge tone="warning">技術監修前</Badge>}
          </>
        }
        actions={
          <Link to="/services" className={buttonStyles()}>
            サービス図鑑
          </Link>
        }
      />

      {data.verified.length === 0 && !preview && (
        <StatusNotice tone="info" title="監修済みの単語カードはまだありません">
          技術監修が済んだカードは通常表示に追加されます。監修前のカードは「技術監修前プレビュー」で練習できます（評価は保存されません）。
        </StatusNotice>
      )}

      <Switch
        label="技術監修前プレビューで練習する"
        description={`監修前の${data.preview.length}枚を表示します。評価は学習記録に保存されません。`}
        checked={preview}
        onCheckedChange={changePreview}
      />
      {preview && (
        <StatusNotice tone="warning" title="技術監修前プレビュー">
          AWSの技術監修が済んでいないカードです。評価はSRS・XP・学習統計に保存されません。
        </StatusNotice>
      )}

      <MetricList>
        <MetricBlock label="表示中のデッキ" value={deck.length} unit="枚" note={`${modeCards.length}枚の対象カード`} />
        <MetricBlock label="学習済み" value={studiedCount} unit="枚" />
        <MetricBlock label="復習期限" value={dueCount} unit="枚" />
        <MetricBlock label="お気に入り" value={favoriteCount} unit="枚" />
      </MetricList>

      <section aria-labelledby="flashcard-mode" className="flex flex-col gap-2">
        <h2 id="flashcard-mode" className="text-base">
          学習モード
        </h2>
        <RadioGroup
          aria-label="学習モード"
          value={mode}
          onValueChange={(value) => changeMode(value as FlashcardMode)}
          className="grid gap-2 sm:grid-cols-2"
        >
          {FLASHCARD_MODES.map((id) => (
            <RadioItem
              key={id}
              value={id}
              label={
                <>
                  <span className="block font-semibold">{FLASHCARD_MODE_LABELS[id]}</span>
                  <span className="block text-xs text-muted">{FLASHCARD_MODE_HINTS[id]}</span>
                </>
              }
            />
          ))}
        </RadioGroup>
      </section>

      <section aria-label="デッキの絞り込み" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="カテゴリ">
          {(control) => (
            <Select value={currentCategory} onValueChange={changeCategory}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">すべてのカテゴリ</SelectItem>
                {categoryOptions.map((id) => (
                  <SelectItem key={id} value={id}>
                    {flashcardCategoryLabel(id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <div className="flex items-end">
          <Switch
            className="w-full"
            label="お気に入りのみ表示"
            description={`お気に入り ${favorites.size} 枚`}
            checked={onlyFavorites}
            onCheckedChange={changeOnlyFavorites}
          />
        </div>
        <div className="flex items-end">
          <Button
            className="w-full"
            aria-pressed={shuffleSeed !== null}
            disabled={filtered.length < 2}
            onClick={shuffleDeck}
          >
            <Shuffle aria-hidden className="size-4" />
            {shuffleSeed === null ? 'シャッフル' : 'もう一度シャッフル'}
          </Button>
        </div>
      </section>

      {failure && (
        <StatusNotice tone="error" title="保存できませんでした" live>
          {failure}
        </StatusNotice>
      )}

      {deck.length === 0 ? (
        !preview && source.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="監修済みの単語カードはまだありません"
            description="監修前のカードは、上の「技術監修前プレビューで練習する」から試せます。"
            action={
              <Button variant="primary" onClick={() => changePreview(true)}>
                技術監修前プレビューで練習する
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Layers}
            title="条件に合うカードがありません"
            description={
              onlyFavorites
                ? 'お気に入りのカードがまだありません。カードの下の「お気に入り」から追加できます。'
                : 'カテゴリや学習モードを変えると、対象のカードが表示されます。'
            }
            action={
              <Button
                onClick={() => {
                  if (onlyFavorites) changeOnlyFavorites(false);
                  else {
                    setCategory('all');
                    resetView();
                  }
                }}
              >
                絞り込みを解除
              </Button>
            }
          />
        )
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="tnum font-mono text-sm text-muted">
              {safeIndex + 1} / {deck.length}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                aria-pressed={favorites.has(card!.id)}
                aria-keyshortcuts="F"
                onClick={toggleFavorite}
              >
                <Star
                  aria-hidden
                  className={cn(
                    'size-4',
                    favorites.has(card!.id) && 'fill-current text-warning',
                  )}
                />
                {favorites.has(card!.id) ? 'お気に入り済み' : 'お気に入り'}
              </Button>
            </div>
          </div>
          <Progress value={safeIndex + 1} max={deck.length} label="デッキ内の位置" />

          <button
            type="button"
            onClick={flip}
            aria-expanded={flipped}
            aria-keyshortcuts="Space"
            className="transition-press flex min-h-64 w-full flex-col gap-4 rounded-md border border-line-strong bg-surface p-4 text-left hover:bg-subtle active:translate-y-px sm:p-6"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{flashcardCategoryLabel(card!.category)}</Badge>
                {preview && <Badge tone="warning">技術監修前</Badge>}
              </span>
              <span className="text-xs text-muted">
                {flipped ? '答えを表示中（クリックで表に戻す）' : 'クリックまたは Space で裏返す'}
              </span>
            </span>
            {!flipped ? (
              <span className="flex flex-1 flex-col justify-center gap-3">
                {mode === 'abbreviation' ? (
                  <>
                    <span className="text-xs text-muted">この略称の正式名称は？</span>
                    <span className="tnum font-mono text-2xl font-semibold">
                      {card!.abbreviation}
                    </span>
                  </>
                ) : mode === 'description-to-name' ? (
                  <>
                    <span className="text-xs text-muted">説明からサービス名・用語を答える</span>
                    <span className="text-lg font-semibold">{card!.questionPrompt}</span>
                  </>
                ) : mode === 'confusable' ? (
                  <>
                    <span className="text-xs text-muted">
                      混同しやすい用語・サービスとの違いは？
                    </span>
                    <span className="text-xl font-semibold">{card!.front}</span>
                    <span className="text-sm text-muted">{card!.questionPrompt}</span>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-muted">サービス名・用語</span>
                    <span className="text-xl font-semibold">{card!.front}</span>
                    <span className="text-sm text-muted">{card!.questionPrompt}</span>
                  </>
                )}
              </span>
            ) : (
              <span className="flex flex-1 flex-col gap-3">
                {mode === 'name-to-description' && (
                  <>
                    <span className="text-xs text-muted">説明</span>
                    <span className="text-base">{card!.back}</span>
                  </>
                )}
                {mode === 'description-to-name' && (
                  <>
                    <span className="text-xs text-muted">答えの用語</span>
                    <span className="text-xl font-semibold">{card!.front}</span>
                    <span className="text-sm">{card!.back}</span>
                  </>
                )}
                {mode === 'abbreviation' && (
                  <>
                    <span className="text-xs text-muted">正式名称</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-xl font-semibold">{card!.front}</span>
                      {card!.abbreviation && (
                        <Badge tone="neutral" mono>
                          {card!.abbreviation}
                        </Badge>
                      )}
                    </span>
                    <span className="text-sm">{card!.back}</span>
                  </>
                )}
                {mode === 'confusable' && (
                  <>
                    <span className="text-xs text-muted">
                      {card!.front} と混同しやすい用語
                    </span>
                    <span className="flex flex-col gap-1">
                      {card!.confusableTerms.map((term) => (
                        <span key={term} className="flex items-start gap-2 text-sm">
                          <XCircle aria-hidden className="mt-1 size-4 shrink-0 text-warning" />
                          <span>{term}</span>
                        </span>
                      ))}
                    </span>
                    <span className="text-sm text-muted">{card!.back}</span>
                  </>
                )}
                <span className="block border-t pt-3 text-sm">
                  <span className="block text-xs text-muted">主な用途</span>
                  {card!.primaryUseCase}
                </span>
                {card!.keyPoints.length > 0 && (
                  <span className="flex flex-col gap-1">
                    <span className="text-xs text-muted">押さえるポイント</span>
                    {card!.keyPoints.map((point) => (
                      <span key={point} className="flex items-start gap-2 text-sm">
                        <Check aria-hidden className="mt-1 size-4 shrink-0 text-success" />
                        <span>{point}</span>
                      </span>
                    ))}
                  </span>
                )}
              </span>
            )}
          </button>

          {flipped && relatedServiceIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">関連サービス:</span>
              {relatedServiceIds.map((id) => {
                const service = serviceMap.get(id);
                return (
                  <Link
                    key={id}
                    to={`/services/${id}`}
                    className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:text-accent-hover hover:underline"
                  >
                    {service?.shortName ?? id}
                  </Link>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <Button
              size="lg"
              className="w-full"
              onClick={() => go(-1)}
              disabled={deck.length < 2}
              aria-label="前のカード"
              aria-keyshortcuts="ArrowLeft"
            >
              <ChevronLeft aria-hidden className="size-4" />
              前へ
            </Button>
            <Button
              size="lg"
              variant="primary"
              className="w-full"
              onClick={flip}
              aria-keyshortcuts="Space"
            >
              {flipped ? (
                <RotateCcw aria-hidden className="size-4" />
              ) : (
                <Eye aria-hidden className="size-4" />
              )}
              {flipped ? '表に戻す' : '裏返す'}
            </Button>
            <Button
              size="lg"
              className="w-full"
              onClick={() => go(1)}
              disabled={deck.length < 2}
              aria-label="次のカード"
              aria-keyshortcuts="ArrowRight"
            >
              次へ
              <ChevronRight aria-hidden className="size-4" />
            </Button>
          </div>

          <section aria-labelledby="flashcard-rating" className="flex flex-col gap-2">
            <h2 id="flashcard-rating" className="text-base">
              このカードの理解度
            </h2>
            {!flipped && (
              <p className="text-sm text-muted">カードを裏返してから、1〜4のキーまたはボタンで評価できます。</p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FLASHCARD_RATINGS.map((rating) => (
                <button
                  key={rating.value}
                  type="button"
                  disabled={!flipped || ratingBusy}
                  aria-keyshortcuts={String(rating.value)}
                  onClick={() => void rate(rating.value)}
                  className="transition-press flex min-h-12 flex-col items-center justify-center rounded-sm border border-line-strong bg-surface px-2 py-1 text-center hover:bg-subtle active:translate-y-px disabled:pointer-events-none disabled:opacity-50"
                >
                  <span className="text-sm font-semibold">{rating.label}</span>
                  <span className="text-xs text-muted">{rating.hint}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">
              {preview
                ? 'プレビュー中は評価を保存しません。'
                : '評価は間隔反復（SRS）とXP、学習統計に記録されます。'}
              {sessionRated > 0 && ` このセッションで ${sessionRated} 枚を評価しました。`}
            </p>
            <p role="status" className="text-sm text-muted">
              {lastResult}
            </p>
          </section>

          <p className="text-xs text-muted">
            キー操作: <kbd>Space</kbd> 裏返す、<kbd>1</kbd>〜<kbd>4</kbd> 評価、
            <kbd>←</kbd>/<kbd>→</kbd> 移動、<kbd>F</kbd> お気に入り
          </p>
        </>
      )}
    </>
  );
}
