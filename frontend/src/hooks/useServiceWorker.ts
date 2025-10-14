import { useState, useEffect, useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@store/index';
import { setServiceWorkerUpdate, selectServiceWorkerUpdate } from '@store/slices/appSlice';
import toast from 'react-hot-toast';

export const useServiceWorker = () => {
  const dispatch = useAppDispatch();
  const serviceWorkerUpdate = useAppSelector(selectServiceWorkerUpdate);
  const [isUpdating, setIsUpdating] = useState(false);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      // VitePWA handles registration automatically, we just listen for updates
      navigator.serviceWorker.ready.then((reg) => {
        setRegistration(reg);
        console.log('Service Worker ready:', reg);

        // Check for updates
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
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

        // Check if there's already an update waiting
        if (reg.waiting) {
          dispatch(setServiceWorkerUpdate(reg.waiting));
        }
      });

      // Listen for controller changes (when SW takes control)
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        window.location.reload();
      });
    }
  }, [dispatch]);

  const updateApp = useCallback(async () => {
    if (!serviceWorkerUpdate) return;

    setIsUpdating(true);
    try {
      // Tell the waiting service worker to skip waiting and become active
      serviceWorkerUpdate.postMessage({ type: 'SKIP_WAITING' });
      
      // The controllerchange event will trigger a page reload
      toast.success('Updating app...');
    } catch (error) {
      console.error('Failed to update app:', error);
      toast.error('Failed to update app');
    } finally {
      setIsUpdating(false);
    }
  }, [serviceWorkerUpdate]);

  const checkForUpdates = useCallback(async () => {
    if (registration) {
      try {
        await registration.update();
      } catch (error) {
        console.error('Failed to check for updates:', error);
      }
    }
  }, [registration]);

  return {
    updateAvailable: !!serviceWorkerUpdate,
    isUpdating,
    updateApp,
    checkForUpdates,
    registration,
  };
};