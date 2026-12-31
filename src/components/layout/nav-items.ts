import {
  Award,
  Bookmark,
  BookOpen,
  CalendarDays,
  CircleHelp,
  ClipboardCheck,
  ChartColumn,
  Database,
  FileText,
  FlaskConical,
  GraduationCap,
  Layers,
  LayoutDashboard,
  ListChecks,
  Map,
  Network,
  NotebookPen,
  RotateCcw,
  Scale,
  Search,
  Settings,
  Shapes,
  TrendingUp,
  Trophy,
  XCircle,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  path: string;
  label: string;
  /** 下部ナビ用の短い名前 */
  shortLabel: string;
  icon: LucideIcon;
  /** スマホの下部ナビに直接出す */
  primary?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  {
    path: '/',
    label: 'ダッシュボード',
    shortLabel: 'ホーム',
    icon: LayoutDashboard,
    primary: true,
  },
  { path: '/practice', label: '問題演習', shortLabel: '演習', icon: ListChecks, primary: true },
  { path: '/exams', label: '模擬試験', shortLabel: '模試', icon: ClipboardCheck, primary: true },
  { path: '/diagrams', label: '構成図学習', shortLabel: '構成図', icon: Network, primary: true },
  { path: '/review', label: '復習', shortLabel: '復習', icon: RotateCcw },
  { path: '/review/wrong', label: '間違えた問題', shortLabel: '間違い', icon: XCircle },
  { path: '/analytics', label: '弱点分析', shortLabel: '分析', icon: ChartColumn },
  { path: '/calendar', label: '学習カレンダー', shortLabel: 'カレンダー', icon: CalendarDays },
  { path: '/stats', label: '学習統計', shortLabel: '統計', icon: TrendingUp },
  { path: '/plan', label: '学習計画', shortLabel: '学習計画', icon: Map },
  { path: '/achievements', label: '実績', shortLabel: '実績', icon: Trophy },
  { path: '/services', label: 'サービス辞典', shortLabel: '辞典', icon: BookOpen },
  { path: '/domains', label: '分野別学習', shortLabel: '分野別学習', icon: Shapes },
  { path: '/questions', label: '問題一覧', shortLabel: '問題一覧', icon: Search },
  { path: '/bookmarks', label: 'ブックマーク', shortLabel: 'ブックマーク', icon: Bookmark },
  { path: '/notes', label: '学習ノート', shortLabel: '学習ノート', icon: NotebookPen },
  { path: '/compare', label: 'サービス比較', shortLabel: 'サービス比較', icon: Scale },
  { path: '/flashcards', label: '単語カード', shortLabel: '単語カード', icon: Layers },
  { path: '/lessons', label: 'ミニレッスン', shortLabel: 'ミニレッスン', icon: GraduationCap },
  { path: '/certifications', label: '資格の選択', shortLabel: '資格の選択', icon: Award },
  { path: '/settings', label: '設定', shortLabel: '設定', icon: Settings },
  { path: '/settings/data', label: 'データ管理', shortLabel: 'データ管理', icon: Database },
  { path: '/demo', label: 'デモモード', shortLabel: 'デモモード', icon: FlaskConical },
  { path: '/help', label: 'ヘルプ', shortLabel: 'ヘルプ', icon: CircleHelp },
  { path: '/references', label: '参考資料', shortLabel: '参考資料', icon: FileText },
];
