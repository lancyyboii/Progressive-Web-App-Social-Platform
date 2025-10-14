import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import type { Post, Comment } from '@/types/index';

interface PostsState {
  posts: Post[];
  isLoading: boolean;
  error: string | null;
  hasMore: boolean;
  page: number;
  createPost: {
    isLoading: boolean;
    error: string | null;
  };
  selectedPost: Post | null;
  comments: {
    [postId: string]: Comment[];
  };
  loadingComments: {
    [postId: string]: boolean;
  };
}

const initialState: PostsState = {
  posts: [],
  isLoading: false,
  error: null,
  hasMore: true,
  page: 1,
  createPost: {
    isLoading: false,
    error: null,
  },
  selectedPost: null,
  comments: {},
  loadingComments: {},
};

const postsSlice = createSlice({
  name: 'posts',
  initialState,
  reducers: {
    // Fetch posts
    fetchPostsStart: (state) => {
      state.isLoading = true;
      state.error = null;
    },
    fetchPostsSuccess: (state, action: PayloadAction<{ posts: Post[]; hasMore: boolean; page: number }>) => {
      state.isLoading = false;
      if (action.payload.page === 1) {
        state.posts = action.payload.posts;
      } else {
        state.posts = [...state.posts, ...action.payload.posts];
      }
      state.hasMore = action.payload.hasMore;
      state.page = action.payload.page;
      state.error = null;
    },
    fetchPostsFailure: (state, action: PayloadAction<string>) => {
      state.isLoading = false;
      state.error = action.payload;
    },

    // Create post
    createPostStart: (state) => {
      state.createPost.isLoading = true;
      state.createPost.error = null;
    },
    createPostSuccess: (state, action: PayloadAction<Post>) => {
      state.createPost.isLoading = false;
      state.posts.unshift(action.payload);
      state.createPost.error = null;
    },
    createPostFailure: (state, action: PayloadAction<string>) => {
      state.createPost.isLoading = false;
      state.createPost.error = action.payload;
    },

    // Like/Unlike post
    toggleLikeOptimistic: (state, action: PayloadAction<{ postId: string; userId: string }>) => {
      const post = state.posts.find(p => p.id === action.payload.postId);
      if (post) {
        if (post.isLiked) {
          post.isLiked = false;
          post.likesCount = Math.max(0, post.likesCount - 1);
        } else {
          post.isLiked = true;
          post.likesCount += 1;
        }
      }
    },
    toggleLikeRevert: (state, action: PayloadAction<{ postId: string; userId: string }>) => {
      // Revert optimistic update on failure
      const post = state.posts.find(p => p.id === action.payload.postId);
      if (post) {
        if (post.isLiked) {
          post.isLiked = false;
          post.likesCount = Math.max(0, post.likesCount - 1);
        } else {
          post.isLiked = true;
          post.likesCount += 1;
        }
      }
    },

    // Comments
    fetchCommentsStart: (state, action: PayloadAction<string>) => {
      state.loadingComments[action.payload] = true;
    },
    fetchCommentsSuccess: (state, action: PayloadAction<{ postId: string; comments: Comment[] }>) => {
      state.comments[action.payload.postId] = action.payload.comments;
      state.loadingComments[action.payload.postId] = false;
    },
    fetchCommentsFailure: (state, action: PayloadAction<string>) => {
      state.loadingComments[action.payload] = false;
    },
    addComment: (state, action: PayloadAction<{ postId: string; comment: Comment }>) => {
      if (!state.comments[action.payload.postId]) {
        state.comments[action.payload.postId] = [];
      }
      state.comments[action.payload.postId].push(action.payload.comment);
      
      // Update post comments count
      const post = state.posts.find(p => p.id === action.payload.postId);
      if (post) {
        post.commentsCount += 1;
      }
    },
    updateComment: (state, action: PayloadAction<{ postId: string; comment: Comment }>) => {
      const comments = state.comments[action.payload.postId];
      if (comments) {
        const index = comments.findIndex(c => c.id === action.payload.comment.id);
        if (index !== -1) {
          comments[index] = action.payload.comment;
        }
      }
    },
    deleteComment: (state, action: PayloadAction<{ postId: string; commentId: string }>) => {
      const comments = state.comments[action.payload.postId];
      if (comments) {
        state.comments[action.payload.postId] = comments.filter(c => c.id !== action.payload.commentId);
        
        // Update post comments count
        const post = state.posts.find(p => p.id === action.payload.postId);
        if (post) {
          post.commentsCount = Math.max(0, post.commentsCount - 1);
        }
      }
    },

    // Post management
    updatePost: (state, action: PayloadAction<Post>) => {
      const index = state.posts.findIndex(p => p.id === action.payload.id);
      if (index !== -1) {
        state.posts[index] = action.payload;
      }
    },
    deletePost: (state, action: PayloadAction<string>) => {
      state.posts = state.posts.filter(p => p.id !== action.payload);
      delete state.comments[action.payload];
      delete state.loadingComments[action.payload];
    },
    setSelectedPost: (state, action: PayloadAction<Post | null>) => {
      state.selectedPost = action.payload;
    },

    // Reset state
    resetPosts: (state) => {
      state.posts = [];
      state.page = 1;
      state.hasMore = true;
      state.error = null;
    },
    clearError: (state) => {
      state.error = null;
      state.createPost.error = null;
    },
  },
});

export const {
  fetchPostsStart,
  fetchPostsSuccess,
  fetchPostsFailure,
  createPostStart,
  createPostSuccess,
  createPostFailure,
  toggleLikeOptimistic,
  toggleLikeRevert,
  fetchCommentsStart,
  fetchCommentsSuccess,
  fetchCommentsFailure,
  addComment,
  updateComment,
  deleteComment,
  updatePost,
  deletePost,
  setSelectedPost,
  resetPosts,
  clearError,
} = postsSlice.actions;

export default postsSlice.reducer;

// Selectors
export const selectPosts = (state: { posts: PostsState }) => state.posts.posts;
export const selectPostsLoading = (state: { posts: PostsState }) => state.posts.isLoading;
export const selectPostsError = (state: { posts: PostsState }) => state.posts.error;
export const selectHasMorePosts = (state: { posts: PostsState }) => state.posts.hasMore;
export const selectCurrentPage = (state: { posts: PostsState }) => state.posts.page;
export const selectCreatePostState = (state: { posts: PostsState }) => state.posts.createPost;
export const selectSelectedPost = (state: { posts: PostsState }) => state.posts.selectedPost;
export const selectComments = (postId: string) => (state: { posts: PostsState }): Comment[] => 
  state.posts.comments[postId] || [];
export const selectCommentsLoading = (postId: string) => (state: { posts: PostsState }): boolean => 
  state.posts.loadingComments[postId] || false;