import { useEffect, useState } from 'react';

/** 経過時間表示用の現在時刻。画面の表示中だけ1秒ごとに進む。 */
export function useNow(running = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  return now;
}
