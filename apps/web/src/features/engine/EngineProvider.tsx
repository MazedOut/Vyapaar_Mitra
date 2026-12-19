// OWNER: Tirth (apps/web). Bootstraps ShopMemory, network status, and document.hidden animation pause.
import { useEffect, type ReactNode } from 'react';
import { useApp } from '../../app/Providers';
import { bindEngineStrings, bindEngineToast, loadShopMemory } from './useEngine';
import { engineStore } from './store';
import type { UiLang } from '../../i18n/strings';

export function EngineProvider({ uiLang, children }: { uiLang: UiLang; children: ReactNode }) {
  const { showToast } = useApp();

  useEffect(() => {
    bindEngineStrings(() => uiLang);
  }, [uiLang]);

  useEffect(() => {
    bindEngineToast(showToast);
  }, [showToast]);

  useEffect(() => {
    const s = engineStore.get();
    if (!s.memory && !s.memoryError) {
      void loadShopMemory();
    }

    const onOnline = () => engineStore.set({ online: true });
    const onOffline = () => engineStore.set({ online: false });
    const onVisibility = () => {
      document.documentElement.setAttribute('data-hidden', document.hidden ? 'true' : 'false');
    };
    onVisibility();

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <>{children}</>;
}
