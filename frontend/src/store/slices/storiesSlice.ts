import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import type { Story } from '@/types/index';

interface StoriesState {
  stories: Story[];
  activeStory: Story | null;
  activeStoryIndex: number;
  isLoading: boolean;
  error: string | null;
  isViewing: boolean;
  viewedStories: string[];
}

const initialState: StoriesState = {
  stories: [],
  activeStory: null,
  activeStoryIndex: 0,
  isLoading: false,
  error: null,
  isViewing: false,
  viewedStories: JSON.parse(localStorage.getItem('viewedStories') || '[]'),
};

const storiesSlice = createSlice({
  name: 'stories',
  initialState,
  reducers: {
    fetchStoriesStart: (state) => {
      state.isLoading = true;
      state.error = null;
    },
    fetchStoriesSuccess: (state, action: PayloadAction<Story[]>) => {
      state.isLoading = false;
      state.stories = action.payload;
      state.error = null;
    },
    fetchStoriesFailure: (state, action: PayloadAction<string>) => {
      state.isLoading = false;
      state.error = action.payload;
    },
    addStory: (state, action: PayloadAction<Story>) => {
      state.stories.unshift(action.payload);
    },
    setActiveStory: (state, action: PayloadAction<{ story: Story; index: number }>) => {
      state.activeStory = action.payload.story;
      state.activeStoryIndex = action.payload.index;
      state.isViewing = true;
    },
    nextStory: (state) => {
      if (state.activeStoryIndex < state.stories.length - 1) {
        state.activeStoryIndex += 1;
        state.activeStory = state.stories[state.activeStoryIndex];
      } else {
        state.isViewing = false;
        state.activeStory = null;
      }
    },
    previousStory: (state) => {
      if (state.activeStoryIndex > 0) {
        state.activeStoryIndex -= 1;
        state.activeStory = state.stories[state.activeStoryIndex];
      }
    },
    closeStoryViewer: (state) => {
      state.isViewing = false;
      state.activeStory = null;
      state.activeStoryIndex = 0;
    },
    markStoryAsViewed: (state, action: PayloadAction<string>) => {
      if (!state.viewedStories.includes(action.payload)) {
        state.viewedStories.push(action.payload);
        localStorage.setItem('viewedStories', JSON.stringify(state.viewedStories));
      }
    },
    deleteStory: (state, action: PayloadAction<string>) => {
      state.stories = state.stories.filter(s => s.id !== action.payload);
      if (state.activeStory?.id === action.payload) {
        state.isViewing = false;
        state.activeStory = null;
      }
    },
    clearError: (state) => {
      state.error = null;
    },
  },
});

export const {
  fetchStoriesStart,
  fetchStoriesSuccess,
  fetchStoriesFailure,
  addStory,
  setActiveStory,
  nextStory,
  previousStory,
  closeStoryViewer,
  markStoryAsViewed,
  deleteStory,
  clearError,
} = storiesSlice.actions;

export default storiesSlice.reducer;