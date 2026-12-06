import { parseStudentInfo } from '@/utils/parser/student';
import { getStorageValue, setStorageValue } from '@/utils/storage';
import { enhancementsEnabled, setEnhancementsEnabled } from '@/utils/enhancements';
import { collapseLegacyFrames, restoreLegacyFrames } from './single-view-layout';

const REENABLE_BUTTON_ID = 'siase-plus-reenable';

/**
 * Con las mejoras apagadas («Ver SIASE original») este botón es la única forma de
 * volver a encenderlas desde el portal. Se agrega encima del header nativo sin
 * tocar sus enlaces ni formularios.
 */
export function mountReenableButton(frameDocument: Document): HTMLButtonElement {
  const existing = frameDocument.getElementById(REENABLE_BUTTON_ID);
  if (existing instanceof HTMLButtonElement) return existing;

  const button = frameDocument.createElement('button');
  button.id = REENABLE_BUTTON_ID;
  button.type = 'button';
  button.className = 'siase-plus-reenable';
  button.textContent = 'Activar Oh My SIASE';
  button.title = 'Volver al diseño de Oh My SIASE';
  button.addEventListener('click', () => {
    button.disabled = true;
    button.textContent = 'Activando…';
    void setEnhancementsEnabled(true).then(() => {
      (frameDocument.defaultView?.top ?? window.top)?.location.reload();
    });
  });
  frameDocument.body.append(button);
  return button;
}

export async function initializeTopFrame(frameDocument: Document): Promise<void> {
  if (window.name !== 'top') return;

  const enabled = await enhancementsEnabled();
  if (!enabled) {
    restoreLegacyFrames();
    frameDocument.body.classList.remove('siase-v2-top', 'siase-v2-top--chromeless');
    mountReenableButton(frameDocument);
    return;
  }

  frameDocument.getElementById(REENABLE_BUTTON_ID)?.remove();

  collapseLegacyFrames();
  const parsed = parseStudentInfo(frameDocument);
  const existing = await getStorageValue('studentInfo');
  const studentInfo = {
    ...existing,
    ...parsed,
    matricula: existing?.matricula || parsed.matricula
  };
  await setStorageValue('studentInfo', studentInfo);

  frameDocument.body.classList.add('siase-v2-top', 'siase-v2-top--chromeless');
  frameDocument.querySelectorAll('table.MenuLink').forEach((table) => {
    table.classList.add('siase-v2-native-header');
  });
  frameDocument.getElementById('siase-v2-header')?.remove();
}

void initializeTopFrame(document);
