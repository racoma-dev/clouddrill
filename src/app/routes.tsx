import { lazy, type ComponentType } from 'react';
import type { RouteObject } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';

const NotFound = lazy(() => import('./pages/not-found'));

export type RouteHandle = { title: string; description?: string };

function screen(path: string, title: string, Page: ComponentType): RouteObject {
  const handle: RouteHandle = { title };
  return path === '/'
    ? { index: true, element: <Page />, handle }
    : { path, element: <Page />, handle };
}

const Welcome = lazy(() => import('@/features/onboarding/welcome-page'));
const Start = lazy(() => import('@/features/onboarding/start-page'));
const StartPlan = lazy(() => import('@/features/onboarding/plan-page'));
const Certifications = lazy(() => import('@/features/onboarding/certifications-page'));
const Diagnosis = lazy(() => import('@/features/onboarding/diagnosis-page'));
const Demo = lazy(() => import('@/features/onboarding/demo-page'));
const Dashboard = lazy(() => import('@/features/dashboard/page'));
const Roadmap = lazy(() => import('@/features/roadmap/page'));
const PracticeSetup = lazy(() => import('@/features/quiz/setup-page'));
const PracticeSession = lazy(() => import('@/features/quiz/session-page'));
const PracticeResult = lazy(() => import('@/features/quiz/result-page'));
const MockList = lazy(() => import('@/features/mock-exam/list-page'));
const MockSession = lazy(() => import('@/features/mock-exam/session-page'));
const MockResult = lazy(() => import('@/features/mock-exam/result-page'));
const MockHistory = lazy(() => import('@/features/mock-exam/history-page'));
const Services = lazy(() => import('@/features/dictionary/list-page'));
const ServiceDetail = lazy(() => import('@/features/dictionary/detail-page'));
const Comparisons = lazy(() => import('@/features/comparison/list-page'));
const ComparisonDetail = lazy(() => import('@/features/comparison/detail-page'));
const Diagrams = lazy(() => import('@/features/architecture/list-page'));
const DiagramSession = lazy(() => import('@/features/architecture/detail-page'));
const Flashcards = lazy(() => import('@/features/flashcards/page'));
const Lessons = lazy(() => import('@/features/lessons/list-page'));
const LessonDetail = lazy(() => import('@/features/lessons/detail-page'));
const Domains = lazy(() => import('@/features/domains/list-page'));
const DomainDetail = lazy(() => import('@/features/domains/detail-page'));
const Questions = lazy(() => import('@/features/questions/list-page'));
const QuestionDetail = lazy(() => import('@/features/questions/detail-page'));
const Review = lazy(() => import('@/features/review/review-page'));
const WrongQuestions = lazy(() => import('@/features/review/wrong-page'));
const Bookmarks = lazy(() => import('@/features/review/bookmarks-page'));
const Analytics = lazy(() => import('@/features/review/analytics-page'));
const Calendar = lazy(() => import('@/features/statistics/calendar-page'));
const Statistics = lazy(() => import('@/features/statistics/stats-page'));
const Plan = lazy(() => import('@/features/statistics/plan-page'));
const Achievements = lazy(() => import('@/features/achievements/page'));
const Notes = lazy(() => import('@/features/notes/notes-page'));
const Settings = lazy(() => import('@/features/settings/settings-page'));
const DataManagement = lazy(() => import('@/features/settings/data-page'));
const Help = lazy(() => import('@/features/settings/help-page'));
const References = lazy(() => import('@/features/settings/references-page'));

const pages: RouteObject[] = [
  screen('/', 'ダッシュボード', Dashboard),
  screen('welcome', 'ようこそ', Welcome),
  screen('start', '学習の目標', Start),
  screen('start/plan', '1日の進め方', StartPlan),
  screen('certifications', '資格の選択', Certifications),
  screen('diagnosis', '初回実力診断', Diagnosis),
  screen('roadmap', '学習ロードマップ', Roadmap),
  screen('plan', '学習計画', Plan),
  screen('practice', '問題演習', PracticeSetup),
  screen('practice/session', '演習中', PracticeSession),
  screen('practice/result', '演習結果', PracticeResult),
  screen('exams', '模擬試験', MockList),
  screen('exams/history', '模擬試験の履歴', MockHistory),
  screen('exams/:examId', '模擬試験の受験', MockSession),
  screen('exams/:examId/result', '模擬試験の結果', MockResult),
  screen('demo', 'デモモード', Demo),
  screen('domains', '分野別学習', Domains),
  screen('domains/:domainId', '分野の詳細', DomainDetail),
  screen('analytics', '弱点分析', Analytics),
  screen('calendar', '学習カレンダー', Calendar),
  screen('stats', '学習統計', Statistics),
  screen('statistics', '学習統計', Statistics),
  screen('achievements', '実績', Achievements),
  screen('review', '復習', Review),
  screen('review/wrong', '間違えた問題', WrongQuestions),
  screen('wrong', '間違えた問題', WrongQuestions),
  screen('mistakes', '間違えた問題', WrongQuestions),
  screen('questions', '問題一覧', Questions),
  screen('questions/:questionId', '問題の詳細', QuestionDetail),
  screen('bookmarks', 'ブックマーク', Bookmarks),
  screen('notes', '学習ノート', Notes),
  screen('services', 'サービス図鑑', Services),
  screen('services/:serviceId', 'サービスの詳細', ServiceDetail),
  screen('compare', 'サービス比較', Comparisons),
  screen('compare/:comparisonId', '比較の詳細', ComparisonDetail),
  screen('comparisons', 'サービス比較', Comparisons),
  screen('comparisons/:comparisonId', '比較の詳細', ComparisonDetail),
  screen('diagrams', '構成図学習', Diagrams),
  screen('diagrams/:diagramId', '構成図の演習', DiagramSession),
  screen('flashcards', '単語カード', Flashcards),
  screen('flashcards/run', '単語カードの演習', Flashcards),
  screen('lessons', 'ミニレッスン', Lessons),
  screen('lessons/:lessonId', 'レッスン', LessonDetail),
  screen('settings', '設定', Settings),
  screen('settings/data', 'データ管理', DataManagement),
  screen('data', 'データ管理', DataManagement),
  screen('help', 'ヘルプ', Help),
  screen('references', '参考資料', References),
];

if (import.meta.env.DEV) {
  const UiKit = lazy(() => import('./pages/ui-kit'));
  pages.push({ path: 'ui-kit', element: <UiKit />, handle: { title: 'UI部品一覧' } });
}

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      ...pages,
      { path: '*', element: <NotFound />, handle: { title: 'ページが見つかりません' } },
    ],
  },
];
