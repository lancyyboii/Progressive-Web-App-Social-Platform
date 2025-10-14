import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { User, Post, Comment, Message, Conversation, Notification, Story } from '@/types/index';
import type { RootState } from './index';

interface LoginCredentials {
  email: string;
  password: string;
  rememberMe?: boolean;
}

interface RegisterCredentials {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  displayName: string;
  acceptTerms: boolean;
}

interface CreatePostData {
  content: string;
  images?: File[];
  visibility: 'public' | 'friends' | 'private';
  tags?: string[];
  location?: string;
}

interface ApiResponse<T = unknown> {
  success: boolean;
  data: T;
  message?: string;
  error?: string;
}

const baseQuery = fetchBaseQuery({
  baseUrl: '/api',
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth.token;
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['User', 'Post', 'Comment', 'Message', 'Conversation', 'Notification', 'Story'],
  endpoints: (builder) => ({
    // Authentication
    login: builder.mutation<ApiResponse<{ user: User; token: string }>, LoginCredentials>({
      query: (credentials) => ({
        url: '/auth/login',
        method: 'POST',
        body: credentials,
      }),
      invalidatesTags: ['User'],
    }),

    register: builder.mutation<ApiResponse<{ user: User; token: string }>, RegisterCredentials>({
      query: (credentials) => ({
        url: '/auth/register',
        method: 'POST',
        body: credentials,
      }),
      invalidatesTags: ['User'],
    }),

    logout: builder.mutation<ApiResponse<null>, void>({
      query: () => ({
        url: '/auth/logout',
        method: 'POST',
      }),
      invalidatesTags: ['User', 'Post', 'Message', 'Notification'],
    }),

    // Users
    getProfile: builder.query<ApiResponse<User>, string>({
      query: (userId) => `/users/${userId}`,
      providesTags: ['User'],
    }),

    updateProfile: builder.mutation<ApiResponse<User>, Partial<User>>({
      query: (updates) => ({
        url: '/users/profile',
        method: 'PUT',
        body: updates,
      }),
      invalidatesTags: ['User'],
    }),

    searchUsers: builder.query<ApiResponse<User[]>, string>({
      query: (query) => `/users/search?q=${encodeURIComponent(query)}`,
      providesTags: ['User'],
    }),

    followUser: builder.mutation<ApiResponse<null>, string>({
      query: (userId) => ({
        url: `/users/${userId}/follow`,
        method: 'POST',
      }),
      invalidatesTags: ['User'],
    }),

    unfollowUser: builder.mutation<ApiResponse<null>, string>({
      query: (userId) => ({
        url: `/users/${userId}/unfollow`,
        method: 'POST',
      }),
      invalidatesTags: ['User'],
    }),

    // Posts
    getFeed: builder.query<ApiResponse<{ posts: Post[]; hasMore: boolean }>, { page: number; limit: number }>({
      query: ({ page, limit }) => `/posts/feed?page=${page}&limit=${limit}`,
      providesTags: ['Post'],
      serializeQueryArgs: ({ endpointName }) => {
        return endpointName;
      },
      merge: (currentCache, newItems, { arg }) => {
        if (arg.page === 1) {
          return newItems;
        }
        return {
          ...newItems,
          data: {
            ...newItems.data,
            posts: [...(currentCache.data?.posts || []), ...newItems.data.posts],
          },
        };
      },
      forceRefetch({ currentArg, previousArg }) {
        return currentArg?.page !== previousArg?.page;
      },
    }),

    createPost: builder.mutation<ApiResponse<Post>, CreatePostData>({
      query: (postData) => ({
        url: '/posts',
        method: 'POST',
        body: postData,
      }),
      invalidatesTags: ['Post'],
    }),

    likePost: builder.mutation<ApiResponse<null>, string>({
      query: (postId) => ({
        url: `/posts/${postId}/like`,
        method: 'POST',
      }),
      invalidatesTags: ['Post'],
    }),

    unlikePost: builder.mutation<ApiResponse<null>, string>({
      query: (postId) => ({
        url: `/posts/${postId}/unlike`,
        method: 'POST',
      }),
      invalidatesTags: ['Post'],
    }),

    deletePost: builder.mutation<ApiResponse<null>, string>({
      query: (postId) => ({
        url: `/posts/${postId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Post'],
    }),

    // Comments
    getComments: builder.query<ApiResponse<Comment[]>, string>({
      query: (postId) => `/posts/${postId}/comments`,
      providesTags: ['Comment'],
    }),

    createComment: builder.mutation<ApiResponse<Comment>, { postId: string; content: string }>({
      query: ({ postId, content }) => ({
        url: `/posts/${postId}/comments`,
        method: 'POST',
        body: { content },
      }),
      invalidatesTags: ['Comment', 'Post'],
    }),

    deleteComment: builder.mutation<ApiResponse<null>, { postId: string; commentId: string }>({
      query: ({ postId, commentId }) => ({
        url: `/posts/${postId}/comments/${commentId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Comment', 'Post'],
    }),

    // Messages
    getConversations: builder.query<ApiResponse<Conversation[]>, void>({
      query: () => '/messages/conversations',
      providesTags: ['Conversation'],
    }),

    getMessages: builder.query<ApiResponse<Message[]>, string>({
      query: (conversationId) => `/messages/conversations/${conversationId}`,
      providesTags: ['Message'],
    }),

    sendMessage: builder.mutation<ApiResponse<Message>, { conversationId: string; content: string; type?: string }>({
      query: ({ conversationId, content, type = 'text' }) => ({
        url: `/messages/conversations/${conversationId}`,
        method: 'POST',
        body: { content, type },
      }),
      invalidatesTags: ['Message', 'Conversation'],
    }),

    createConversation: builder.mutation<ApiResponse<Conversation>, { participantIds: string[] }>({
      query: (data) => ({
        url: '/messages/conversations',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['Conversation'],
    }),

    // Notifications
    getNotifications: builder.query<ApiResponse<Notification[]>, void>({
      query: () => '/notifications',
      providesTags: ['Notification'],
    }),

    markNotificationAsRead: builder.mutation<ApiResponse<null>, string>({
      query: (notificationId) => ({
        url: `/notifications/${notificationId}/read`,
        method: 'PUT',
      }),
      invalidatesTags: ['Notification'],
    }),

    markAllNotificationsAsRead: builder.mutation<ApiResponse<null>, void>({
      query: () => ({
        url: '/notifications/read-all',
        method: 'PUT',
      }),
      invalidatesTags: ['Notification'],
    }),

    // Stories
    getStories: builder.query<ApiResponse<Story[]>, void>({
      query: () => '/stories',
      providesTags: ['Story'],
    }),

    createStory: builder.mutation<ApiResponse<Story>, FormData>({
      query: (storyData) => ({
        url: '/stories',
        method: 'POST',
        body: storyData,
      }),
      invalidatesTags: ['Story'],
    }),

    viewStory: builder.mutation<ApiResponse<null>, string>({
      query: (storyId) => ({
        url: `/stories/${storyId}/view`,
        method: 'POST',
      }),
      invalidatesTags: ['Story'],
    }),

    deleteStory: builder.mutation<ApiResponse<null>, string>({
      query: (storyId) => ({
        url: `/stories/${storyId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Story'],
    }),

    // File Upload
    uploadFile: builder.mutation<ApiResponse<{ url: string; filename: string }>, FormData>({
      query: (formData) => ({
        url: '/upload',
        method: 'POST',
        body: formData,
      }),
    }),

    // Push Notifications
    subscribeToPush: builder.mutation<ApiResponse<null>, PushSubscription>({
      query: (subscription) => ({
        url: '/notifications/subscribe',
        method: 'POST',
        body: subscription,
      }),
    }),

    unsubscribeFromPush: builder.mutation<ApiResponse<null>, void>({
      query: () => ({
        url: '/notifications/unsubscribe',
        method: 'POST',
      }),
    }),
  }),
});

export const {
  // Authentication
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,

  // Users
  useGetProfileQuery,
  useUpdateProfileMutation,
  useSearchUsersQuery,
  useFollowUserMutation,
  useUnfollowUserMutation,

  // Posts
  useGetFeedQuery,
  useCreatePostMutation,
  useLikePostMutation,
  useUnlikePostMutation,
  useDeletePostMutation,

  // Comments
  useGetCommentsQuery,
  useCreateCommentMutation,
  useDeleteCommentMutation,

  // Messages
  useGetConversationsQuery,
  useGetMessagesQuery,
  useSendMessageMutation,
  useCreateConversationMutation,

  // Notifications
  useGetNotificationsQuery,
  useMarkNotificationAsReadMutation,
  useMarkAllNotificationsAsReadMutation,

  // Stories
  useGetStoriesQuery,
  useCreateStoryMutation,
  useViewStoryMutation,
  useDeleteStoryMutation,

  // File Upload
  useUploadFileMutation,

  // Push Notifications
  useSubscribeToPushMutation,
  useUnsubscribeFromPushMutation,
} = api;