import { useContext } from 'react';
import { SocketContext } from '../context/socketContextValue.js';

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    return {
      hasProvider: false,
      socket: null,
      isConnected: false,
      connectionState: 'disconnected',
      emitWithAck: async () => {
        throw new Error('Socket provider unavailable');
      },
      joinConversation: async () => null,
      leaveConversation: () => {},
      emitTypingStart: () => {},
      emitTypingStop: () => {},
    };
  }
  return ctx;
}
