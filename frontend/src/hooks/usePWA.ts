import { useState, useEffect, useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@store/index';
import { 
  setInstalled, 
  setInstallPrompt, 
  setServiceWorkerUpdate,
  setOnlineStatus,
  selectIsInstalled,
  selectInstallPrompt,
  selectServiceWorkerUpdate,
  selectIsOnline
} from '@store/slices/appSlice';
import toast from 'react-hot-toast';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const usePWA = () => {
  const dispatch = useAppDispatch();
  const isInstalled = useAppSelector(selectIsInstalled);
  const installPrompt = useAppSelector(selectInstallPrompt);
  const serviceWorkerUpdate = useAppSelector(selectServiceWorkerUpdate);
  const isOnline = useAppSelector(selectIsOnline);

  const [isInstalling, setIsInstalling] = useState(false);

  // Check if app is installed
  useEffect(() => {
    const checkInstalled = () => {
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
      const isInWebAppiOS = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      const isInstalled = isStandalone || isInWebAppiOS;
      dispatch(setInstalled(isInstalled));
    };

    checkInstalled();
    window.addEventListener('appinstalled', checkInstalled);
    
    return () => {
      window.removeEventListener('appinstalled', checkInstalled);
    };
  }, [dispatch]);

  // Listen for install prompt
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: BeforeInstallPromptEvent) => {
      e.preventDefault();
      dispatch(setInstallPrompt(e));
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt as EventListener);
    
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt as EventListener);
    };
  }, [dispatch]);

  // Monitor online status
  useEffect(() => {
    const handleOnline = () => dispatch(setOnlineStatus(true));
    const handleOffline = () => dispatch(setOnlineStatus(false));

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [dispatch]);

  // Service worker update detection
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });

      navigator.serviceWorker.ready.then((registration) => {
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                dispatch(setServiceWorkerUpdate(newWorker));
                toast.success('App update available! Click to refresh.', {
                  duration: 10000,
                  id: 'sw-update',
                });
              }
            });
          }
        });
      });
    }
  }, [dispatch]);

  const installApp = useCallback(async () => {
    if (!installPrompt) return false;

    setIsInstalling(true);
    try {
      await (installPrompt as BeforeInstallPromptEvent).prompt();
      const { outcome } = await (installPrompt as BeforeInstallPromptEvent).userChoice;
      
      if (outcome === 'accepted') {
        dispatch(setInstallPrompt(null));
        toast.success('App installed successfully!');
        return true;
      } else {
        toast.error('Installation cancelled');
        return false;
      }
    } catch (error) {
      console.error('Installation failed:', error);
      toast.error('Installation failed');
      return false;
    } finally {
      setIsInstalling(false);
    }
  }, [installPrompt, dispatch]);

  const updateApp = useCallback(() => {
    if (serviceWorkerUpdate) {
      serviceWorkerUpdate.postMessage({ type: 'SKIP_WAITING' });
    }
  }, [serviceWorkerUpdate]);

  const canInstall = !isInstalled && !!installPrompt;
  const hasUpdate = !!serviceWorkerUpdate;

  return {
    // State
    isInstalled,
    isOnline,
    canInstall,
    hasUpdate,
    isInstalling,

    // Actions
    installApp,
    updateApp,
  };
};