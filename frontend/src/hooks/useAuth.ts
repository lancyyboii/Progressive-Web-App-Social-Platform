import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@store/index';
import { 
  loginStart, 
  loginSuccess, 
  loginFailure,
  registerStart,
  registerSuccess,
  registerFailure,
  logout,
  initializeAuth,
  selectAuth,
  selectUser,
  selectIsAuthenticated,
  selectAuthLoading,
  selectAuthError
} from '@store/slices/authSlice';
import { useLoginMutation, useRegisterMutation, useLogoutMutation } from '@store/api';
import type { LoginCredentials, RegisterCredentials } from '@/types/auth';
import toast from 'react-hot-toast';

interface ApiError {
  data?: {
    message?: string;
  };
  message?: string;
}

export const useAuth = () => {
  const dispatch = useAppDispatch();
  const auth = useAppSelector(selectAuth);
  const user = useAppSelector(selectUser);
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const isLoading = useAppSelector(selectAuthLoading);
  const error = useAppSelector(selectAuthError);

  const [loginMutation] = useLoginMutation();
  const [registerMutation] = useRegisterMutation();
  const [logoutMutation] = useLogoutMutation();

  const login = useCallback(async (credentials: LoginCredentials) => {
    try {
      dispatch(loginStart());
      const result = await loginMutation(credentials).unwrap();
      
      if (result.success) {
        dispatch(loginSuccess(result.data));
        toast.success('Welcome back!');
        return { success: true };
      } else {
        dispatch(loginFailure(result.message || 'Login failed'));
        toast.error(result.message || 'Login failed');
        return { success: false, error: result.message };
      }
    } catch (error: unknown) {
      const apiError = error as ApiError;
      const errorMessage = apiError?.data?.message || apiError?.message || 'Login failed';
      dispatch(loginFailure(errorMessage));
      toast.error(errorMessage);
      return { success: false, error: errorMessage };
    }
  }, [dispatch, loginMutation]);

  const register = useCallback(async (credentials: RegisterCredentials) => {
    try {
      dispatch(registerStart());
      const result = await registerMutation(credentials).unwrap();
      
      if (result.success) {
        dispatch(registerSuccess(result.data));
        toast.success('Account created successfully!');
        return { success: true };
      } else {
        dispatch(registerFailure(result.message || 'Registration failed'));
        toast.error(result.message || 'Registration failed');
        return { success: false, error: result.message };
      }
    } catch (error: unknown) {
      const apiError = error as ApiError;
      const errorMessage = apiError?.data?.message || apiError?.message || 'Registration failed';
      dispatch(registerFailure(errorMessage));
      toast.error(errorMessage);
      return { success: false, error: errorMessage };
    }
  }, [dispatch, registerMutation]);

  const logoutUser = useCallback(async () => {
    try {
      await logoutMutation().unwrap();
    } catch (error) {
      // Continue with logout even if API call fails
      console.warn('Logout API call failed:', error);
    } finally {
      dispatch(logout());
      toast.success('Logged out successfully');
    }
  }, [dispatch, logoutMutation]);

  const initialize = useCallback(() => {
    dispatch(initializeAuth());
  }, [dispatch]);

  return {
    // State
    user,
    isAuthenticated,
    isLoading,
    error,
    auth,

    // Actions
    login,
    register,
    logout: logoutUser,
    initialize,
  };
};