import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Alert,
  Image,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useCall } from '../context/CallContext';
import { chatApi } from '../services/api';
import { chatSocket } from '../services/chatSocket';
import { ChatMessage } from '../types/chat';
import { Avatar } from '../components/ui/Avatar';
import { GradientButton } from '../components/ui/GradientButton';
import { ChatRoomSkeleton } from '../components/ui/Skeleton';
import {
  formatFileSize,
  formatTime,
  isImageContentType,
  normalizePoll,
} from '../utils/formatters';
import { radius, spacing } from '../theme/theme';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '👏', '🎉', '🔥'];

export const ChatRoomScreen: React.FC = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const {
    conversations,
    typingByConv,
    setActiveConversationId,
    refreshConversations,
  } = useChat();
  const { activeCallsByConv, startCall, joinCall } = useCall();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const conversationId: number = route.params?.conversationId;

  const conversation = useMemo(
    () => conversations.find((c) => c.id === conversationId),
    [conversations, conversationId]
  );
  const activeCall = activeCallsByConv[conversationId];
  const typingUsers = typingByConv[conversationId] || [];

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [actionMsg, setActionMsg] = useState<ChatMessage | null>(null);

  // Poll modal
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState(['', '', '']);

  // Create Task modal
  const [taskMsg, setTaskMsg] = useState<ChatMessage | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState('Medium');

  const flatRef = useRef<FlatList>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadMessages = useCallback(async () => {
    try {
      const res = await chatApi.getMessages(conversationId, undefined, 60);
      setMessages(res.messages || []);
      const last = res.messages?.[res.messages.length - 1];
      if (last) {
        chatApi.markRead(conversationId, last.id).catch(() => {});
        refreshConversations().catch(() => {});
      }
    } catch {
      // ignore
    } finally {
      setLoadingMsgs(false);
    }
  }, [conversationId, refreshConversations]);

  useEffect(() => {
    setActiveConversationId(conversationId);
    chatSocket.invoke('JoinConversation', conversationId);
    loadMessages();

    const unsubs = [
      chatSocket.on<ChatMessage>('MessageReceived', (msg) => {
        if (msg.conversationId !== conversationId) return;
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
        );
        if (msg.senderUserId !== user?.userId) {
          chatApi.markRead(conversationId, msg.id).catch(() => {});
        }
        setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 80);
      }),
      chatSocket.on<any>('MessageEdited', (data) => {
        if (data.conversationId !== conversationId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.messageId
              ? { ...m, content: data.content, isEdited: true, editedAt: data.editedAt }
              : m
          )
        );
      }),
      chatSocket.on<any>('MessageDeleted', (data) => {
        if (data.conversationId !== conversationId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.messageId
              ? { ...m, isDeleted: true, content: 'This message was deleted' }
              : m
          )
        );
      }),
      chatSocket.on<any>('MessagePinned', (data) => {
        if (data.conversationId !== conversationId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.messageId ? { ...m, isPinned: data.isPinned } : m
          )
        );
      }),
      chatSocket.on<any>('MessageReactionsUpdated', (data) => {
        if (data.conversationId !== conversationId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.messageId ? { ...m, reactions: data.reactions } : m
          )
        );
      }),
      chatSocket.on<any>('PollUpdated', (data) => {
        if (data.conversationId !== conversationId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.messageId ? { ...m, metadataJson: data.metadataJson } : m
          )
        );
      }),
    ];

    return () => {
      setActiveConversationId(null);
      unsubs.forEach((u) => u());
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
    };
  }, [conversationId, loadMessages, setActiveConversationId, user?.userId]);

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned && !m.isDeleted),
    [messages]
  );

  const handleTextChange = (text: string) => {
    setDraft(text);
    chatSocket.invoke('SendTyping', conversationId, true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      chatSocket.invoke('SendTyping', conversationId, false);
    }, 1800);
  };

  const handleSend = async () => {
    const content = draft.trim();
    if (!content || sending) return;

    // Slash commands
    if (content === '/leaves') {
      setDraft('');
      try {
        const b = await chatApi.getSlashLeaveBalance();
        Alert.alert(
          `Leave Balance (${b.year})`,
          `Casual: ${b.casualLeave}\nSick: ${b.sickLeave}\nEarned: ${b.earnedLeave}\nOptional: ${b.optionalHoliday}`
        );
      } catch {}
      return;
    }
    if (content === '/holidays') {
      setDraft('');
      try {
        const list = await chatApi.getSlashHolidays();
        Alert.alert(
          'Upcoming Holidays',
          list.length
            ? list.map((h: any) => `• ${h.name} (${String(h.date).slice(0, 10)})`).join('\n')
            : 'No upcoming holidays.'
        );
      } catch {}
      return;
    }

    setSending(true);
    chatSocket.invoke('SendTyping', conversationId, false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    try {
      if (editingMsg) {
        await chatApi.editMessage(editingMsg.id, content);
        setEditingMsg(null);
        setDraft('');
      } else {
        const sent = await chatApi.sendMessage(
          conversationId,
          content,
          replyTo?.id || 0
        );
        setDraft('');
        setReplyTo(null);
        setMessages((prev) =>
          prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
        );
        setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 80);
      }
    } catch (err: any) {
      Alert.alert('Send Failed', err?.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      await chatApi.uploadAttachment(
        conversationId,
        {
          uri: asset.uri,
          name: asset.fileName || `photo_${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        },
        draft.trim(),
        replyTo?.id || 0
      );
      setDraft('');
      setReplyTo(null);
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Could not upload image.');
    }
  };

  const handlePickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      await chatApi.uploadAttachment(
        conversationId,
        {
          uri: asset.uri,
          name: asset.name,
          type: asset.mimeType || 'application/octet-stream',
        },
        draft.trim(),
        replyTo?.id || 0
      );
      setDraft('');
      setReplyTo(null);
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Could not upload file.');
    }
  };

  const handleCreatePoll = async () => {
    const cleanOpts = pollOpts.map((o) => o.trim()).filter(Boolean);
    if (!pollQ.trim() || cleanOpts.length < 2) {
      Alert.alert('Poll', 'Enter a question and at least 2 options.');
      return;
    }
    try {
      await chatApi.createPoll(conversationId, pollQ.trim(), cleanOpts);
      setPollOpen(false);
      setPollQ('');
      setPollOpts(['', '', '']);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not create poll.');
    }
  };

  const handleVote = async (messageId: number, optionId: number) => {
    Haptics.selectionAsync().catch(() => {});
    try {
      await chatApi.votePoll(messageId, optionId);
    } catch {}
  };

  const handleReact = async (messageId: number, emoji: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setActionMsg(null);
    try {
      await chatApi.toggleReaction(messageId, emoji);
    } catch {}
  };

  const handleCreateTask = async () => {
    if (!taskMsg || !taskTitle.trim()) return;
    try {
      await chatApi.createTaskFromMessage(taskMsg.id, {
        title: taskTitle.trim(),
        priority: taskPriority,
        assignedToUserId: taskMsg.senderUserId,
        dueDate: new Date(Date.now() + 3 * 86400000).toISOString(),
      });
      setTaskMsg(null);
      setTaskTitle('');
      Alert.alert('Task Created', 'Converted this message into an HR task!');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not create task.');
    }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isMine = item.senderUserId === user?.userId;

    if (item.messageType === 'System') {
      return (
        <View style={styles.systemWrap}>
          <Text style={[styles.systemText, { color: theme.textMuted, backgroundColor: theme.surfaceSoft }]}>
            {item.content}
          </Text>
        </View>
      );
    }

    const poll = item.messageType === 'Poll' ? normalizePoll(item.metadataJson) : null;
    const totalVotes = poll
      ? poll.options.reduce((s, o) => s + o.voterIds.length, 0)
      : 0;

    return (
      <View style={[styles.msgRow, isMine && { justifyContent: 'flex-end' }]}>
        {!isMine && conversation?.type !== 'Direct' && (
          <Avatar name={item.senderName} seed={item.senderUserId} size={30} />
        )}
        <View style={{ maxWidth: '80%', alignItems: isMine ? 'flex-end' : 'flex-start' }}>
          {!isMine && conversation?.type !== 'Direct' && (
            <Text style={[styles.senderLabel, { color: theme.primary }]}>
              {item.senderName}
            </Text>
          )}
          <TouchableOpacity
            activeOpacity={0.85}
            onLongPress={() => {
              if (!item.isDeleted) {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                setActionMsg(item);
              }
            }}
            style={[
              styles.bubble,
              {
                backgroundColor: isMine ? theme.chatMine : theme.chatOther,
                borderColor: isMine ? 'transparent' : theme.border,
              },
              isMine ? styles.bubbleMine : styles.bubbleOther,
            ]}
          >
            {item.replyTo && (
              <View
                style={[
                  styles.replyQuote,
                  {
                    backgroundColor: isMine
                      ? 'rgba(255,255,255,0.14)'
                      : theme.surfaceSoft,
                    borderLeftColor: isMine ? '#C7D2FE' : theme.primary,
                  },
                ]}
              >
                <Text
                  style={{
                    color: isMine ? '#E0E7FF' : theme.primary,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {item.replyTo.senderName}
                </Text>
                <Text
                  style={{
                    color: isMine ? 'rgba(255,255,255,0.85)' : theme.textMuted,
                    fontSize: 12,
                  }}
                  numberOfLines={1}
                >
                  {item.replyTo.content}
                </Text>
              </View>
            )}

            {/* Attachments */}
            {!item.isDeleted &&
              item.attachments?.map((att) => {
                const url = chatApi.getAttachmentUrl(att.id);
                if (isImageContentType(att.contentType)) {
                  return (
                    <TouchableOpacity
                      key={att.id}
                      onPress={() => Linking.openURL(url).catch(() => {})}
                      style={{ marginBottom: 6 }}
                    >
                      <Image
                        source={{ uri: url }}
                        style={styles.attImage}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  );
                }
                return (
                  <TouchableOpacity
                    key={att.id}
                    onPress={() => Linking.openURL(url).catch(() => {})}
                    style={[
                      styles.attFile,
                      {
                        backgroundColor: isMine
                          ? 'rgba(255,255,255,0.15)'
                          : theme.surfaceSoft,
                      },
                    ]}
                  >
                    <Ionicons
                      name="document-attach"
                      size={20}
                      color={isMine ? '#FFFFFF' : theme.primary}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          color: isMine ? '#FFFFFF' : theme.text,
                          fontSize: 12.5,
                          fontWeight: '700',
                        }}
                        numberOfLines={1}
                      >
                        {att.originalFileName}
                      </Text>
                      <Text
                        style={{
                          color: isMine ? 'rgba(255,255,255,0.75)' : theme.textMuted,
                          fontSize: 11,
                        }}
                      >
                        {formatFileSize(att.fileSizeBytes)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}

            {/* Poll */}
            {poll && !item.isDeleted ? (
              <View style={styles.pollBox}>
                <Text style={[styles.pollQ, { color: isMine ? '#FFFFFF' : theme.text }]}>
                  📊 {poll.question}
                </Text>
                {poll.options.map((opt) => {
                  const pct = totalVotes ? Math.round((opt.voterIds.length / totalVotes) * 100) : 0;
                  const voted = opt.voterIds.includes(user?.userId || 0);
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => handleVote(item.id, opt.id)}
                      style={[
                        styles.pollOpt,
                        {
                          borderColor: voted
                            ? '#34D399'
                            : isMine
                            ? 'rgba(255,255,255,0.3)'
                            : theme.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.pollFill,
                          {
                            width: `${pct}%`,
                            backgroundColor: isMine
                              ? 'rgba(255,255,255,0.22)'
                              : theme.primaryGlow,
                          },
                        ]}
                      />
                      <Text
                        style={{
                          color: isMine ? '#FFFFFF' : theme.text,
                          fontWeight: voted ? '800' : '600',
                          fontSize: 13,
                          flex: 1,
                        }}
                      >
                        {voted ? '✓ ' : ''}
                        {opt.text}
                      </Text>
                      <Text
                        style={{
                          color: isMine ? '#E0E7FF' : theme.textMuted,
                          fontSize: 11.5,
                          fontWeight: '700',
                        }}
                      >
                        {pct}% ({opt.voterIds.length})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <Text
                  style={{
                    color: isMine ? 'rgba(255,255,255,0.75)' : theme.textMuted,
                    fontSize: 11,
                    marginTop: 4,
                  }}
                >
                  {totalVotes} total vote(s)
                </Text>
              </View>
            ) : (
              <Text
                style={[
                  styles.msgText,
                  {
                    color: item.isDeleted
                      ? isMine
                        ? 'rgba(255,255,255,0.65)'
                        : theme.textMuted
                      : isMine
                      ? '#FFFFFF'
                      : theme.text,
                    fontStyle: item.isDeleted ? 'italic' : 'normal',
                  },
                ]}
              >
                {item.content}
              </Text>
            )}

            <View style={styles.metaRow}>
              {item.isPinned && (
                <Ionicons
                  name="pin"
                  size={10}
                  color={isMine ? '#E0E7FF' : theme.primary}
                />
              )}
              {item.isEdited && (
                <Text
                  style={{
                    fontSize: 10,
                    color: isMine ? 'rgba(255,255,255,0.7)' : theme.textMuted,
                  }}
                >
                  edited
                </Text>
              )}
              <Text
                style={{
                  fontSize: 10.5,
                  color: isMine ? 'rgba(255,255,255,0.75)' : theme.textMuted,
                }}
              >
                {formatTime(item.createdAt)}
              </Text>
            </View>
          </TouchableOpacity>

          {/* Reactions strip */}
          {item.reactions?.length > 0 && (
            <View style={[styles.reactionsRow, isMine && { justifyContent: 'flex-end' }]}>
              {item.reactions.map((r) => {
                const mine = r.userIds.includes(user?.userId || 0);
                return (
                  <TouchableOpacity
                    key={r.emoji}
                    onPress={() => handleReact(item.id, r.emoji)}
                    style={[
                      styles.reactPill,
                      {
                        backgroundColor: mine ? theme.primaryGlow : theme.surface,
                        borderColor: mine ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12 }}>
                      {r.emoji} {r.userIds.length}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      {/* Top Header with Audio/Video Call buttons */}
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 8,
            backgroundColor: theme.bgElevated,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Avatar
          name={conversation?.name || 'Chat'}
          seed={conversationId}
          size={40}
          showPresence={conversation?.type === 'Direct'}
          online={!!conversation?.peer?.isOnline}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerName, { color: theme.text }]} numberOfLines={1}>
            {conversation?.name || 'Conversation'}
          </Text>
          <Text style={[styles.headerSub, { color: theme.textMuted }]} numberOfLines={1}>
            {typingUsers.length > 0
              ? `${typingUsers[0].userName} is typing...`
              : conversation?.type === 'Direct'
              ? conversation.peer?.isOnline
                ? `Online • ${conversation.peer.hrStatus}`
                : conversation.peer?.hrStatus || 'Offline'
              : `${conversation?.memberCount || 0} members`}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => startCall(conversationId, 'audio')}
          style={[styles.callBtn, { backgroundColor: theme.surfaceSoft }]}
        >
          <Ionicons name="call" size={18} color={theme.success} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => startCall(conversationId, 'video')}
          style={[styles.callBtn, { backgroundColor: theme.primaryGlow }]}
        >
          <Ionicons name="videocam" size={19} color="#818CF8" />
        </TouchableOpacity>
      </View>

      {/* Active Call Banner */}
      {activeCall && (
        <TouchableOpacity onPress={() => joinCall(conversationId, activeCall.callType)}>
          <LinearGradient
            colors={theme.gradients.emerald}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.activeBanner}
          >
            <Ionicons name="radio" size={16} color="#FFFFFF" />
            <Text style={styles.activeBannerText}>
              {activeCall.callType === 'video' ? 'Video' : 'Audio'} call active (
              {activeCall.participantCount}) — Tap to Join
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* Pinned Banner */}
      {pinnedMessages.length > 0 && (
        <View
          style={[
            styles.pinnedBar,
            { backgroundColor: theme.surface, borderBottomColor: theme.border },
          ]}
        >
          <Ionicons name="pin" size={14} color={theme.primary} />
          <Text
            style={{ color: theme.textSecondary, fontSize: 12.5, flex: 1 }}
            numberOfLines={1}
          >
            {pinnedMessages[pinnedMessages.length - 1].content}
          </Text>
        </View>
      )}

      {/* Messages */}
      {loadingMsgs ? (
        <View style={{ flex: 1 }}>
          <ChatRoomSkeleton />
        </View>
      ) : (
      <FlatList
        ref={flatRef}
        data={messages}
        keyExtractor={(m) => String(m.id)}
        renderItem={renderMessage}
        contentContainerStyle={{ padding: spacing.lg, gap: 10 }}
        onContentSizeChange={() => flatRef.current?.scrollToEnd({ animated: false })}
      />
      )}

      {/* Reply / Edit Context */}
      {(replyTo || editingMsg) && (
        <View
          style={[
            styles.contextBar,
            { backgroundColor: theme.surface, borderTopColor: theme.border },
          ]}
        >
          <Ionicons
            name={editingMsg ? 'create' : 'return-up-back'}
            size={16}
            color={theme.primary}
          />
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.primary, fontSize: 11.5, fontWeight: '700' }}>
              {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }} numberOfLines={1}>
              {editingMsg ? editingMsg.content : replyTo?.content}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setReplyTo(null);
              setEditingMsg(null);
              if (editingMsg) setDraft('');
            }}
          >
            <Ionicons name="close-circle" size={20} color={theme.textMuted} />
          </TouchableOpacity>
        </View>
      )}

      {/* Composer */}
      <View
        style={[
          styles.composer,
          {
            backgroundColor: theme.bgElevated,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, 10),
          },
        ]}
      >
        <TouchableOpacity onPress={handlePickImage} style={styles.compIcon}>
          <Ionicons name="image-outline" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={handlePickFile} style={styles.compIcon}>
          <Ionicons name="attach-outline" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setPollOpen(true)} style={styles.compIcon}>
          <Ionicons name="stats-chart-outline" size={20} color={theme.textSecondary} />
        </TouchableOpacity>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
          placeholder="Message or /leaves, /holidays..."
          placeholderTextColor={theme.textMuted}
          value={draft}
          onChangeText={handleTextChange}
          multiline
        />
        <TouchableOpacity onPress={handleSend} disabled={!draft.trim() || sending}>
          <LinearGradient
            colors={
              draft.trim() ? theme.gradients.brand : [theme.surfaceSoft, theme.surfaceSoft]
            }
            style={styles.sendBtn}
          >
            <Ionicons
              name={editingMsg ? 'checkmark' : 'send'}
              size={18}
              color={draft.trim() ? '#FFFFFF' : theme.textMuted}
            />
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Long-Press Action Modal */}
      <Modal
        visible={!!actionMsg}
        transparent
        animationType="fade"
        onRequestClose={() => setActionMsg(null)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setActionMsg(null)}
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
        >
          <View
            style={[
              styles.actionSheet,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.emojiBar}>
              {QUICK_REACTIONS.map((e) => (
                <TouchableOpacity
                  key={e}
                  onPress={() => actionMsg && handleReact(actionMsg.id, e)}
                  style={[styles.emojiBtn, { backgroundColor: theme.surfaceSoft }]}
                >
                  <Text style={{ fontSize: 22 }}>{e}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {[
              {
                icon: 'return-up-back',
                label: 'Reply',
                onPress: () => {
                  setReplyTo(actionMsg);
                  setActionMsg(null);
                },
              },
              {
                icon: 'checkbox-outline',
                label: 'Create HR Task',
                onPress: () => {
                  setTaskMsg(actionMsg);
                  setTaskTitle((actionMsg?.content || '').slice(0, 60));
                  setActionMsg(null);
                },
              },
              {
                icon: 'pin-outline',
                label: actionMsg?.isPinned ? 'Unpin Message' : 'Pin Message',
                onPress: async () => {
                  if (actionMsg) await chatApi.togglePinMessage(actionMsg.id);
                  setActionMsg(null);
                },
              },
              ...(actionMsg?.senderUserId === user?.userId
                ? [
                    {
                      icon: 'create-outline',
                      label: 'Edit Message',
                      onPress: () => {
                        if (!actionMsg) return;
                        setEditingMsg(actionMsg);
                        setDraft(actionMsg.content);
                        setActionMsg(null);
                      },
                    },
                    {
                      icon: 'trash-outline',
                      label: 'Delete Message',
                      danger: true,
                      onPress: async () => {
                        if (!actionMsg) return;
                        await chatApi.deleteMessage(actionMsg.id);
                        setActionMsg(null);
                      },
                    },
                  ]
                : []),
            ].map((act: any) => (
              <TouchableOpacity
                key={act.label}
                onPress={act.onPress}
                style={[styles.sheetItem, { borderTopColor: theme.border }]}
              >
                <Ionicons
                  name={act.icon}
                  size={20}
                  color={act.danger ? theme.danger : theme.text}
                />
                <Text
                  style={{
                    color: act.danger ? theme.danger : theme.text,
                    fontSize: 15,
                    fontWeight: '600',
                  }}
                >
                  {act.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Poll Modal */}
      <Modal
        visible={pollOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPollOpen(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>Create Poll 📊</Text>
            <TextInput
              style={[
                styles.modalInput,
                { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text },
              ]}
              placeholder="Ask a question..."
              placeholderTextColor={theme.textMuted}
              value={pollQ}
              onChangeText={setPollQ}
            />
            {pollOpts.map((opt, idx) => (
              <TextInput
                key={idx}
                style={[
                  styles.modalInput,
                  { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text },
                ]}
                placeholder={`Option ${idx + 1}`}
                placeholderTextColor={theme.textMuted}
                value={opt}
                onChangeText={(val) =>
                  setPollOpts((prev) => prev.map((x, i) => (i === idx ? val : x)))
                }
              />
            ))}
            <GradientButton title="Post Poll" onPress={handleCreatePoll} />
            <TouchableOpacity onPress={() => setPollOpen(false)} style={{ alignItems: 'center', marginTop: 12 }}>
              <Text style={{ color: theme.textMuted, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Create Task Modal */}
      <Modal
        visible={!!taskMsg}
        transparent
        animationType="fade"
        onRequestClose={() => setTaskMsg(null)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>Create HR Task</Text>
            <TextInput
              style={[
                styles.modalInput,
                { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text },
              ]}
              placeholder="Task title"
              placeholderTextColor={theme.textMuted}
              value={taskTitle}
              onChangeText={setTaskTitle}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {['Low', 'Medium', 'High', 'Urgent'].map((p) => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setTaskPriority(p)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: radius.pill,
                    backgroundColor: taskPriority === p ? theme.primary : theme.surfaceSoft,
                  }}
                >
                  <Text style={{ color: taskPriority === p ? '#FFFFFF' : theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                    {p}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <GradientButton title="Create Task" onPress={handleCreateTask} />
            <TouchableOpacity onPress={() => setTaskMsg(null)} style={{ alignItems: 'center', marginTop: 12 }}>
              <Text style={{ color: theme.textMuted, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  backBtn: { padding: 4 },
  headerName: { fontSize: 16, fontWeight: '800' },
  headerSub: { fontSize: 11.5, marginTop: 1 },
  callBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 9,
  },
  activeBannerText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12.5 },
  pinnedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  systemWrap: { alignItems: 'center', marginVertical: 4 },
  systemText: {
    fontSize: 11.5,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  senderLabel: { fontSize: 11, fontWeight: '700', marginBottom: 3, marginLeft: 4 },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderWidth: 1,
  },
  bubbleMine: { borderBottomRightRadius: 4 },
  bubbleOther: { borderBottomLeftRadius: 4 },
  replyQuote: {
    borderLeftWidth: 3,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 6,
  },
  attImage: { width: 210, height: 150, borderRadius: 12 },
  attFile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderRadius: 10,
    marginBottom: 6,
    minWidth: 170,
  },
  msgText: { fontSize: 14.5, lineHeight: 20 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    marginTop: 4,
  },
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  reactPill: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  pollBox: { minWidth: 210 },
  pollQ: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  pollOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
    overflow: 'hidden',
    gap: 8,
  },
  pollFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  contextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    gap: 4,
  },
  compIcon: { padding: 8, marginBottom: 2 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    maxHeight: 110,
    fontSize: 14.5,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
    marginLeft: 2,
  },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', padding: 16 },
  actionSheet: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 16,
  },
  emojiBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 14,
  },
  emojiBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  modalCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 12 },
  modalInput: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 44,
    marginBottom: 10,
    fontSize: 14.5,
  },
});
