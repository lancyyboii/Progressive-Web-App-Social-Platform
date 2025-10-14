import { useState, useEffect, useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@store/index';
import { setOnlineStatus, selectIsOnline } from '@store/slices/appSlice';

interface NetworkInformation extends EventTarget {
  downlink?: number;
  effectiveType?: '2g' | '3g' | '4g' | 'slow-2g';
  rtt?: number;
  saveData?: boolean;
}

interface NavigatorWithConnection extends Navigator {
  connection?: NetworkInformation;
  mozConnection?: NetworkInformation;
  webkitConnection?: NetworkInformation;
}

export const useNetworkStatus = () => {
  const dispatch = useAppDispatch();
  const isOnline = useAppSelector(selectIsOnline);
  const [connectionType, setConnectionType] = useState<string>('unknown');
  const [isSlowConnection, setIsSlowConnection] = useState(false);
  const [downlink, setDownlink] = useState<number | undefined>();
  const [rtt, setRtt] = useState<number | undefined>();

  const updateNetworkInfo = useCallback(() => {
    const nav = navigator as NavigatorWithConnection;
    const connection = nav.connection || nav.mozConnection || nav.webkitConnection;

    if (connection) {
      setConnectionType(connection.effectiveType || 'unknown');
      setDownlink(connection.downlink);
      setRtt(connection.rtt);
      
      // Consider connection slow if it's 2g or slow-2g, or if downlink is very low
      const isSlow = connection.effectiveType === '2g' || 
                    connection.effectiveType === 'slow-2g' ||
                    (connection.downlink && connection.downlink < 0.5);
      setIsSlowConnection(!!isSlow);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      dispatch(setOnlineStatus(true));
      updateNetworkInfo();
    };

    const handleOffline = () => {
      dispatch(setOnlineStatus(false));
    };

    const handleConnectionChange = () => {
      updateNetworkInfo();
    };

    // Set initial online status
    dispatch(setOnlineStatus(navigator.onLine));
    updateNetworkInfo();

    // Listen for online/offline events
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Listen for connection changes
    const nav = navigator as NavigatorWithConnection;
    const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
    
    if (connection) {
      connection.addEventListener('change', handleConnectionChange);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      
      if (connection) {
        connection.removeEventListener('change', handleConnectionChange);
      }
    };
  }, [dispatch, updateNetworkInfo]);

  const pingServer = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch('/api/ping', {
        method: 'HEAD',
        cache: 'no-cache',
      });
      return response.ok;
    } catch {
      return false;
    }
  }, []);

  const getConnectionQuality = useCallback((): 'excellent' | 'good' | 'poor' | 'offline' => {
    if (!isOnline) return 'offline';
    
    if (connectionType === '4g' && downlink && downlink > 2) return 'excellent';
    if (connectionType === '4g' || (downlink && downlink > 1)) return 'good';
    return 'poor';
  }, [isOnline, connectionType, downlink]);

  return {
    isOnline,
    connectionType,
    isSlowConnection,
    downlink,
    rtt,
    connectionQuality: getConnectionQuality(),
    pingServer,
    updateNetworkInfo,
  };
};