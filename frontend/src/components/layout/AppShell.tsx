import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAppSelector } from '@store/index';
import { selectIsLoading } from '@store/slices/appSlice';
import { selectIsAuthenticated } from '@store/slices/authSlice';
import { Sidebar } from './Sidebar';
import { BottomNavigation } from './BottomNavigation';
import { TopBar } from './TopBar';
import { PWAInstallPrompt } from '../PWA/PWAInstallPrompt';
import { OfflineIndicator } from '../PWA/OfflineIndicator';
import { UpdatePrompt } from '../PWA/UpdatePrompt';
import { LoadingOverlay } from '../ui/LoadingOverlay';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const location = useLocation();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const isLoading = useAppSelector(selectIsLoading);

  // Routes that should not show navigation
  const hideNavRoutes = ['/login', '/register', '/call', '/stories'];
  const shouldHideNav = hideNavRoutes.some(route => location.pathname.startsWith(route));

  // Routes that should be full screen
  const fullScreenRoutes = ['/call', '/stories', '/ar-camera'];
  const isFullScreen = fullScreenRoutes.some(route => location.pathname.startsWith(route));

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 to-secondary-50 dark:from-gray-900 dark:to-gray-800">
        {children}
        <PWAInstallPrompt />
        <OfflineIndicator />
        <UpdatePrompt />
        <LoadingOverlay isVisible={isLoading} />
      </div>
    );
  }

  if (isFullScreen) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-black">
        {children}
        <OfflineIndicator />
        <UpdatePrompt />
        <LoadingOverlay isVisible={isLoading} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Desktop Layout */}
      <div className="hidden lg:flex h-screen">
        {/* Sidebar */}
        <div className="w-64 flex-shrink-0">
          <Sidebar />
        </div>
        
        {/* Main Content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {!shouldHideNav && <TopBar />}
          <main className="flex-1 overflow-y-auto">
            <div className="max-w-4xl mx-auto px-4 py-6">
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Mobile Layout */}
      <div className="lg:hidden min-h-screen">
        {!shouldHideNav && <TopBar />}
        
        <main className={`${!shouldHideNav ? 'pt-16 pb-20' : ''} min-h-screen`}>
          <div className="px-4 py-6">
            {children}
          </div>
        </main>
        
        {!shouldHideNav && <BottomNavigation />}
      </div>

      {/* PWA Components */}
      <PWAInstallPrompt />
      <OfflineIndicator />
      <UpdatePrompt />
      
      {/* Loading Overlay */}
      <LoadingOverlay isVisible={isLoading} />
    </div>
  );
};