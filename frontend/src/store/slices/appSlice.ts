import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

// Inline type definitions to bypass import issues
type Theme = 'light' | 'dark' | 'system';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppState {
  theme: Theme;
  isOnline: boolean;
  isInstalled: boolean;
  installPrompt: BeforeInstallPromptEvent | null;
  serviceWorkerUpdate: ServiceWorker | null;
  backgroundSync: {
    isEnabled: boolean;
    pendingActions: { id: string; type: string; data: unknown }[];
  };
  notifications: {
    permission: NotificationPermission;
    enabled: boolean;
  };
  privacy: {
    analytics: boolean;
    crashReporting: boolean;
    locationSharing: boolean;
  };
  isSidebarOpen: boolean;
  isLoading: boolean;
}

const getInitialTheme = (): Theme => {
  const stored = localStorage.getItem('theme') as Theme;
  if (stored && ['light', 'dark', 'system'].includes(stored)) {
    return stored;
  }
  return 'system';
};

const initialState: AppState = {
  theme: getInitialTheme(),
  isOnline: navigator.onLine,
  isInstalled: false,
  installPrompt: null,
  serviceWorkerUpdate: null,
  backgroundSync: {
    isEnabled: true,
    pendingActions: [],
  },
  notifications: {
    permission: 'default',
    enabled: false,
  },
  privacy: {
    analytics: true,
    crashReporting: true,
    locationSharing: false,
  },
  isSidebarOpen: false,
  isLoading: false,
};

const appSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    setTheme: (state, action: PayloadAction<Theme>) => {
      state.theme = action.payload;
      localStorage.setItem('theme', action.payload);
    },
    setOnlineStatus: (state, action: PayloadAction<boolean>) => {
      state.isOnline = action.payload;
    },
    setInstalled: (state, action: PayloadAction<boolean>) => {
      state.isInstalled = action.payload;
    },
    setInstallPrompt: (state, action: PayloadAction<BeforeInstallPromptEvent | null>) => {
      state.installPrompt = action.payload;
    },
    setServiceWorkerUpdate: (state, action: PayloadAction<ServiceWorker | null>) => {
      state.serviceWorkerUpdate = action.payload;
    },
    addPendingAction: (state, action: PayloadAction<{ id: string; type: string; data: unknown }>) => {
      state.backgroundSync.pendingActions.push(action.payload);
    },
    removePendingAction: (state, action: PayloadAction<string>) => {
      state.backgroundSync.pendingActions = state.backgroundSync.pendingActions.filter(
        pendingAction => pendingAction.id !== action.payload
      );
    },
    clearPendingActions: (state) => {
      state.backgroundSync.pendingActions = [];
    },

    setNotificationPermission: (state, action: PayloadAction<NotificationPermission>) => {
      state.notifications.permission = action.payload;
      state.notifications.enabled = action.payload === 'granted';
    },


    setSidebarOpen: (state, action: PayloadAction<boolean>) => {
      state.isSidebarOpen = action.payload;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    toggleSidebar: (state) => {
      state.isSidebarOpen = !state.isSidebarOpen;
    },
  },
});

export const {
  setTheme,
  setOnlineStatus,
  setInstalled,
  setInstallPrompt,
  setServiceWorkerUpdate,
  addPendingAction,
  removePendingAction,
  clearPendingActions,
  setNotificationPermission,
  setSidebarOpen,
  setLoading,
  toggleSidebar,
} = appSlice.actions;

export default appSlice.reducer;

// Selectors
export const selectTheme = (state: { app: AppState }) => state.app.theme;
export const selectIsOnline = (state: { app: AppState }) => state.app.isOnline;
export const selectIsInstalled = (state: { app: AppState }) => state.app.isInstalled;
export const selectInstallPrompt = (state: { app: AppState }) => state.app.installPrompt;
export const selectServiceWorkerUpdate = (state: { app: AppState }) => state.app.serviceWorkerUpdate;
export const selectBackgroundSync = (state: { app: AppState }) => state.app.backgroundSync;
export const selectNotifications = (state: { app: AppState }) => state.app.notifications;
export const selectPrivacy = (state: { app: AppState }) => state.app.privacy;
export const selectIsSidebarOpen = (state: { app: AppState }) => state.app.isSidebarOpen;
export const selectIsLoading = (state: { app: AppState }) => state.app.isLoading;