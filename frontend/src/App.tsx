import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from 'react-query';
import { Toaster } from 'react-hot-toast';

// Components
import { PWAInstallPrompt } from '@components/PWA/PWAInstallPrompt';
import { OfflineIndicator } from '@components/PWA/OfflineIndicator';
import { AppShell } from '@components/layout/AppShell';
import { ThemeProvider } from '@components/providers/ThemeProvider';
import { AuthProvider } from '@components/providers/AuthProvider';

// Pages
import { HomePage } from '@pages/Home';
import { LoginPage } from '@pages/Login';
import { RegisterPage } from '@pages/Register';
import { ProfilePage } from '@pages/Profile';
import { MessagesPage } from '@pages/Messages';
import { NotificationsPage } from '@pages/Notifications';
import { StoriesPage } from '@pages/Stories';
import { VideoCallPage } from '@pages/VideoCall';
import { ARFiltersPage } from '@pages/ARFilters';
import { SettingsPage } from '@pages/Settings';

// Hooks

import { useNetworkStatus } from '@hooks/useNetworkStatus';

// Styles
import '@styles/globals.css';

// Create React Query client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 3,
      staleTime: 5 * 60 * 1000, // 5 minutes
      cacheTime: 10 * 60 * 1000, // 10 minutes
    },
  },
});

function App() {
  const { isOnline } = useNetworkStatus();

  useEffect(() => {
    // Handle PWA install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      // Store the event for later use
      (window as Window & { deferredPrompt?: Event }).deferredPrompt = e;
    });

    // Handle app installed
    window.addEventListener('appinstalled', () => {
      console.log('PWA was installed');
    });

    // Handle visibility change for background sync
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && 'serviceWorker' in navigator) {
        navigator.serviceWorker.ready.then(() => {
          // Background sync would be handled by the service worker itself
          console.log('App became visible, service worker is ready');
        });
      }
    });

  }, []);

  return (
    <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <Router>
              <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300">
                {/* Offline Indicator */}
                {!isOnline && <OfflineIndicator />}
                
                {/* PWA Install Prompt */}
                <PWAInstallPrompt />
                
                {/* Main App Routes */}
                <Routes>
                  {/* Auth Routes */}
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  
                  {/* App Routes with Shell */}
                  <Route path="/*" element={
                    <AppShell>
                      <Routes>
                        <Route path="/" element={<HomePage />} />
                        <Route path="/profile/:userId?" element={<ProfilePage />} />
                        <Route path="/messages" element={<MessagesPage />} />
                        <Route path="/messages/:conversationId" element={<MessagesPage />} />
                        <Route path="/notifications" element={<NotificationsPage />} />
                        <Route path="/stories" element={<StoriesPage />} />
                        <Route path="/stories/:storyId" element={<StoriesPage />} />
                        <Route path="/video-call/:callId?" element={<VideoCallPage />} />
                        <Route path="/ar-filters" element={<ARFiltersPage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                      </Routes>
                    </AppShell>
                  } />
                </Routes>
                
                {/* Global Toast Notifications */}
                <Toaster
                  position="top-center"
                  toastOptions={{
                    duration: 4000,
                    style: {
                      background: 'rgb(var(--color-bg-secondary))',
                      color: 'rgb(var(--color-text-primary))',
                      border: '1px solid rgb(var(--color-secondary) / 0.2)',
                      borderRadius: '12px',
                      fontSize: '14px',
                      fontWeight: '500',
                    },
                    success: {
                      iconTheme: {
                        primary: 'rgb(var(--color-success))',
                        secondary: 'white',
                      },
                    },
                    error: {
                      iconTheme: {
                        primary: 'rgb(var(--color-error))',
                        secondary: 'white',
                      },
                    },
                  }}
                />
              </div>
            </Router>
          </AuthProvider>
        </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
