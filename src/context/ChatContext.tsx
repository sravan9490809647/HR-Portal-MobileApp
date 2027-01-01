import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import {
  ChatConversation,
  ChatMessage,
  ChatUserSettings,
  PresenceEvent,
  TypingEvent,
} from '../types/chat';
import { chatApi } from '../services/api';
import { chatSocket } from '../services/chatSocket';
import {
  displayChatMessageNotification,
  initializeNotifications,
  playMessagePing,
  registerPushTokenIfAvailable,
  startBackgroundSyncService,
  stopBackgroundSyncService,
} from '../services/notificationService';
import { useAuth } from './AuthContext';

interface ChatContextValue {
  conversations: ChatConversation[];
  isLoadingConversations: boolean;
  totalUnread: number;
  connectionState: 'disconnected' | 'connecting' | 'connected';
  settings: ChatUserSettings;
  typingByConv: Record<number, TypingEvent[]>;
  activeConversationId: number | null;
  setActiveConversationId: (id: number | null) => void;
  refreshConversations: () => Promise<void>;
  refreshUnread: () => Promise<void>;
  updateSettings: (partial: Partial<ChatUserSettings>) => Promise<void>;
  updatePresenceLive: (pref: 'Online' | 'Offline', statusText?: string) => void;
}

const DEFAULT_SETTINGS: ChatUserSettings = {
  presencePreference: 'Online',
  customStatusText: '',
  soundNotifications: true,
  desktopNotifications: true,
  enterToSend: true,
  showReadReceipts: true,
  isEffectivelyOnline: false,
};

