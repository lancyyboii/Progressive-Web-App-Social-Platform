import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { useDispatch, useSelector } from 'react-redux';
import type { TypedUseSelectorHook } from 'react-redux';

// Slices
import authSlice from './slices/authSlice';
import appSlice from './slices/appSlice';
import postsSlice from './slices/postsSlice';
import messagesSlice from './slices/messagesSlice';
import notificationsSlice from './slices/notificationsSlice';
import storiesSlice from './slices/storiesSlice';
import callSlice from './slices/callSlice';

// API
import { api } from './api';

export const store = configureStore({
  reducer: {
    auth: authSlice,
    app: appSlice,
    posts: postsSlice,
    messages: messagesSlice,
    notifications: notificationsSlice,
    stories: storiesSlice,
    call: callSlice,
    api: api.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['persist/PERSIST', 'persist/REHYDRATE'],
        ignoredPaths: ['api'],
      },
    })
    .concat(api.middleware),
  devTools: import.meta.env.MODE !== 'production',
});

// Setup listeners for RTK Query
setupListeners(store.dispatch);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// Typed hooks
export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;