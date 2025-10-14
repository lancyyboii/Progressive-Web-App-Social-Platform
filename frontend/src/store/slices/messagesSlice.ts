import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import type { Message, Conversation } from '@/types/index';

interface TypingIndicator {
  conversationId: string;
  userId: string;
  username: string;
  timestamp: number;
}

interface MessagesState {
  conversations: Conversation[];
  activeConversation: string | null;
  messages: {
    [conversationId: string]: Message[];
  };
  isLoading: boolean;
  error: string | null;
  typingIndicators: TypingIndicator[];
  unreadCount: number;
  searchResults: Message[];
  isSearching: boolean;
}

const initialState: MessagesState = {
  conversations: [],
  activeConversation: null,
  messages: {},
  isLoading: false,
  error: null,
  typingIndicators: [],
  unreadCount: 0,
  searchResults: [],
  isSearching: false,
};

const messagesSlice = createSlice({
  name: 'messages',
  initialState,
  reducers: {
    // Conversations
    fetchConversationsStart: (state) => {
      state.isLoading = true;
      state.error = null;
    },
    fetchConversationsSuccess: (state, action: PayloadAction<Conversation[]>) => {
      state.isLoading = false;
      state.conversations = action.payload;
      state.unreadCount = action.payload.reduce((total, conv) => total + conv.unreadCount, 0);
      state.error = null;
    },
    fetchConversationsFailure: (state, action: PayloadAction<string>) => {
      state.isLoading = false;
      state.error = action.payload;
    },

    // Messages
    fetchMessagesStart: (state) => {
      state.isLoading = true;
      state.error = null;
    },
    fetchMessagesSuccess: (state, action: PayloadAction<{ conversationId: string; messages: Message[] }>) => {
      state.isLoading = false;
      state.messages[action.payload.conversationId] = action.payload.messages;
      state.error = null;
    },
    fetchMessagesFailure: (state, action: PayloadAction<string>) => {
      state.isLoading = false;
      state.error = action.payload;
    },

    // Real-time message handling
    receiveMessage: (state, action: PayloadAction<Message>) => {
      const message = action.payload;
      const conversationId = message.conversationId;

      // Add message to conversation
      if (!state.messages[conversationId]) {
        state.messages[conversationId] = [];
      }
      state.messages[conversationId].push(message);

      // Update conversation
      const conversation = state.conversations.find(c => c.id === conversationId);
      if (conversation) {
        conversation.lastMessage = message;
        conversation.updatedAt = message.createdAt;
        if (conversationId !== state.activeConversation) {
          conversation.unreadCount += 1;
          state.unreadCount += 1;
        }
      }

      // Sort conversations by last message time
      state.conversations.sort((a, b) => 
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    },

    sendMessage: (state, action: PayloadAction<Message>) => {
      const message = action.payload;
      const conversationId = message.conversationId;

      // Add message to conversation
      if (!state.messages[conversationId]) {
        state.messages[conversationId] = [];
      }
      state.messages[conversationId].push(message);

      // Update conversation
      const conversation = state.conversations.find(c => c.id === conversationId);
      if (conversation) {
        conversation.lastMessage = message;
        conversation.updatedAt = message.createdAt;
      }

      // Sort conversations by last message time
      state.conversations.sort((a, b) => 
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    },

    updateMessageDelivery: (state, action: PayloadAction<{ messageId: string; isDelivered: boolean }>) => {
      Object.values(state.messages).forEach(messages => {
        const message = messages.find(m => m.id === action.payload.messageId);
        if (message) {
          message.isDelivered = action.payload.isDelivered;
        }
      });
    },

    updateMessageRead: (state, action: PayloadAction<{ messageId: string; isRead: boolean }>) => {
      Object.values(state.messages).forEach(messages => {
        const message = messages.find(m => m.id === action.payload.messageId);
        if (message) {
          message.isRead = action.payload.isRead;
        }
      });
    },

    // Conversation management
    setActiveConversation: (state, action: PayloadAction<string | null>) => {
      state.activeConversation = action.payload;
      
      // Mark messages as read
      if (action.payload) {
        const conversation = state.conversations.find(c => c.id === action.payload);
        if (conversation && conversation.unreadCount > 0) {
          state.unreadCount -= conversation.unreadCount;
          conversation.unreadCount = 0;
        }
      }
    },

    createConversation: (state, action: PayloadAction<Conversation>) => {
      state.conversations.unshift(action.payload);
      state.messages[action.payload.id] = [];
    },

    updateConversation: (state, action: PayloadAction<Conversation>) => {
      const index = state.conversations.findIndex(c => c.id === action.payload.id);
      if (index !== -1) {
        state.conversations[index] = action.payload;
      }
    },

    deleteConversation: (state, action: PayloadAction<string>) => {
      state.conversations = state.conversations.filter(c => c.id !== action.payload);
      delete state.messages[action.payload];
      if (state.activeConversation === action.payload) {
        state.activeConversation = null;
      }
    },

    // Typing indicators
    addTypingIndicator: (state, action: PayloadAction<TypingIndicator>) => {
      const existing = state.typingIndicators.find(
        t => t.userId === action.payload.userId && t.conversationId === action.payload.conversationId
      );
      if (!existing) {
        state.typingIndicators.push(action.payload);
      }
    },

    removeTypingIndicator: (state, action: PayloadAction<{ userId: string; conversationId: string }>) => {
      state.typingIndicators = state.typingIndicators.filter(
        t => !(t.userId === action.payload.userId && t.conversationId === action.payload.conversationId)
      );
    },

    clearTypingIndicators: (state, action: PayloadAction<string>) => {
      state.typingIndicators = state.typingIndicators.filter(
        t => t.conversationId !== action.payload
      );
    },

    // Search
    searchMessagesStart: (state) => {
      state.isSearching = true;
      state.searchResults = [];
    },

    searchMessagesSuccess: (state, action: PayloadAction<Message[]>) => {
      state.isSearching = false;
      state.searchResults = action.payload;
    },

    searchMessagesFailure: (state) => {
      state.isSearching = false;
      state.searchResults = [];
    },

    clearSearchResults: (state) => {
      state.searchResults = [];
      state.isSearching = false;
    },

    // Utility
    markAllAsRead: (state) => {
      state.conversations.forEach(conversation => {
        conversation.unreadCount = 0;
      });
      state.unreadCount = 0;
    },

    clearError: (state) => {
      state.error = null;
    },

    resetMessages: () => {
      return initialState;
    },
  },
});

export const {
  fetchConversationsStart,
  fetchConversationsSuccess,
  fetchConversationsFailure,
  fetchMessagesStart,
  fetchMessagesSuccess,
  fetchMessagesFailure,
  receiveMessage,
  sendMessage,
  updateMessageDelivery,
  updateMessageRead,
  setActiveConversation,
  createConversation,
  updateConversation,
  deleteConversation,
  addTypingIndicator,
  removeTypingIndicator,
  clearTypingIndicators,
  searchMessagesStart,
  searchMessagesSuccess,
  searchMessagesFailure,
  clearSearchResults,
  markAllAsRead,
  clearError,
  resetMessages,
} = messagesSlice.actions;

export default messagesSlice.reducer;

// Selectors
export const selectConversations = (state: { messages: MessagesState }) => state.messages.conversations;
export const selectActiveConversation = (state: { messages: MessagesState }) => state.messages.activeConversation;
export const selectMessages = (conversationId: string) => (state: { messages: MessagesState }): Message[] =>
  state.messages.messages[conversationId] || [];
export const selectMessagesLoading = (state: { messages: MessagesState }) => state.messages.isLoading;
export const selectMessagesError = (state: { messages: MessagesState }) => state.messages.error;
export const selectTypingIndicators = (conversationId: string) => (state: { messages: MessagesState }): TypingIndicator[] =>
  state.messages.typingIndicators.filter(t => t.conversationId === conversationId);
export const selectUnreadCount = (state: { messages: MessagesState }) => state.messages.unreadCount;
export const selectSearchResults = (state: { messages: MessagesState }) => state.messages.searchResults;
export const selectIsSearching = (state: { messages: MessagesState }) => state.messages.isSearching;