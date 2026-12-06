import { enhancementsEnabled } from '@/utils/enhancements';
import { describeSessionDocument } from '@/utils/session-trace';

async function traceSessionNavigation() {
  const frame = window === window.top ? 'raiz' : window.name;
  if (!['raiz', 'top', 'left', 'center'].includes(frame) || !(await enhancementsEnabled())) return;

  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  function log(event: string) {
    console.info(
      '[SIASE sesión]',
      JSON.stringify({
        event,
        frame,
        navigation: navigation?.type ?? 'desconocida',
        ...describeSessionDocument(document)
      })
    );
  }

  log('entrada');
  window.addEventListener('pagehide', () => log('salida'));
}

void traceSessionNavigation();
