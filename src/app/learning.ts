import { useDataRevision } from './data-revision';
import { clearModeAuxiliary } from '@/services/auxiliary';
import { loadContentCatalog } from '@/services/content/loader';
import { seedDemo } from '@/services/demo/seed-demo';
import { isCurrentContext, useLearningContext } from '@/stores/learning-context';
import type { LearningContext, LearningMode } from '@/types/context';
import {
  CERTIFICATIONS,
  resetPreferencesForMode,
  usePreferences,
  type CertificationCode,
} from './preferences';

/** 保存した資格とモードを、学習コンテキストへ反映する。起動時と切り替え時に使う。 */
function apply() {
  const { certification, mode } = usePreferences.getState();
  const store = useLearningContext.getState();
  const examId = CERTIFICATIONS.find((item) => item.code === certification)?.examId ?? 'clf-c02';
  store.selectExam(examId);
  store.setMode(mode);
}

apply();
usePreferences.subscribe(apply);

export function codeFor(examId: string): CertificationCode {
  return CERTIFICATIONS.find((item) => item.examId === examId)?.code ?? 'CLF-C02';
}

export function switchExam(examId: string) {
  usePreferences.getState().setCertification(codeFor(examId));
}

/** デモへ入るときは、デモ専用DBに未作成ならサンプルを入れる。通常データには触れない。 */
export async function switchMode(mode: LearningMode) {
  usePreferences.getState().setMode(mode);
  if (mode === 'demo') await initDemo(false);
}

export async function initDemo(reset: boolean) {
  const context = useLearningContext.getState().context;
  if (context.mode !== 'demo') return;
  await seedDemo(context as LearningContext<'demo'>, await loadContentCatalog(), { reset });
  if (!isCurrentContext(context)) return;
  if (reset) {
    const { certification } = usePreferences.getState();
    clearModeAuxiliary('demo', { resetPreferences: false });
    resetPreferencesForMode('demo', certification);
  }
  // 表示中の画面に読み直させる。
  useDataRevision.getState().bump();
}

const LOCAL_PREFIX = 'clouddrill:session:';
export function localSessionKey(kind: string, context: Pick<LearningContext, 'mode' | 'examId'>) {
  return `${LOCAL_PREFIX}${context.mode}:${kind}:${context.examId}`;
}
export function clearLocalSessions(mode: LearningMode) {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(`${LOCAL_PREFIX}${mode}:`)) localStorage.removeItem(key);
  }
}
export function readLocal<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    // 破損したJSONは安全に破棄して、描画側の例外を防ぐ。
    try {
      localStorage.removeItem(key);
    } catch {
      // 保存領域が使えない場合もそのまま null を返す。
    }
    return null;
  }
}
/** 保存できない場合は false。呼び出し側で利用者に知らせる。 */
export function writeLocal(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
