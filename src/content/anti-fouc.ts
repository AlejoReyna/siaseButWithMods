import { cloakDocumentIfEnabled, revealDocument, syncEnhancementsHint } from '@/utils/cloak';
import { enhancementsEnabled } from '@/utils/enhancements';

const FAILSAFE_TIMEOUT_MS = 1800;

export function initializeAntiFouc(frameDocument: Document): void {
  const cloaked = cloakDocumentIfEnabled(frameDocument);
  if (!cloaked) return;

  const view = frameDocument.defaultView;
  const failsafe = view?.setTimeout(() => revealDocument(frameDocument), FAILSAFE_TIMEOUT_MS);

  void enhancementsEnabled()
    .then((enabled) => {
      syncEnhancementsHint(enabled, frameDocument);
      if (!enabled) {
        if (failsafe !== undefined) view?.clearTimeout(failsafe);
        revealDocument(frameDocument);
      }
    })
    .catch(() => {
      // Keep failsafe active if storage lookup fails.
    });
}

initializeAntiFouc(document);
