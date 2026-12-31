import {
  CircleAlert,
  Download,
  Eye,
  FileText,
  NotebookPen,
  Pencil,
  Plus,
  Save,
  Star,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LoadState } from '@/components/shared/load-state';
import { PageHeader } from '@/components/shared/page-header';
import { StatusNotice } from '@/components/shared/status-notice';
import { codeFor } from '@/app/learning';
import { useLearningData } from '@/app/use-learning-data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { cn } from '@/components/ui/cn';
import {
  Dialog,
  DialogClose,
  DialogContent,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast-store';
import { formatDateTime } from '@/features/quiz/format';
import { learningTransaction, recordKey } from '@/repositories/database';
import { rowSchemas } from '@/schemas/database';
import type { LearningContext } from '@/types/context';
import type { DatabaseRows } from '@/types/learning';
import { loadNotesData, type NotesData } from './data';
import { SafeMarkdown } from './markdown';
import {
  emptyNoteMeta,
  parseTags,
  readNoteMeta,
  writeNoteMeta,
  type NoteMeta,
  type NoteMetaMap,
} from './note-meta';

type NoteRow = DatabaseRows['notes'];

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function timestampForFile(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

function freeQuestionId(now: number) {
  return `free-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function NotesPage() {
  const { context, data, error, reload } = useLearningData(loadNotesData);
  const [params] = useSearchParams();
  if (!data) return <LoadState error={error} onRetry={reload} />;
  return (
    <NotesWorkspace
      key={`${context.mode}:${context.examId}`}
      context={context}
      data={data}
      initialQuestion={params.get('question')}
    />
  );
}

function NotesWorkspace({
  context,
  data,
  initialQuestion,
}: {
  context: LearningContext;
  data: NotesData;
  initialQuestion: string | null;
}) {
  const { content } = data;
  const [notes, setNotes] = useState<NoteRow[]>(() => data.notes);
  const [meta, setMeta] = useState<NoteMetaMap>(() => readNoteMeta(context));
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialQuestion) {
      const matched = data.notes.find((note) => note.questionId === initialQuestion);
      if (matched) return matched.id;
    }
    return data.notes[0]?.id ?? null;
  });
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(() => {
    if (!initialQuestion) return null;
    return data.notes.some((note) => note.questionId === initialQuestion) ? null : initialQuestion;
  });
  const [query, setQuery] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [tagFilter, setTagFilter] = useState('all');
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [tagDraft, setTagDraft] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const savedSnapshot = useRef(new Map(data.notes.map((note) => [note.id, JSON.stringify(note)])));
  const notesRef = useRef(notes);
  const selectedRef = useRef(selectedId);
  const tagDraftRef = useRef(tagDraft);
  const metaRef = useRef(meta);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);
  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);
  useEffect(() => {
    tagDraftRef.current = tagDraft;
  }, [tagDraft]);
  useEffect(() => {
    metaRef.current = meta;
  }, [meta]);

  const questionMap = useMemo(
    () => new Map(content.all.questions.map((question) => [question.id, question])),
    [content.all.questions],
  );
  const serviceMap = useMemo(
    () => new Map(content.all.services.map((service) => [service.id, service])),
    [content.all.services],
  );
  const selectableQuestions = useMemo(
    () =>
      content.all.questions.filter(
        (question) => question.reviewStatus !== 'archived' && question.reviewStatus !== 'needs_revision',
      ),
    [content.all.questions],
  );
  const selectableServices = useMemo(
    () =>
      content.all.services.filter(
        (service) => service.reviewStatus !== 'archived' && service.reviewStatus !== 'needs_revision',
      ),
    [content.all.services],
  );

  const selected = selectedId ? notes.find((note) => note.id === selectedId) ?? null : null;
  const selectedMeta: NoteMeta = selected ? (meta[selected.id] ?? emptyNoteMeta()) : emptyNoteMeta();
  const selectedService = selectedMeta.serviceId ? serviceMap.get(selectedMeta.serviceId) ?? null : null;
  const metaFor = useCallback((noteId: string) => meta[noteId] ?? emptyNoteMeta(), [meta]);

  const persistNote = useCallback(
    async (row: NoteRow) => {
      try {
        const parsed = rowSchemas.notes.parse(row);
        await learningTransaction(context, 'rw', ['notes'], async (db) => {
          await db.rows('notes').put(parsed);
        });
        setSaveState('saved');
        return true;
      } catch (error) {
        console.error(error);
        setSaveState('error');
        return false;
      }
    },
    [context],
  );

  const saveNow = useCallback(
    async (row: NoteRow) => {
      const serialized = JSON.stringify(row);
      if (savedSnapshot.current.get(row.id) === serialized) return true;
      setSaveState('saving');
      const ok = await persistNote(row);
      if (ok) savedSnapshot.current.set(row.id, serialized);
      return ok;
    },
    [persistNote],
  );

  // 本文・関連問題の変更を自動保存する。
  useEffect(() => {
    if (!selectedId) return;
    const current = notes.find((note) => note.id === selectedId);
    if (!current) return;
    const serialized = JSON.stringify(current);
    if (savedSnapshot.current.get(current.id) === serialized) return;
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      void saveNow(current);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [notes, selectedId, saveNow]);

  // 画面を離れるとき、未保存の変更を書き込む。
  useEffect(
    () => () => {
      const id = selectedRef.current;
      const row = notesRef.current.find((note) => note.id === id);
      const metaValue = metaRef.current;
      if (row && savedSnapshot.current.get(row.id) !== JSON.stringify(row)) {
        void persistNote(row);
      }
      if (id) {
        const draft = tagDraftRef.current;
        const currentMeta = metaValue[id] ?? emptyNoteMeta();
        const tags = parseTags(draft);
        if (JSON.stringify(tags) !== JSON.stringify(currentMeta.tags)) {
          writeNoteMeta(context, {
            ...metaValue,
            [id]: { ...currentMeta, tags },
          });
        }
      }
    },
    [context, persistNote],
  );

  const updateMeta = useCallback(
    (noteId: string, patch: Partial<NoteMeta>) => {
      setMeta((current) => {
        const next: NoteMetaMap = {
          ...current,
          [noteId]: { ...(current[noteId] ?? emptyNoteMeta()), ...patch },
        };
        if (!writeNoteMeta(context, next)) {
          toast({ title: 'ノートの情報を保存できませんでした', tone: 'error' });
        }
        return next;
      });
    },
    [context],
  );

  const updateNote = useCallback((noteId: string, patch: Partial<NoteRow>) => {
    setNotes((current) =>
      current.map((note) =>
        note.id === noteId
          ? { ...note, ...patch, updatedAt: Math.max(Date.now(), note.createdAt) }
          : note,
      ),
    );
  }, []);

  const commitTagDraft = (noteId: string) => {
    const tags = parseTags(tagDraft);
    const current = meta[noteId] ?? emptyNoteMeta();
    if (JSON.stringify(tags) !== JSON.stringify(current.tags)) {
      updateMeta(noteId, { tags });
    }
  };

  const selectNote = (noteId: string) => {
    if (selectedId === noteId) return;
    if (selectedId) {
      const previous = notesRef.current.find((note) => note.id === selectedId);
      if (previous) void saveNow(previous);
      commitTagDraft(selectedId);
    }
    setSelectedId(noteId);
    setTab('edit');
    const nextMeta = meta[noteId] ?? emptyNoteMeta();
    setTagDraft(nextMeta.tags.join('、'));
  };

  const createNote = async () => {
    const now = Date.now();
    let questionId = pendingQuestion;
    if (
      !questionId ||
      !questionMap.has(questionId) ||
      notes.some((note) => note.questionId === questionId)
    ) {
      questionId = freeQuestionId(now);
    }
    const row: NoteRow = {
      id: recordKey(context.examId, 'note', questionId),
      examId: context.examId,
      questionId,
      body: '',
      createdAt: now,
      updatedAt: now,
    };
    try {
      const parsed = rowSchemas.notes.parse(row);
      await learningTransaction(context, 'rw', ['notes'], async (db) => {
        await db.rows('notes').put(parsed);
      });
      savedSnapshot.current.set(parsed.id, JSON.stringify(parsed));
      if (selectedId) {
        const previous = notesRef.current.find((note) => note.id === selectedId);
        if (previous) void saveNow(previous);
        commitTagDraft(selectedId);
      }
      setNotes((current) => [parsed, ...current]);
      setMeta((current) => {
        const next = { ...current, [parsed.id]: emptyNoteMeta() };
        writeNoteMeta(context, next);
        return next;
      });
      setSelectedId(parsed.id);
      setPendingQuestion(null);
      setTagDraft('');
      setTab('edit');
      setSaveState('saved');
      toast({ title: '新しいノートを作成しました' });
    } catch (error) {
      console.error(error);
      toast({ title: 'ノートを作成できませんでした', description: 'ブラウザの保存容量を確認してください。', tone: 'error' });
    }
  };

  const deleteSelected = async () => {
    if (!selected) return;
    try {
      await learningTransaction(context, 'rw', ['notes'], async (db) => {
        await db.rows('notes').delete(selected.id);
      });
      const remaining = notes.filter((note) => note.id !== selected.id);
      setNotes(remaining);
      setMeta((current) => {
        const next = { ...current };
        delete next[selected.id];
        writeNoteMeta(context, next);
        return next;
      });
      savedSnapshot.current.delete(selected.id);
      const nextId = remaining[0]?.id ?? null;
      setSelectedId(nextId);
      setDeleteOpen(false);
      const nextMeta = nextId ? meta[nextId] ?? emptyNoteMeta() : emptyNoteMeta();
      setTagDraft(nextMeta.tags.join('、'));
      toast({ title: 'ノートを削除しました' });
    } catch (error) {
      console.error(error);
      toast({ title: 'ノートを削除できませんでした', tone: 'error' });
    }
  };

  const changeQuestion = (value: string) => {
    if (!selected) return;
    const ownQuestionId = selected.questionId;
    let nextQuestionId: string;
    if (value === '__none__') {
      nextQuestionId = ownQuestionId.startsWith('free-') ? ownQuestionId : freeQuestionId(Date.now());
    } else {
      const duplicate = notes.some((note) => note.id !== selected.id && note.questionId === value);
      if (duplicate) {
        toast({
          title: 'この問題のノートはすでにあります',
          description: '別の問題を関連付けるか、既存のノートを編集してください。',
          tone: 'warning',
        });
        return;
      }
      nextQuestionId = value;
    }
    updateNote(selected.id, { questionId: nextQuestionId });
  };

  const allTags = useMemo(
    () =>
      [...new Set(notes.flatMap((note) => (meta[note.id] ?? emptyNoteMeta()).tags))].sort((a, b) =>
        a.localeCompare(b, 'ja'),
      ),
    [notes, meta],
  );

  const filtered = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return notes
      .filter((note) => {
        const noteMeta = metaFor(note.id);
        if (favoriteOnly && !noteMeta.favorite) return false;
        if (tagFilter !== 'all' && !noteMeta.tags.includes(tagFilter)) return false;
        if (words.length === 0) return true;
        const question = questionMap.get(note.questionId);
        const service = noteMeta.serviceId ? serviceMap.get(noteMeta.serviceId) : null;
        const haystack = normalize(
          [
            noteMeta.title,
            note.body,
            noteMeta.tags.join(' '),
            question?.question ?? '',
            service?.shortName ?? '',
            service?.oneLiner ?? '',
          ].join(' '),
        );
        return words.every((word) => haystack.includes(word));
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, metaFor, query, favoriteOnly, tagFilter, questionMap, serviceMap]);

  const relatedQuestionId = selected && questionMap.has(selected.questionId) ? selected.questionId : null;
  const editValue = selected?.questionId && questionMap.has(selected.questionId) ? selected.questionId : '__none__';

  const exportJson = () => {
    if (notes.length === 0) return;
    const payload = {
      app: 'clouddrill-notes',
      version: 1,
      exportedAt: new Date().toISOString(),
      mode: context.mode,
      examId: context.examId,
      notes: [...notes]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((note) => ({
          id: note.id,
          questionId: note.questionId,
          body: note.body,
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
          meta: metaFor(note.id),
        })),
    };
    downloadText(
      `clouddrill-notes-${timestampForFile()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
    toast({ title: 'ノートをJSONでエクスポートしました' });
  };

  const exportMarkdown = () => {
    if (notes.length === 0) return;
    const markdown = [...notes]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((note) => {
        const noteMeta = metaFor(note.id);
        const question = questionMap.get(note.questionId);
        const service = noteMeta.serviceId ? serviceMap.get(noteMeta.serviceId) : null;
        const header = [
          `# ${noteMeta.title.trim() || '無題のノート'}`,
          '',
          `- 更新日時: ${formatDateTime(note.updatedAt)}`,
          `- 関連する問題: ${question ? question.question : 'なし'}`,
          `- 関連するAWSサービス: ${service ? service.shortName : 'なし'}`,
          `- タグ: ${noteMeta.tags.length ? noteMeta.tags.join('、') : 'なし'}`,
          `- お気に入り: ${noteMeta.favorite ? 'はい' : 'いいえ'}`,
          '',
          note.body.trim() ? note.body : '（本文なし）',
        ].join('\n');
        return header;
      })
      .join('\n\n---\n\n');
    downloadText(
      `clouddrill-notes-${timestampForFile()}.md`,
      `${markdown}\n`,
      'text/markdown',
    );
    toast({ title: 'ノートをMarkdownでエクスポートしました' });
  };

  return (
    <>
      <PageHeader
        title="学習ノート"
        description="Markdownでメモを書き、問題やAWSサービスと関連付けて整理します。入力内容は自動保存されます。"
        meta={
          <>
            <span className="tnum font-mono text-sm text-muted">{codeFor(context.examId)}</span>
            <Badge tone="neutral">ノート {notes.length}件</Badge>
          </>
        }
        actions={
          <>
            <Button variant="primary" onClick={() => void createNote()}>
              <Plus aria-hidden className="size-4" />
              新規作成
            </Button>
            <Button onClick={exportJson} disabled={notes.length === 0}>
              <Download aria-hidden className="size-4" />
              JSONエクスポート
            </Button>
            <Button onClick={exportMarkdown} disabled={notes.length === 0}>
              <FileText aria-hidden className="size-4" />
              Markdownエクスポート
            </Button>
          </>
        }
      />

      {pendingQuestion && questionMap.has(pendingQuestion) && (
        <StatusNotice tone="info" title="問題に関連付けた新規ノートを作成できます">
          {questionMap.get(pendingQuestion)?.question}
          <div className="mt-2">
            <Button variant="primary" size="sm" onClick={() => void createNote()}>
              <Plus aria-hidden className="size-4" />
              この問題のノートを作成
            </Button>
          </div>
        </StatusNotice>
      )}

      {notes.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title="学習ノートはまだありません"
          description="「新規作成」から、Markdown形式で気づきや間違いの理由を書き残せます。問題やAWSサービスと関連付けて、弱点分析やサービス図鑑からも参照できます。"
          action={
            <Button variant="primary" onClick={() => void createNote()}>
              <Plus aria-hidden className="size-4" />
              最初のノートを作成
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <Field label="ノートを検索">
              {(control) => (
                <Input
                  {...control}
                  type="search"
                  placeholder="本文、タイトル、タグ、問題名"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              )}
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="タグ">
                {(control) => (
                  <Select value={tagFilter} onValueChange={setTagFilter}>
                    <SelectTrigger {...control} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">すべて</SelectItem>
                      {allTags.map((tag) => (
                        <SelectItem key={tag} value={tag}>
                          {tag}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <div className="flex items-end">
                <Switch
                  className="w-full"
                  label="お気に入り"
                  checked={favoriteOnly}
                  onCheckedChange={setFavoriteOnly}
                />
              </div>
            </div>
            <p role="status" className="tnum text-xs text-muted">
              {filtered.length}件を表示（全{notes.length}件）
            </p>
            <ul className="flex max-h-[560px] flex-col gap-2 overflow-y-auto">
              {filtered.length === 0 ? (
                <li className="rounded-sm border border-dashed p-3 text-sm text-muted">
                  条件に合うノートがありません。
                </li>
              ) : (
                filtered.map((note) => {
                  const noteMeta = metaFor(note.id);
                  const title = noteMeta.title.trim() || note.body.trim().split('\n')[0]?.slice(0, 32) || '無題のノート';
                  const active = note.id === selectedId;
                  return (
                    <li key={note.id}>
                      <button
                        type="button"
                        onClick={() => selectNote(note.id)}
                        aria-current={active ? 'true' : undefined}
                        className={cn(
                          'transition-press flex min-h-11 w-full flex-col gap-1 rounded-sm border px-3 py-2 text-left text-sm hover:bg-subtle',
                          active ? 'border-accent bg-subtle' : 'border-line bg-surface',
                        )}
                      >
                        <span className="flex w-full items-center gap-2">
                          <span className="line-clamp-1 min-w-0 flex-1 font-semibold">{title}</span>
                          {noteMeta.favorite && (
                            <Star aria-hidden className="size-4 shrink-0 fill-current text-warning" />
                          )}
                        </span>
                        <span className="line-clamp-2 text-xs text-muted">
                          {note.body.trim() || '本文はまだありません'}
                        </span>
                        <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
                          <span className="tnum font-mono">{formatDateTime(note.updatedAt)}</span>
                          {noteMeta.tags.slice(0, 2).map((tag) => (
                            <span key={tag} className="rounded-sm border px-1">
                              {tag}
                            </span>
                          ))}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          {selected ? (
            <Panel
              title="ノートの編集"
              actions={
                <span
                  role="status"
                  className={cn(
                    'text-xs',
                    saveState === 'error' ? 'text-error-text' : 'text-muted',
                  )}
                >
                  {saveState === 'saving'
                    ? '保存中…'
                    : saveState === 'error'
                      ? '自動保存に失敗しました'
                      : '自動保存済み'}
                </span>
              }
            >
              <div className="flex flex-col gap-4">
                {saveState === 'error' && (
                  <StatusNotice tone="error" title="保存できませんでした" live>
                    ブラウザの保存容量を確認してください。入力内容はこの画面を閉じるまで残ります。
                  </StatusNotice>
                )}
                <Field label="タイトル">
                  {(control) => (
                    <Input
                      {...control}
                      value={selectedMeta.title}
                      placeholder="例: S3とEBSの使い分け"
                      onChange={(event) => updateMeta(selected.id, { title: event.target.value })}
                    />
                  )}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="関連する問題">
                    {(control) => (
                      <Select value={editValue} onValueChange={changeQuestion}>
                        <SelectTrigger {...control} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">関連付けなし</SelectItem>
                          {selectableQuestions.map((question) => (
                            <SelectItem key={question.id} value={question.id}>
                              {question.question.length > 48
                                ? `${question.question.slice(0, 48)}…`
                                : question.question}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                  <Field label="関連するAWSサービス">
                    {(control) => (
                      <Select
                        value={selectedMeta.serviceId ?? '__none__'}
                        onValueChange={(value) =>
                          updateMeta(selected.id, { serviceId: value === '__none__' ? null : value })
                        }
                      >
                        <SelectTrigger {...control} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">関連付けなし</SelectItem>
                          {selectableServices.map((service) => (
                            <SelectItem key={service.id} value={service.id}>
                              {service.shortName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="タグ" hint="カンマまたは読点で区切って入力し、入力欄の外を押すと確定します。">
                    {(control) => (
                      <Input
                        {...control}
                        value={tagDraft}
                        placeholder="例: ストレージ, 比較"
                        onChange={(event) => setTagDraft(event.target.value)}
                        onBlur={() => commitTagDraft(selected.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            commitTagDraft(selected.id);
                            event.currentTarget.blur();
                          }
                        }}
                      />
                    )}
                  </Field>
                  <div className="flex items-end">
                    <Switch
                      className="w-full"
                      label="お気に入りに登録"
                      description="一覧の上部に表示できるようにします。"
                      checked={selectedMeta.favorite}
                      onCheckedChange={(checked) => updateMeta(selected.id, { favorite: checked })}
                    />
                  </div>
                </div>
                {selectedMeta.tags.length > 0 && (
                  <ul className="flex flex-wrap gap-2" aria-label="設定済みのタグ">
                    {selectedMeta.tags.map((tag) => (
                      <li key={tag}>
                        <Badge tone="neutral">{tag}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
                {(relatedQuestionId || selectedService) && (
                  <div className="flex flex-wrap gap-2 text-sm">
                    {relatedQuestionId && (
                      <Link
                        to={`/questions/${relatedQuestionId}`}
                        className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline"
                      >
                        関連問題を開く: {questionMap.get(relatedQuestionId)?.question.slice(0, 36)}…
                      </Link>
                    )}
                    {selectedService && (
                      <Link
                        to={`/services/${selectedService.id}`}
                        className="inline-flex min-h-11 items-center text-accent underline-offset-2 hover:underline"
                      >
                        関連サービスを開く: {selectedService.shortName}
                      </Link>
                    )}
                  </div>
                )}
                <Tabs value={tab} onValueChange={(value) => setTab(value as 'edit' | 'preview')}>
                  <TabsList aria-label="ノートの編集とプレビュー">
                    <TabsTrigger value="edit">
                      <Pencil aria-hidden className="mr-1 size-4" />
                      編集
                    </TabsTrigger>
                    <TabsTrigger value="preview">
                      <Eye aria-hidden className="mr-1 size-4" />
                      プレビュー
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="edit">
                    <Field
                      label="本文（Markdown）"
                      hint="見出し（#）、太字（**）、コード、リスト、引用、https:// のリンクに対応します。HTMLは解釈しません。"
                    >
                      {(control) => (
                        <Textarea
                          {...control}
                          className="min-h-64 font-mono text-base"
                          value={selected.body}
                          placeholder={'# 見出し\n\n- 箇条書き\n- **太字** と `コード`\n\n> 引用'}
                          onChange={(event) => updateNote(selected.id, { body: event.target.value })}
                          onBlur={() => void saveNow(selected)}
                        />
                      )}
                    </Field>
                  </TabsContent>
                  <TabsContent value="preview">
                    <div className="min-h-64 rounded-sm border bg-surface p-4">
                      {selected.body.trim() ? (
                        <SafeMarkdown source={selected.body} />
                      ) : (
                        <p className="text-sm text-muted">
                          本文を入力すると、ここに安全なプレビューが表示されます。
                        </p>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
                <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                  <Button
                    variant="primary"
                    onClick={() => {
                      commitTagDraft(selected.id);
                      void saveNow(selected).then((ok) => {
                        if (ok) toast({ title: 'ノートを保存しました' });
                      });
                    }}
                  >
                    <Save aria-hidden className="size-4" />
                    今すぐ保存
                  </Button>
                  <Link to="/review" className={buttonStyles()}>
                    復習キューへ
                  </Link>
                  <Button variant="danger" onClick={() => setDeleteOpen(true)}>
                    <Trash2 aria-hidden className="size-4" />
                    このノートを削除
                  </Button>
                  <span className="ml-auto flex items-center gap-1 text-xs text-muted">
                    <CircleAlert aria-hidden className="size-4 shrink-0" />
                    削除したノートは元に戻せません。
                  </span>
                </div>
              </div>
            </Panel>
          ) : (
            <EmptyState
              icon={NotebookPen}
              title="ノートを選択してください"
              description="左の一覧からノートを選ぶか、新規作成してください。"
              action={
                <Button variant="primary" onClick={() => void createNote()}>
                  <Plus aria-hidden className="size-4" />
                  新規作成
                </Button>
              }
            />
          )}
        </div>
      )}

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent
          title="このノートを削除しますか"
          description={
            selected
              ? `「${selectedMeta.title.trim() || '無題のノート'}」を削除します。この操作は元に戻せません。`
              : undefined
          }
          footer={
            <>
              <DialogClose asChild>
                <Button>キャンセル</Button>
              </DialogClose>
              <Button variant="danger" onClick={() => void deleteSelected()}>
                <Trash2 aria-hidden className="size-4" />
                削除する
              </Button>
            </>
          }
        />
      </Dialog>
    </>
  );
}
