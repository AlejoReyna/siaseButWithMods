import { syncEnhancementsHint } from './cloak';
import { getStorageValue, setStorageValue } from './storage';

export async function enhancementsEnabled(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return true;
  const enabled = (await getStorageValue('siaseEnhancementsEnabled')) !== false;
  syncEnhancementsHint(enabled);
  return enabled;
}

export async function setEnhancementsEnabled(enabled: boolean): Promise<void> {
  syncEnhancementsHint(enabled);
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await setStorageValue('siaseEnhancementsEnabled', enabled);
}
