import { create } from 'zustand';

/** DBを書き換えたあと、表示中の画面に読み直しを促す番号。 */
export const useDataRevision = create<{ revision: number; bump: () => void }>()((set) => ({
  revision: 0,
  bump: () => set((state) => ({ revision: state.revision + 1 })),
}));
