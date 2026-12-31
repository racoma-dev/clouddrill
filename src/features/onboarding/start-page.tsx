import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/shared/page-header';
import { switchExam, timeZone } from '@/app/learning';
import { usePreferences, type ThemePreference } from '@/app/preferences';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioItem } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Panel } from '@/components/ui/panel';
import { getDateKey } from '@/domain/scheduling';
import { useLearningContext } from '@/stores/learning-context';
import { StatusNotice } from '@/components/shared/status-notice';
import { saveGoal } from './goals';

const experiences = [
  'クラウドに触れたことがない',
  '用語を聞いたことがある',
  '学習を始めて少し手を動かした',
  '業務や個人開発でAWSを使っている',
  'AWS認定の受験経験がある',
];
const purposes = ['資格の取得', '業務で必要', '基礎の学び直し', '就職や転職の準備'];

export default function StartPage() {
  const navigate = useNavigate();
  const { certification, theme, setTheme, profile, setProfile, completeOnboarding } =
    usePreferences();
  const [exam, setExam] = useState<string>(certification === 'SAA-C03' ? 'saa-c03' : 'clf-c02');
  const [experience, setExperience] = useState(
    profile.experience === null ? '' : String(profile.experience),
  );
  const [examDate, setExamDate] = useState('');
  const [minutes, setMinutes] = useState('20');
  const [questions, setQuestions] = useState(String(profile.dailyQuestions));
  const [purpose, setPurpose] = useState(profile.purpose ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [today] = useState(() => getDateKey(Date.now(), timeZone));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      setProfile({
        experience: experience === '' ? null : Number(experience),
        purpose: purpose || null,
        dailyQuestions: Math.min(200, Math.max(1, Math.round(Number(questions)) || 10)),
      });
      const goal = {
        examDate: examDate >= today ? examDate : null,
        minutes: Number(minutes),
        studyDays: [0, 1, 2, 3, 4, 5, 6],
      };
      // 両方を選んだ場合は資格ごとに目標を保存し、最後は CLF を表示する。
      for (const id of exam === 'both' ? ['saa-c03', 'clf-c02'] : [exam]) {
        switchExam(id);
        if (useLearningContext.getState().context.examId === id) await saveGoal(goal);
      }
      completeOnboarding();
      navigate('/start/plan');
    } catch (error) {
      console.error(error);
      setFailed(true);
      setBusy(false);
    }
  };
  const skip = () => {
    completeOnboarding();
    navigate('/');
  };

  return (
    <>
      <PageHeader
        title="学習の目標を決める"
        description="あとから設定で変更できます。すべて端末内に保存し、個人情報は入力しません。"
        actions={
          <Button variant="ghost" onClick={skip}>
            あとで設定する
          </Button>
        }
      />
      <form onSubmit={submit} className="flex flex-col gap-6">
        <Panel title="学習する資格">
          <RadioGroup aria-label="学習する資格" value={exam} onValueChange={setExam}>
            <RadioItem value="clf-c02" label="CLF-C02 Cloud Practitioner" />
            <RadioItem value="saa-c03" label="SAA-C03 Solutions Architect - Associate" />
            <RadioItem value="both" label="両方（上部の切り替えでいつでも選べます）" />
          </RadioGroup>
        </Panel>
        <Panel title="AWSの経験（任意）">
          <RadioGroup aria-label="AWSの経験" value={experience} onValueChange={setExperience}>
            {experiences.map((label, index) => (
              <RadioItem key={label} value={String(index)} label={label} />
            ))}
          </RadioGroup>
        </Panel>
        <Panel title="予定と目標">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="受験予定日（任意）">
              {(control) => (
                <Input
                  {...control}
                  type="date"
                  min={today}
                  value={examDate}
                  onChange={(event) => setExamDate(event.target.value)}
                />
              )}
            </Field>
            <Field label="1日の学習時間（分）">
              {(control) => (
                <Input
                  {...control}
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={1440}
                  required
                  value={minutes}
                  onChange={(event) => setMinutes(event.target.value)}
                />
              )}
            </Field>
            <Field label="1日の目標問題数">
              {(control) => (
                <Input
                  {...control}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={200}
                  required
                  value={questions}
                  onChange={(event) => setQuestions(event.target.value)}
                />
              )}
            </Field>
          </div>
        </Panel>
        <Panel title="学習の目的（任意）">
          <RadioGroup aria-label="学習の目的" value={purpose} onValueChange={setPurpose}>
            {purposes.map((label) => (
              <RadioItem key={label} value={label} label={label} />
            ))}
          </RadioGroup>
        </Panel>
        <Panel title="テーマ">
          <RadioGroup
            aria-label="テーマ"
            value={theme}
            onValueChange={(value) => setTheme(value as ThemePreference)}
          >
            <RadioItem value="system" label="端末の設定に合わせる" />
            <RadioItem value="light" label="ライト" />
            <RadioItem value="dark" label="ダーク" />
          </RadioGroup>
        </Panel>
        {failed && <StatusNotice tone="error" title="設定を保存できませんでした" live />}
        <Button type="submit" variant="primary" size="lg" className="self-start" loading={busy}>
          次へ
          <ArrowRight aria-hidden className="size-5" />
        </Button>
      </form>
    </>
  );
}
