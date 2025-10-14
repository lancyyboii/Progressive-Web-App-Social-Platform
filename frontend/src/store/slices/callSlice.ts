import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import type { VideoCall } from '@/types/index';

interface CallState {
  activeCall: VideoCall | null;
  incomingCall: VideoCall | null;
  isInCall: boolean;
  isConnecting: boolean;
  isMuted: boolean;
  isVideoEnabled: boolean;
  isSpeakerOn: boolean;
  callHistory: VideoCall[];
  error: string | null;
}

const initialState: CallState = {
  activeCall: null,
  incomingCall: null,
  isInCall: false,
  isConnecting: false,
  isMuted: false,
  isVideoEnabled: true,
  isSpeakerOn: false,
  callHistory: [],
  error: null,
};

const callSlice = createSlice({
  name: 'call',
  initialState,
  reducers: {
    initiateCall: (state, action: PayloadAction<VideoCall>) => {
      state.activeCall = action.payload;
      state.isConnecting = true;
      state.error = null;
    },
    receiveIncomingCall: (state, action: PayloadAction<VideoCall>) => {
      state.incomingCall = action.payload;
    },
    acceptCall: (state) => {
      if (state.incomingCall) {
        state.activeCall = state.incomingCall;
        state.incomingCall = null;
        state.isInCall = true;
        state.isConnecting = false;
      }
    },
    rejectCall: (state) => {
      state.incomingCall = null;
      state.error = null;
    },
    callConnected: (state) => {
      state.isInCall = true;
      state.isConnecting = false;
      state.error = null;
    },
    endCall: (state) => {
      if (state.activeCall) {
        state.callHistory.unshift({
          ...state.activeCall,
          endedAt: new Date(),
          status: 'ended'
        });
      }
      state.activeCall = null;
      state.incomingCall = null;
      state.isInCall = false;
      state.isConnecting = false;
      state.isMuted = false;
      state.isVideoEnabled = true;
      state.isSpeakerOn = false;
      state.error = null;
    },
    toggleMute: (state) => {
      state.isMuted = !state.isMuted;
    },
    toggleVideo: (state) => {
      state.isVideoEnabled = !state.isVideoEnabled;
    },
    toggleSpeaker: (state) => {
      state.isSpeakerOn = !state.isSpeakerOn;
    },
    updateCallStatus: (state, action: PayloadAction<VideoCall['status']>) => {
      if (state.activeCall) {
        state.activeCall.status = action.payload;
      }
    },
    setCallError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
      state.isConnecting = false;
    },
    clearCallError: (state) => {
      state.error = null;
    },
    addToCallHistory: (state, action: PayloadAction<VideoCall>) => {
      state.callHistory.unshift(action.payload);
    },
    clearCallHistory: (state) => {
      state.callHistory = [];
    },
  },
});

export const {
  initiateCall,
  receiveIncomingCall,
  acceptCall,
  rejectCall,
  callConnected,
  endCall,
  toggleMute,
  toggleVideo,
  toggleSpeaker,
  updateCallStatus,
  setCallError,
  clearCallError,
  addToCallHistory,
  clearCallHistory,
} = callSlice.actions;

export default callSlice.reducer;