import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth.js';
import { API_BASE_URL } from '../services/api.js';
import { SocketContext } from './socketContextValue.js';

function resolveSocketOrigin() {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL;
  }
  return API_BASE_URL.replace(/\/api\/v1\/?$/, '');
}

export function SocketProvider({ children }) {
  const { isAuthenticated, accessToken } = useAuth();
  const queryClient = useQueryClient();
  const socketRef = useRef(null);
  const seenEventIdsRef = useRef(new Set());
  const [socketInstance, setSocketInstance] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionState, setConnectionState] = useState('disconnected'); // disconnected | connecting | connected | reconnecting

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketInstance(null);
      setIsConnected(false);
      setConnectionState('disconnected');
      return undefined;
    }

    const origin = resolveSocketOrigin();
    setConnectionState('connecting');

    const socket = io(origin, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;
    setSocketInstance(socket);

    socket.on('connect', () => {
      setIsConnected(true);
      setConnectionState('connected');
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
      setConnectionState('disconnected');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionState('reconnecting');
    });

    socket.io.on('reconnect', () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['booking-detail'] });
      queryClient.invalidateQueries({ queryKey: ['handover-status'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['payment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['payment-refunds'] });
      queryClient.invalidateQueries({ queryKey: ['deposits'] });
      queryClient.invalidateQueries({ queryKey: ['deposit-detail'] });
      queryClient.invalidateQueries({ queryKey: ['deposit-ledger'] });
      queryClient.invalidateQueries({ queryKey: ['service-orders'] });
      queryClient.invalidateQueries({ queryKey: ['service-order-detail'] });
      queryClient.invalidateQueries({ queryKey: ['disputes'] });
    });

    const isFreshEvent = (payload) => {
      const eventId = payload?.eventId;
      if (!eventId) return true;
      const seen = seenEventIdsRef.current;
      if (seen.has(eventId)) return false;
      seen.add(eventId);
      if (seen.size > 200) {
        const oldest = seen.values().next().value;
        seen.delete(oldest);
      }
      return true;
    };

    socket.on('booking:updated', (payload) => {
      if (!isFreshEvent(payload)) return;
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      if (payload?.bookingId) {
        queryClient.invalidateQueries({ queryKey: ['booking-detail', payload.bookingId] });
        queryClient.invalidateQueries({ queryKey: ['handover-status', payload.bookingId] });
      }
      if (payload?.itemId) {
        queryClient.invalidateQueries({ queryKey: ['rental-availability', payload.itemId] });
        queryClient.invalidateQueries({ queryKey: ['rental-availability-check', payload.itemId] });
      } else {
        queryClient.invalidateQueries({ queryKey: ['rental-availability'] });
        queryClient.invalidateQueries({ queryKey: ['rental-availability-check'] });
      }
    });

    socket.on('handover:updated', (payload) => {
      if (!isFreshEvent(payload)) return;
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      if (payload?.bookingId) {
        queryClient.invalidateQueries({ queryKey: ['handover-status', payload.bookingId] });
        queryClient.invalidateQueries({ queryKey: ['booking-detail', payload.bookingId] });
      }
    });

    socket.on('deposit:updated', (payload) => {
      if (!isFreshEvent(payload)) return;
      queryClient.invalidateQueries({ queryKey: ['deposits'] });
      if (payload?.bookingId) {
        queryClient.invalidateQueries({ queryKey: ['deposit-detail', payload.bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-ledger', payload.bookingId] });
        queryClient.invalidateQueries({ queryKey: ['booking-detail', payload.bookingId] });
      }
    });

    socket.on('dispute:updated', (payload) => {
      if (!isFreshEvent(payload)) return;
      queryClient.invalidateQueries({ queryKey: ['disputes'] });
      queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
      queryClient.invalidateQueries({ queryKey: ['dispute-detail'] });
      if (payload?.bookingId) {
        queryClient.invalidateQueries({ queryKey: ['booking-detail', payload.bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-detail', payload.bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-ledger', payload.bookingId] });
      }
    });

    socket.on('payment:updated', (payload) => {
      if (!isFreshEvent(payload)) return;
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['deposits'] });
      queryClient.invalidateQueries({ queryKey: ['service-orders'] });
      if (payload?.paymentId) {
        queryClient.invalidateQueries({ queryKey: ['payment-detail', payload.paymentId] });
        queryClient.invalidateQueries({ queryKey: ['payment-refunds', payload.paymentId] });
      }
      if (payload?.bookingId) {
        queryClient.invalidateQueries({ queryKey: ['booking-detail', payload.bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-detail', payload.bookingId] });
        queryClient.invalidateQueries({ queryKey: ['deposit-ledger', payload.bookingId] });
      }
      if (payload?.serviceOrderId) {
        queryClient.invalidateQueries({ queryKey: ['service-order-detail', payload.serviceOrderId] });
      }
    });

    socket.on('connect_error', () => {
      setIsConnected(false);
      setConnectionState('reconnecting');
    });

    socket.on('notification:new', () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    socket.on('notification:unread-count', (payload) => {
      if (typeof payload?.unreadCount === 'number') {
        queryClient.setQueryData(['notifications', 'unread-count'], (prev) => {
          if (!prev) {
            return { success: true, data: { unreadCount: payload.unreadCount } };
          }
          return {
            ...prev,
            data: { ...(prev.data || {}), unreadCount: payload.unreadCount },
          };
        });
      } else {
        queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
      }
    });

    socket.on('conversation:updated', () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    });

    socket.on('message:new', (payload) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (payload?.conversationId) {
        queryClient.invalidateQueries({
          queryKey: ['conversation-messages', payload.conversationId],
        });
      }
    });

    socket.on('message:read', (payload) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (payload?.conversationId) {
        queryClient.invalidateQueries({
          queryKey: ['conversation-messages', payload.conversationId],
        });
      }
    });

    return () => {
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      setSocketInstance(null);
      setIsConnected(false);
      setConnectionState('disconnected');
    };
  }, [isAuthenticated, accessToken, queryClient]);

  const emitWithAck = useCallback((eventName, payload, timeoutMs = 6000) => {
    return new Promise((resolve, reject) => {
      const sock = socketRef.current;
      if (!sock || !sock.connected) {
        reject(new Error('Real-time socket is not connected.'));
        return;
      }

      const timer = setTimeout(() => {
        reject(new Error(`Socket acknowledgment timed out for ${eventName}`));
      }, timeoutMs);

      sock.emit(eventName, payload, (response) => {
        clearTimeout(timer);
        if (response?.ok) {
          resolve(response.data ?? response);
        } else {
          const err = new Error(response?.message || 'Real-time action failed');
          err.code = response?.code;
          reject(err);
        }
      });
    });
  }, []);

  const joinConversation = useCallback(
    (conversationId) => {
      if (!socketRef.current?.connected) return Promise.resolve(null);
      return emitWithAck('conversation:join', { conversationId }).catch(() => null);
    },
    [emitWithAck]
  );

  const leaveConversation = useCallback((conversationId) => {
    if (!socketRef.current?.connected) return;
    socketRef.current.emit('conversation:leave', { conversationId });
  }, []);

  const emitTypingStart = useCallback((conversationId) => {
    if (!socketRef.current?.connected) return;
    socketRef.current.emit('typing:start', { conversationId });
  }, []);

  const emitTypingStop = useCallback((conversationId) => {
    if (!socketRef.current?.connected) return;
    socketRef.current.emit('typing:stop', { conversationId });
  }, []);

  const value = useMemo(
    () => ({
      hasProvider: true,
      socket: socketInstance,
      isConnected,
      connectionState,
      emitWithAck,
      joinConversation,
      leaveConversation,
      emitTypingStart,
      emitTypingStop,
    }),
    [
      socketInstance,
      isConnected,
      connectionState,
      emitWithAck,
      joinConversation,
      leaveConversation,
      emitTypingStart,
      emitTypingStop,
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
