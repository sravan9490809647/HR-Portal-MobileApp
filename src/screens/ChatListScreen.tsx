import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { useChat } from '../context/ChatContext';
import { useCall } from '../context/CallContext';
import { chatApi } from '../services/api';
import { ChatColleague, ChatConversation } from '../types/chat';
import { Avatar } from '../components/ui/Avatar';
import { StatusPill, toneForStatus } from '../components/ui/StatusPill';
import { GradientButton } from '../components/ui/GradientButton';
import { EmptyState } from '../components/ui/EmptyState';
import { ChatListSkeleton } from '../components/ui/Skeleton';
import { formatChatTimestamp } from '../utils/formatters';
import { radius, spacing } from '../theme/theme';

type FilterType = 'All' | 'Direct' | 'Group' | 'Department' | 'Project';

export const ChatListScreen: React.FC = () => {
  const { theme } = useTheme();
  const {
    conversations,
    isLoadingConversations,
    connectionState,
    settings,
    typingByConv,
    refreshConversations,
    updatePresenceLive,
  } = useChat();
  const { activeCallsByConv, joinCall } = useCall();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [filter, setFilter] = useState<FilterType>('All');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // New Chat / Group Modal
  const [newModal, setNewModal] = useState(false);
  const [modalMode, setModalMode] = useState<'direct' | 'group'>('direct');
  const [colleagues, setColleagues] = useState<ChatColleague[]>([]);
  const [colSearch, setColSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter !== 'All' && c.type !== filter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.lastMessagePreview || '').toLowerCase().includes(q) ||
        (c.peer?.departmentName || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, filter, search]);

  const activeCallsList = Object.values(activeCallsByConv);

  const openNewModal = async (mode: 'direct' | 'group') => {
    setModalMode(mode);
    setSelectedIds([]);
    setGroupName('');
    setGroupDesc('');
    setColSearch('');
    setNewModal(true);
    try {
      const list = await chatApi.getColleagues();
      setColleagues(list || []);
    } catch {
      setColleagues([]);
    }
  };

  const handleStartDirect = async (targetId: number) => {
    try {
      const res = await chatApi.createOrGetDirect(targetId);
      await refreshConversations();
      setNewModal(false);
      navigation.navigate('ChatRoom', { conversationId: res.conversationId });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not start conversation.');
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      Alert.alert('Group Name', 'Please enter a group name.');
      return;
    }
    try {
      const res = await chatApi.createGroup(groupName.trim(), groupDesc.trim(), selectedIds);
      await refreshConversations();
      setNewModal(false);
      navigation.navigate('ChatRoom', { conversationId: res.conversationId });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not create group.');
    }
  };

  const handleSync = async (kind: 'dept' | 'project') => {
    try {
      const res =
        kind === 'dept' ? await chatApi.syncDepartments() : await chatApi.syncProjects();
      await refreshConversations();
      Alert.alert('Synced', res.message || 'Channels synced successfully.');
    } catch (err: any) {
      Alert.alert('Sync Failed', err?.message || 'Could not sync channels.');
    }
  };

  const isAppearOffline = settings.presencePreference === 'Offline';

  const renderConversation = ({ item }: { item: ChatConversation }) => {
    const typing = typingByConv[item.id] || [];
    const activeCall = activeCallsByConv[item.id];
    const isOnline =
      item.type === 'Direct'
        ? !!item.peer?.isOnline
        : item.members.some((m) => m.isOnline);

    return (
      <TouchableOpacity
        activeOpacity={0.78}
        onPress={() => navigation.navigate('ChatRoom', { conversationId: item.id })}
        style={[
          styles.convRow,
          {
            backgroundColor: theme.surface,
            borderColor: activeCall ? theme.success : theme.border,
          },
        ]}
      >
        <Avatar
          name={item.name}
          seed={item.id}
          size={50}
          showPresence={item.type === 'Direct'}
          online={isOnline}
          ringColor={activeCall ? theme.success : undefined}
        />

        <View style={styles.convBody}>
          <View style={styles.convTop}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }}>
              {item.isPinned && (
                <Ionicons name="pin" size={13} color={theme.primary} />
              )}
              <Text
                style={[styles.convName, { color: theme.text }]}
                numberOfLines={1}
              >
                {item.name}
              </Text>
              {item.isMuted && (
                <Ionicons name="volume-mute" size={13} color={theme.textMuted} />
              )}
            </View>
            <Text style={[styles.convTime, { color: theme.textMuted }]}>
              {formatChatTimestamp(item.lastMessageAt || item.createdAt)}
            </Text>
          </View>

          <View style={styles.convBottom}>
            {typing.length > 0 ? (
              <Text
                style={[styles.typingText, { color: theme.success }]}
                numberOfLines={1}
              >
                {typing[0].userName} is typing...
              </Text>
            ) : (
              <Text
                style={[styles.convPreview, { color: theme.textMuted }]}
                numberOfLines={1}
              >
                {item.lastMessagePreview ||
                  (item.type === 'Direct'
                    ? item.peer?.hrStatus || 'Start chatting'
                    : `${item.memberCount} members`)}
              </Text>
            )}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {activeCall && (
                <TouchableOpacity
                  onPress={() => joinCall(item.id, activeCall.callType)}
                  style={[styles.joinChip, { backgroundColor: theme.success }]}
                >
                  <Ionicons name="call" size={11} color="#FFFFFF" />
                  <Text style={styles.joinChipText}>Join</Text>
                </TouchableOpacity>
              )}
              {item.unreadCount > 0 && (
                <View style={[styles.unreadBadge, { backgroundColor: theme.primary }]}>
                  <Text style={styles.unreadText}>
                    {item.unreadCount > 99 ? '99+' : item.unreadCount}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {item.type === 'Direct' && item.peer?.hrStatus ? (
            <View style={{ marginTop: 4 }}>
              <StatusPill
                label={item.peer.hrStatus}
                tone={toneForStatus(item.peer.hrStatus)}
                small
              />
            </View>
          ) : item.type !== 'Direct' ? (
            <Text style={[styles.groupMeta, { color: theme.textMuted }]}>
              {item.type} • {item.memberCount} members
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  const filteredColleagues = colleagues.filter((c) => {
    const q = colSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.fullName.toLowerCase().includes(q) ||
      (c.departmentName || '').toLowerCase().includes(q)
    );
  });

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>Team Chat</Text>
          <View style={styles.connRow}>
            <View
              style={[
                styles.connDot,
                {
                  backgroundColor:
                    connectionState === 'connected'
                      ? theme.success
                      : connectionState === 'connecting'
                      ? theme.warning
                      : theme.danger,
                },
              ]}
            />
            <Text style={[styles.connText, { color: theme.textMuted }]}>
              {connectionState === 'connected'
                ? 'Live Connected'
                : connectionState === 'connecting'
                ? 'Connecting...'
                : 'Reconnecting'}
            </Text>
            <TouchableOpacity
              onPress={() =>
                updatePresenceLive(isAppearOffline ? 'Online' : 'Offline')
              }
              style={[
                styles.presencePill,
                {
                  backgroundColor: isAppearOffline
                    ? theme.surfaceSoft
                    : theme.successSoft,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '700',
                  color: isAppearOffline ? theme.textMuted : theme.success,
                }}
              >
                {isAppearOffline ? 'Appear Offline' : 'Online'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        <TouchableOpacity
          onPress={() => openNewModal('direct')}
          style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="create-outline" size={20} color={theme.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => openNewModal('group')}
          style={[styles.iconBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
        >
          <Ionicons name="people" size={19} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Active Calls Live Strip */}
      {activeCallsList.length > 0 && (
        <View style={{ flexShrink: 0, marginBottom: 10 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              gap: 10,
              alignItems: 'center',
            }}
          >
            {activeCallsList.map((call) => (
              <TouchableOpacity
                key={call.callId}
                activeOpacity={0.85}
                onPress={() => joinCall(call.conversationId, call.callType)}
              >
                <LinearGradient
                  colors={theme.gradients.emerald}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.liveCallCard}
                >
                  <Ionicons
                    name={call.callType === 'video' ? 'videocam' : 'call'}
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.liveCallName} numberOfLines={1}>
                    {call.conversationName}
                  </Text>
                  <View style={styles.liveCountPill}>
                    <Text style={styles.liveCountText}>{call.participantCount}</Text>
                  </View>
                  <Text style={styles.liveJoinText}>JOIN</Text>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Search */}
      <View
        style={[
          styles.searchBar,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Ionicons name="search" size={18} color={theme.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="Search people, groups, or messages..."
          placeholderTextColor={theme.textMuted}
          value={search}
          onChangeText={setSearch}
        />
        {search ? (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Filter Chips + Sync */}
      <View style={{ flexShrink: 0, marginBottom: 10 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            gap: 8,
            alignItems: 'center',
          }}
        >
          {(['All', 'Direct', 'Group', 'Department', 'Project'] as FilterType[]).map(
            (f) => {
              const active = filter === f;
              return (
                <TouchableOpacity
                  key={f}
                  onPress={() => setFilter(f)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? theme.primary : theme.surface,
                      borderColor: active ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#FFFFFF' : theme.textSecondary,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {f}
                  </Text>
                </TouchableOpacity>
              );
            }
          )}
          <TouchableOpacity
            onPress={() => handleSync('dept')}
            style={[
              styles.filterChip,
              { backgroundColor: theme.infoSoft, borderColor: 'transparent' },
            ]}
          >
            <Text style={{ color: theme.info, fontSize: 12, fontWeight: '700' }}>
              ↻ Sync Depts
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleSync('project')}
            style={[
              styles.filterChip,
              { backgroundColor: theme.successSoft, borderColor: 'transparent' },
            ]}
          >
            <Text style={{ color: theme.success, fontSize: 12, fontWeight: '700' }}>
              ↻ Sync Projects
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* List */}
      {isLoadingConversations && conversations.length === 0 ? (
        <ChatListSkeleton />
      ) : (
      <FlatList
        style={{ flex: 1 }}
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderConversation}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: 110,
          gap: 10,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await refreshConversations();
              setRefreshing(false);
            }}
            tintColor={theme.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="chatbubbles-outline"
            title="No conversations yet"
            subtitle="Start a direct message, create a group, or sync department channels."
          />
        }
      />
      )}

      {/* New DM / Group Modal */}
      <Modal
        visible={newModal}
        animationType="slide"
        onRequestClose={() => setNewModal(false)}
      >
        <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setNewModal(false)} style={{ paddingRight: 10 }}>
              <Ionicons name="close" size={26} color={theme.text} />
            </TouchableOpacity>
            <Text style={[styles.title, { color: theme.text, flex: 1 }]}>
              {modalMode === 'direct' ? 'New Direct Message' : 'Create Group'}
            </Text>
          </View>

          {modalMode === 'group' && (
            <View style={{ paddingHorizontal: spacing.lg, gap: 8, marginBottom: 10 }}>
              <TextInput
                style={[
                  styles.modalInput,
                  { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text },
                ]}
                placeholder="Group name (e.g. Mobile Launch)"
                placeholderTextColor={theme.textMuted}
                value={groupName}
                onChangeText={setGroupName}
              />
              <TextInput
                style={[
                  styles.modalInput,
                  { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text },
                ]}
                placeholder="Description (optional)"
                placeholderTextColor={theme.textMuted}
                value={groupDesc}
                onChangeText={setGroupDesc}
              />
            </View>
          )}

          <View
            style={[
              styles.searchBar,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="search" size={18} color={theme.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search colleagues..."
              placeholderTextColor={theme.textMuted}
              value={colSearch}
              onChangeText={setColSearch}
            />
          </View>

          <FlatList
            data={filteredColleagues}
            keyExtractor={(c) => String(c.id)}
            contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8, paddingBottom: 110 }}
            renderItem={({ item }) => {
              const selected = selectedIds.includes(item.id);
              return (
                <TouchableOpacity
                  onPress={() => {
                    if (modalMode === 'direct') {
                      handleStartDirect(item.id);
                    } else {
                      setSelectedIds((prev) =>
                        prev.includes(item.id)
                          ? prev.filter((x) => x !== item.id)
                          : [...prev, item.id]
                      );
                    }
                  }}
                  style={[
                    styles.convRow,
                    {
                      backgroundColor: selected ? theme.primaryGlow : theme.surface,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Avatar
                    name={item.fullName}
                    seed={item.id}
                    size={44}
                    showPresence
                    online={item.isOnline}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.convName, { color: theme.text }]}>
                      {item.fullName}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      {item.designationName} • {item.departmentName}
                    </Text>
                  </View>
                  {modalMode === 'group' ? (
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={24}
                      color={selected ? theme.primary : theme.textMuted}
                    />
                  ) : (
                    <StatusPill
                      label={item.hrStatus}
                      tone={toneForStatus(item.hrStatus)}
                      small
                    />
                  )}
                </TouchableOpacity>
              );
            }}
          />

          {modalMode === 'group' && (
            <View style={{ padding: spacing.lg, paddingBottom: insets.bottom + 14 }}>
              <GradientButton
                title={`Create Group (${selectedIds.length} selected)`}
                icon="checkmark"
                onPress={handleCreateGroup}
              />
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 10,
    gap: 8,
  },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  connRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  connDot: { width: 7, height: 7, borderRadius: 4 },
  connText: { fontSize: 11.5, fontWeight: '600' },
  presencePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    marginLeft: 4,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveCallCard: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    gap: 8,
    maxWidth: 280,
  },
  liveCallName: { color: '#FFFFFF', fontWeight: '700', fontSize: 13, maxWidth: 120 },
  liveCountPill: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  liveCountText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  liveJoinText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginBottom: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14.5 },
  filterChip: {
    height: 34,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 12,
  },
  convBody: { flex: 1 },
  convTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  convName: { fontSize: 15.5, fontWeight: '700' },
  convTime: { fontSize: 11.5, fontWeight: '600' },
  convBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 3,
    gap: 8,
  },
  convPreview: { fontSize: 13, flex: 1 },
  typingText: { fontSize: 13, fontWeight: '700', flex: 1 },
  groupMeta: { fontSize: 11, marginTop: 4, fontWeight: '600' },
  unreadBadge: {
    minWidth: 21,
    height: 21,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  joinChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  joinChipText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  modalInput: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 14.5,
  },
});