const ChatContext = createContext<ChatContextValue>({
  conversations: [],
  isLoadingConversations: true,
  totalUnread: 0,
  connectionState: 'disconnected',
  settings: DEFAULT_SETTINGS,
  typingByConv: {},
  activeConversationId: null,
  setActiveConversationId: () => {},
  refreshConversations: async () => {},
  refreshUnread: async () => {},
  updateSettings: async () => {},
  updatePresenceLive: () => {},
});

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [totalUnread, setTotalUnread] = useState(0);
  const [connectionState, setConnectionState] = useState<
    'disconnected' | 'connecting' | 'connected'
  >('disconnected');
  const [settings, setSettings] = useState<ChatUserSettings>(DEFAULT_SETTINGS);
  const [typingByConv, setTypingByConv] = useState<Record<number, TypingEvent[]>>({});
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);

  const activeConvRef = useRef<number | null>(null);
  const conversationsRef = useRef<ChatConversation[]>([]);
  const settingsRef = useRef<ChatUserSettings>(DEFAULT_SETTINGS);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const userIdRef = useRef<number>(0);
  const typingTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const notifiedMsgIds = useRef<Set<number>>(new Set());

  const notifyOnce = useCallback(
    (params: {
      messageId?: number;
      conversationId: number;
      senderName: string;
      conversationName?: string;
      body: string;
    }) => {
      if (params.messageId && notifiedMsgIds.current.has(params.messageId)) {
        return;
      }
      if (params.messageId) {
        notifiedMsgIds.current.add(params.messageId);
        // Keep bounded memory
        if (notifiedMsgIds.current.size > 200) {
          const first = notifiedMsgIds.current.values().next().value;
          if (first !== undefined) notifiedMsgIds.current.delete(first);
        }
      }
      displayChatMessageNotification({
        conversationId: params.conversationId,
        senderName: params.senderName,
        conversationName: params.conversationName,
        body: params.body,
      }).catch(() => {});
    },
    []
  );

  useEffect(() => {
    activeConvRef.current = activeConversationId;
  }, [activeConversationId]);
  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    userIdRef.current = user?.userId || 0;
  }, [user]);

  const refreshUnread = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await chatApi.getUnreadCount();
      setTotalUnread(res.totalUnread || 0);
    } catch {
      // ignore
    }
  }, [isAuthenticated]);

  const refreshConversations = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const list = await chatApi.getConversations();
      setConversations(list);
      const unread = list.reduce((sum, c) => sum + (c.isMuted ? 0 : c.unreadCount || 0), 0);
      setTotalUnread(unread);
      // Ensure SignalR is joined to every active conversation (including newly created ones)
      if (chatSocket.getConnectionState() === 'connected') {
        list.forEach((c) => {
          chatSocket.invoke('JoinConversation', c.id);
        });
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingConversations(false);
    }
  }, [isAuthenticated]);

  const loadSettings = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const s = await chatApi.getSettings();
      setSettings(s);
    } catch {
      // ignore
    }
  }, [isAuthenticated]);

  const updateSettings = async (partial: Partial<ChatUserSettings>) => {
    const merged = { ...settings, ...partial };
    setSettings(merged);
    try {
      const saved = await chatApi.saveSettings(partial);
      setSettings(saved);
    } catch {
      // keep optimistic
    }
  };

  const updatePresenceLive = (pref: 'Online' | 'Offline', statusText?: string) => {
    chatSocket.invoke('UpdatePresence', pref, statusText ?? null);
    setSettings((prev) => ({
      ...prev,
      presencePreference: pref,
      customStatusText: statusText !== undefined ? statusText : prev.customStatusText,
      isEffectivelyOnline: pref === 'Online',
    }));
  };

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
      if (nextState === 'active' && isAuthenticated) {
        chatSocket.connect();
        refreshConversations();
      }
    });
    return () => sub.remove();
  }, [isAuthenticated, refreshConversations]);

  useEffect(() => {
    if (!isAuthenticated) {
      setConversations([]);
      setTotalUnread(0);
      setTypingByConv({});
      stopBackgroundSyncService().catch(() => {});
      chatSocket.disconnect();
      return;
    }

    initializeNotifications().catch(() => {});
    // Always re-register FCM token on session start/app open so backend stays current
    registerPushTokenIfAvailable().catch(() => {});
    // Keep SignalR alive in background when possible
    startBackgroundSyncService().catch(() => {});
    chatSocket.connect();
    refreshConversations();
    loadSettings();

    // Gentle heartbeat: reconnect SignalR if Android briefly drops the socket in background
    const keepAliveTimer = setInterval(() => {
      if (chatSocket.getConnectionState() === 'disconnected') {
        chatSocket.connect();
      }
    }, 12000);

    const unsubs = [
      chatSocket.on<'disconnected' | 'connecting' | 'connected'>('__state', (st) => {
        setConnectionState(st);
      }),
      chatSocket.on('__connected', () => {
        refreshConversations();
      }),
      chatSocket.on<ChatMessage>('MessageReceived', (msg) => {
        const isMine = msg.senderUserId === userIdRef.current;
        const isViewing = activeConvRef.current === msg.conversationId;
        const isAppBackgrounded = appStateRef.current !== 'active';

        // Trigger notification whenever app is not active OR user isn't viewing that chat
        if (!isMine && msg.messageType !== 'System') {
          const conv = conversationsRef.current.find((c) => c.id === msg.conversationId);
          if (!conv?.isMuted) {
            if (isAppBackgrounded || !isViewing) {
              notifyOnce({
                messageId: msg.id,
                conversationId: msg.conversationId,
                senderName: msg.senderName,
                conversationName: conv?.name,
                body:
                  msg.messageType === 'File'
                    ? `📎 ${msg.content || 'Sent an attachment'}`
                    : msg.messageType === 'Poll'
                    ? `📊 Poll: ${msg.content}`
                    : msg.content,
              });
            } else if (settingsRef.current.soundNotifications) {
              playMessagePing().catch(() => {});
            }
          }
        }
      }),
      chatSocket.on<any>('ConversationPreviewUpdated', (data) => {
        const isMine = data.senderUserId === userIdRef.current;
        const isAppBackgrounded = appStateRef.current !== 'active';
        const isViewing = activeConvRef.current === data.conversationId && !isAppBackgrounded;

        // Guarantee background notification even if a new conversation's group wasn't joined yet!
        if (!isMine && (isAppBackgrounded || !isViewing)) {
          const conv = conversationsRef.current.find((c) => c.id === data.conversationId);
          if (!conv?.isMuted) {
            notifyOnce({
              messageId: data.lastMessageId,
              conversationId: data.conversationId,
              senderName: data.lastMessageSenderName || conv?.name || 'New Message',
              conversationName: conv?.name,
              body: data.lastMessagePreview || 'Sent a message',
            });
          }
        }

        setConversations((prev) => {
          const idx = prev.findIndex((c) => c.id === data.conversationId);
          if (idx === -1) {
            refreshConversations();
            return prev;
          }
          const updated = [...prev];
          const conv = { ...updated[idx] };
          conv.lastMessageId = data.lastMessageId;
          conv.lastMessagePreview = data.lastMessagePreview;
          conv.lastMessageSenderName = data.lastMessageSenderName;
          conv.lastMessageAt = data.lastMessageAt;

          const isMine = data.senderUserId === userIdRef.current;
          const isViewing =
            activeConvRef.current === data.conversationId &&
            appStateRef.current === 'active';
          if (!isMine && !isViewing) {
            conv.unreadCount = (conv.unreadCount || 0) + 1;
          }
          updated.splice(idx, 1);
          updated.unshift(conv);
          // Re-sort pinned items to top
          updated.sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            const ta = new Date(a.lastMessageAt || a.createdAt).getTime();
            const tb = new Date(b.lastMessageAt || b.createdAt).getTime();
            return tb - ta;
          });
          return updated;
        });
        refreshUnread();
      }),
      chatSocket.on('ConversationUpdated', () => {
        refreshConversations();
      }),
      chatSocket.on<{ conversationId: number }>('ConversationRemoved', (data) => {
        setConversations((prev) => prev.filter((c) => c.id !== data.conversationId));
        refreshUnread();
      }),
      chatSocket.on<PresenceEvent>('UserPresenceChanged', (ev) => {
        setConversations((prev) =>
          prev.map((c) => {
            let changed = false;
            let peer = c.peer;
            if (peer && peer.id === ev.userId) {
              peer = {
                ...peer,
                isOnline: ev.isOnline,
                customStatusText: ev.customStatusText ?? peer.customStatusText,
                lastSeenAt: ev.lastSeenAt ?? null,
              };
              changed = true;
            }
            const members = c.members.map((m) => {
              if (m.userId === ev.userId) {
                changed = true;
                return {
                  ...m,
                  isOnline: ev.isOnline,
                  customStatusText: ev.customStatusText ?? m.customStatusText,
                };
              }
              return m;
            });
            return changed ? { ...c, peer, members } : c;
          })
        );
      }),
      chatSocket.on<TypingEvent>('UserTyping', (ev) => {
        if (ev.userId === userIdRef.current) return;
        const key = `${ev.conversationId}:${ev.userId}`;
        const prevTimer = typingTimers.current.get(key);
        if (prevTimer) clearTimeout(prevTimer);

        setTypingByConv((prev) => {
          const list = (prev[ev.conversationId] || []).filter(
            (x) => x.userId !== ev.userId
          );
          if (ev.isTyping) list.push(ev);
          return { ...prev, [ev.conversationId]: list };
        });

        if (ev.isTyping) {
          const t = setTimeout(() => {
            setTypingByConv((prev) => ({
              ...prev,
              [ev.conversationId]: (prev[ev.conversationId] || []).filter(
                (x) => x.userId !== ev.userId
              ),
            }));
          }, 4000);
          typingTimers.current.set(key, t);
        }
      }),
    ];

    return () => {
      clearInterval(keepAliveTimer);
      unsubs.forEach((u) => u());
      typingTimers.current.forEach((t) => clearTimeout(t));
      typingTimers.current.clear();
    };
  }, [isAuthenticated, refreshConversations, refreshUnread, loadSettings, notifyOnce]);

  return (
    <ChatContext.Provider
      value={{
        conversations,
        isLoadingConversations,
        totalUnread,
        connectionState,
        settings,
        typingByConv,
        activeConversationId,
        setActiveConversationId,
        refreshConversations,
        refreshUnread,
        updateSettings,
        updatePresenceLive,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => useContext(ChatContext);
