import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAppDispatch, useAppSelector } from '@store/index';
import { selectUser, selectIsAuthenticated } from '@store/slices/authSlice';
import { receiveMessage, addTypingIndicator, removeTypingIndicator } from '@store/slices/messagesSlice';
import { addNotification } from '@store/slices/notificationsSlice';
import { receiveIncomingCall } from '@store/slices/callSlice';
import toast from 'react-hot-toast';

export const useSocket = () => {
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const socketRef = useRef<Socket | null>(null);

  // Initialize socket connection
  useEffect(() => {
    if (isAuthenticated && user) {
      const socket = io(window.location.origin, {
        auth: {
          userId: user.id,
          token: localStorage.getItem('token'),
        },
        transports: ['websocket', 'polling'],
      });

      socketRef.current = socket;

      // Connection events
      socket.on('connect', () => {
        console.log('Connected to server');
      });

      socket.on('disconnect', () => {
        console.log('Disconnected from server');
      });

      socket.on('connect_error', (error) => {
        console.error('Connection error:', error);
        toast.error('Connection lost. Trying to reconnect...');
      });

      // Message events
      socket.on('message:new', (message) => {
        dispatch(receiveMessage(message));
        
        // Show notification if not in the conversation
        if (Notification.permission === 'granted') {
          new Notification(`New message from ${message.sender.username}`, {
            body: message.content,
            icon: '/icons/icon-192x192.png',
            tag: `message-${message.id}`,
          });
        }
      });

      socket.on('message:typing', (data) => {
        dispatch(addTypingIndicator(data));
      });

      socket.on('message:stop-typing', (data) => {
        dispatch(removeTypingIndicator(data));
      });

      // Notification events
      socket.on('notification:new', (notification) => {
        dispatch(addNotification(notification));
        
        if (Notification.permission === 'granted') {
          new Notification(notification.title, {
            body: notification.message,
            icon: '/icons/icon-192x192.png',
            tag: `notification-${notification.id}`,
          });
        }
      });

      // Call events
      socket.on('call:incoming', (callData) => {
        dispatch(receiveIncomingCall(callData));
        
        if (Notification.permission === 'granted') {
          new Notification(`Incoming call from ${callData.caller.username}`, {
            body: 'Tap to answer',
            icon: '/icons/icon-192x192.png',
            tag: `call-${callData.id}`,
            requireInteraction: true,
          });
        }
      });

      // User status events
      socket.on('user:online', (userData) => {
        console.log(`${userData.username} is online`);
      });

      socket.on('user:offline', (userData) => {
        console.log(`${userData.username} is offline`);
      });

      return () => {
        socket.disconnect();
        socketRef.current = null;
      };
    }
  }, [isAuthenticated, user, dispatch]);

  // Socket event emitters
  const emitTyping = useCallback((conversationId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('message:typing', { conversationId });
    }
  }, []);

  const emitStopTyping = useCallback((conversationId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('message:stop-typing', { conversationId });
    }
  }, []);

  const joinConversation = useCallback((conversationId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('conversation:join', { conversationId });
    }
  }, []);

  const leaveConversation = useCallback((conversationId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('conversation:leave', { conversationId });
    }
  }, []);

  const initiateCall = useCallback((userId: string, type: 'video' | 'audio') => {
    if (socketRef.current) {
      socketRef.current.emit('call:initiate', { userId, type });
    }
  }, []);

  const acceptCall = useCallback((callId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('call:accept', { callId });
    }
  }, []);

  const rejectCall = useCallback((callId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('call:reject', { callId });
    }
  }, []);

  const endCall = useCallback((callId: string) => {
    if (socketRef.current) {
      socketRef.current.emit('call:end', { callId });
    }
  }, []);

  const sendSignal = useCallback((callId: string, signal: RTCSessionDescriptionInit | RTCIceCandidateInit) => {
    if (socketRef.current) {
      socketRef.current.emit('call:signal', { callId, signal });
    }
  }, []);

  return {
    socket: socketRef.current,
    isConnected: socketRef.current?.connected || false,
    
    // Message functions
    emitTyping,
    emitStopTyping,
    joinConversation,
    leaveConversation,
    
    // Call functions
    initiateCall,
    acceptCall,
    rejectCall,
    endCall,
    sendSignal,
  };
};