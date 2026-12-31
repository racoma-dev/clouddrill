import { create } from 'zustand';
import {
  defaultPreferencesSnapshot,
  type PreferencesSnapshot,
} from '@/schemas/auxiliary';
import {
  auxiliaryEvents,
  readActiveMode,
  readStoredPreferences,
  removeStoredPreferences,
  writeActiveMode,
  writePreferencesMirror,
  writeStoredPreferences,
} from '@/services/auxiliary';
import type { LearningMode } from '@/types/context';

export const CERTIFICATIONS = [
  { code: 'CLF-C02', examId: 'clf-c02', name: 'Cloud Practitioner' },
  { code: 'SAA-C03', examId: 'saa-c03', name: 'Solutions Architect - Associate' },
] as const;

export type CertificationCode = (typeof CERTIFICATIONS)[number]['code'];
export type ThemePreference = 'system' | 'light' | 'dark';
export type FontScale = 'normal' | 'large' | 'xlarge';

/** 学習データベースに項目がないオンボーディングの回答。個人情報は持たない。 */
export type LearnerProfile = PreferencesSnapshot['profile'];

type Preferences = PreferencesSnapshot & {
  mode: LearningMode;
  setTheme: (theme: ThemePreference) => void;
  setCertification: (certification: CertificationCode) => void;
  setMode: (mode: LearningMode) => void;
  setReduceMotion: (reduceMotion: boolean) => void;
  setFontScale: (fontScale: FontScale) => void;
  setGamification: (gamification: boolean) => void;
  setProfile: (profile: Partial<LearnerProfile>) => void;
  completeOnboarding: () => void;
};

export const DEFAULT_PROFILE: LearnerProfile = { ...defaultPreferencesSnapshot.profile };

function snapshotOf(state: PreferencesSnapshot): PreferencesSnapshot {
  return {
    theme: state.theme,
    certification: state.certification,
    reduceMotion: state.reduceMotion,
    fontScale: state.fontScale,
    gamification: state.gamification,
    onboarded: state.onboarded,
    profile: { ...state.profile },
  };
}

function persist(state: Preferences, mirror = true) {
  const snapshot = snapshotOf(state);
  // 後方互換ミラーは個人モードの設定だけを保持し、デモ側の操作で書き換えない。
  writeStoredPreferences(state.mode, snapshot, mirror && state.mode === 'personal');
  writeActiveMode(state.mode);
}

const initialMode = readActiveMode();
const initialSnapshot = readStoredPreferences(initialMode) ?? defaultPreferencesSnapshot;

// キー名は public/theme-init.js の初期化スクリプトと揃える。
export const usePreferences = create<Preferences>()((set, get) => {
  const update = (partial: Partial<PreferencesSnapshot>) => {
    set(partial);
    persist(get());
  };
  return {
    ...initialSnapshot,
    profile: { ...initialSnapshot.profile },
    mode: initialMode,
    setTheme: (theme) => update({ theme }),
    setCertification: (certification) => update({ certification }),
    setMode: (mode) => {
      const current = get();
      if (current.mode === mode) return;
      persist(current);
      const nextSnapshot = readStoredPreferences(mode) ?? defaultPreferencesSnapshot;
      set({ ...nextSnapshot, mode });
      persist(get());
    },
    setReduceMotion: (reduceMotion) => update({ reduceMotion }),
    setFontScale: (fontScale) => update({ fontScale }),
    setGamification: (gamification) => update({ gamification }),
    setProfile: (profile) =>
      update({ profile: { ...get().profile, ...profile } }),
    completeOnboarding: () => update({ onboarded: true }),
  };
});

function refreshFromStorage(mode: LearningMode) {
  const current = usePreferences.getState();
  if (current.mode !== mode) return;
  if (mode === 'personal' || current.mode === mode) {
    const stored = readStoredPreferences(mode);
    if (stored) usePreferences.setState({ ...stored });
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener(auxiliaryEvents.restored, (event) => {
    const mode = (event as CustomEvent<{ mode?: LearningMode }>).detail?.mode;
    if (mode === 'personal' || mode === 'demo') refreshFromStorage(mode);
  });
  window.addEventListener(auxiliaryEvents.cleared, (event) => {
    const detail = (event as CustomEvent<{ mode?: LearningMode; resetPreferences?: boolean }>)
      .detail;
    if (!detail?.mode || detail.resetPreferences === false) return;
    const current = usePreferences.getState();
    if (current.mode !== detail.mode) return;
    usePreferences.setState({ ...defaultPreferencesSnapshot, profile: { ...DEFAULT_PROFILE } });
    if (detail.mode === 'personal') {
      writePreferencesMirror(detail.mode, defaultPreferencesSnapshot);
    }
  });
}

/** 全学習データの初期化で、表示・学習設定も既定値に戻す。 */
export function resetPreferences() {
  removeStoredPreferences('demo');
  writeStoredPreferences('personal', defaultPreferencesSnapshot, true);
  writeActiveMode('personal');
  usePreferences.setState({
    ...defaultPreferencesSnapshot,
    profile: { ...DEFAULT_PROFILE },
    mode: 'personal',
  });
}

/** 指定モードの補助設定だけを既定値に戻す。 */
export function resetPreferencesForMode(mode: LearningMode, certification?: CertificationCode) {
  const snapshot = {
    ...defaultPreferencesSnapshot,
    certification: certification ?? defaultPreferencesSnapshot.certification,
    profile: { ...DEFAULT_PROFILE },
  };
  if (certification) writeStoredPreferences(mode, snapshot, mode === 'personal');
  else removeStoredPreferences(mode);
  if (usePreferences.getState().mode === mode) {
    usePreferences.setState(snapshot);
    if (!certification && mode === 'personal') writePreferencesMirror(mode, snapshot);
  }
}
