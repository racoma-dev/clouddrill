import { MotionConfig } from 'motion/react';
import { createHashRouter, RouterProvider } from 'react-router-dom';
import { ErrorBoundary } from '@/components/shared/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { usePreferences } from './preferences';
import { routes } from './routes';
import './learning';
import { useApplyPreferences } from './use-apply-preferences';

// どの静的ホスティングでも再読み込みできるよう、ハッシュ形式のURLを使う。
const router = createHashRouter(routes);

export function App() {
  useApplyPreferences();
  const reduceMotion = usePreferences((state) => state.reduceMotion);
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
        <TooltipProvider delayDuration={300}>
          <RouterProvider router={router} />
          <Toaster />
        </TooltipProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
