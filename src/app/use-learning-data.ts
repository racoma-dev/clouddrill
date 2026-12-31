import { useCallback, useEffect, useState } from 'react';
import { isCurrentContext, useLearningContext } from '@/stores/learning-context';
import type { LearningContext } from '@/types/context';
import { useDataRevision } from './data-revision';

type State<T> = { data?: T; error?: Error; key?: string };

/**
 * 現在の資格とモードで非同期に読み込む。切り替え後に届いた古い結果は捨てる。
 * loader は描画のたびに作り直されるため、再読み込みの条件は deps で指定する。
 */
export function useLearningData<T>(
  loader: (context: LearningContext) => Promise<T>,
  deps: readonly unknown[] = [],
) {
  const context = useLearningContext((state) => state.context);
  const revision = useDataRevision((state) => state.revision);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State<T>>({});
  const key = JSON.stringify([context.generation, ...deps]);

  useEffect(() => {
    let active = true;
    const accept = () => active && isCurrentContext(context);
    loader(context).then(
      (data) => accept() && setState({ data, key }),
      (error: unknown) => {
        console.error(error);
        if (accept()) setState({ error: error as Error, key });
      },
    );
    return () => {
      active = false;
    };
    // loader の同一性ではなく key と revision で読み直す。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, revision, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const fresh = state.key === key;
  return {
    context,
    data: fresh ? state.data : undefined,
    error: fresh ? state.error : undefined,
    reload,
  };
}
