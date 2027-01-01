import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useCall } from '../context/CallContext';
import { hrApi } from '../services/api';
import {
  Announcement,
  Attendance,
  Holiday,
  LeaveBalance,
} from '../types/models';
import { Avatar } from '../components/ui/Avatar';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusPill, toneForStatus } from '../components/ui/StatusPill';
import { DashboardSkeleton } from '../components/ui/Skeleton';
import {
  formatShortDate,
  formatTime,
  formatWorkMinutes,
  getGreeting,
} from '../utils/formatters';
import { radius, spacing } from '../theme/theme';

export const DashboardScreen: React.FC = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { totalUnread, conversations } = useChat();
  const { activeCallsByConv } = useCall();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [todayAtt, setTodayAtt] = useState<Attendance | null>(null);
  const [leaveBal, setLeaveBal] = useState<LeaveBalance | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [celebrations, setCelebrations] = useState<{
    birthdays: any[];
    anniversaries: any[];
  }>({ birthdays: [], anniversaries: [] });
  const [taskCount, setTaskCount] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const [attRes, balRes, annRes, holRes, celRes, taskRes] =
        await Promise.allSettled([
          hrApi.getTodayAttendance(),
          hrApi.getLeaveBalance(),
          hrApi.getAnnouncements(),
          hrApi.getHolidays(),
          hrApi.getCelebrations(),
          hrApi.getTasks(),
        ]);

      if (attRes.status === 'fulfilled') setTodayAtt(attRes.value?.attendance || null);
      if (balRes.status === 'fulfilled') setLeaveBal(balRes.value);
      if (annRes.status === 'fulfilled') setAnnouncements((annRes.value || []).slice(0, 3));
      if (holRes.status === 'fulfilled') {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const upcoming = (holRes.value || []).filter(
          (h) => new Date(h.date) >= now
        );
        setHolidays(upcoming.slice(0, 3));
      }
      if (celRes.status === 'fulfilled') {
        setCelebrations({
          birthdays: celRes.value?.birthdays || [],
          anniversaries: celRes.value?.anniversaries || [],
        });
      }
      if (taskRes.status === 'fulfilled') {
        setTaskCount(
          (taskRes.value || []).filter(
            (t) => t.status !== 'Completed' && t.status !== 'Cancelled'
          ).length
        );
      }
    } catch {
      // keep existing UI
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const isCheckedIn = !!todayAtt?.checkInTime && !todayAtt?.checkOutTime;
  const isCheckedOut = !!todayAtt?.checkOutTime;
  const activeCallsCount = Object.keys(activeCallsByConv).length;
  const onlinePeers = conversations.filter((c) => c.type === 'Direct' && c.peer?.isOnline).length;
  const totalLeavesLeft =
    (leaveBal?.casualLeave || 0) +
    (leaveBal?.sickLeave || 0) +
    (leaveBal?.earnedLeave || 0);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.bg }]}
      contentContainerStyle={{
        paddingTop: insets.top + 14,
        paddingBottom: 110,
        paddingHorizontal: spacing.lg,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.primary}
        />
      }
    >
      {/* Top Greeting Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.greeting, { color: theme.textMuted }]}>
            {getGreeting()} 👋
          </Text>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
            {user?.fullName || 'Welcome'}
          </Text>
          <Text style={[styles.roleText, { color: theme.textSecondary }]}>
            {user?.designation || user?.role} • {user?.department || user?.companyName}
          </Text>
        </View>
        <TouchableOpacity onPress={() => navigation.navigate('More')}>
          <Avatar
            name={user?.fullName || 'U'}
            size={48}
            showPresence
            online
            ringColor={theme.primary}
          />
        </TouchableOpacity>
      </View>

      {/* Live Call Banner */}
      {activeCallsCount > 0 && (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Chat')}
          style={{ marginBottom: spacing.md }}
        >
          <LinearGradient
            colors={theme.gradients.emerald}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.liveCallBanner}
          >
            <Ionicons name="radio" size={18} color="#FFFFFF" />
            <Text style={styles.liveCallText}>
              {activeCallsCount} live team {activeCallsCount === 1 ? 'call' : 'calls'} in progress — Tap to join
            </Text>
            <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* Hero Attendance Pulse Card */}
      {loading ? (
        <DashboardSkeleton />
      ) : (
      <>
      <LinearGradient
        colors={theme.gradients.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.heroCard, { borderColor: theme.borderStrong }]}
      >
        <View style={styles.heroTop}>
          <View>
            <StatusPill
              label={
                isCheckedIn
                  ? `Checked In • ${todayAtt?.workMode || 'Office'}`
                  : isCheckedOut
                  ? 'Shift Completed'
                  : 'Not Checked In Yet'
              }
              tone={isCheckedIn ? 'success' : isCheckedOut ? 'info' : 'warning'}
              dot
            />
            <Text style={styles.heroTime}>
              {isCheckedIn
                ? formatWorkMinutes(todayAtt?.workMinutes)
                : isCheckedOut
                ? formatWorkMinutes(todayAtt?.workMinutes)
                : new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
            </Text>
            <Text style={styles.heroSub}>
              {todayAtt?.checkInTime
                ? `In: ${formatTime(todayAtt.checkInTime)}${
                    todayAtt.checkOutTime
                      ? `  •  Out: ${formatTime(todayAtt.checkOutTime)}`
                      : ''
                  }`
                : new Date().toLocaleDateString([], {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
            </Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('Attendance')}
            style={styles.heroAction}
          >
            <LinearGradient
              colors={
                isCheckedIn ? theme.gradients.rose : theme.gradients.emerald
              }
              style={styles.heroActionGrad}
            >
              <Ionicons
                name={isCheckedIn ? 'log-out-outline' : 'finger-print'}
                size={22}
                color="#FFFFFF"
              />
              <Text style={styles.heroActionText}>
                {isCheckedIn ? 'Check Out' : isCheckedOut ? 'View Log' : 'Check In'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Bento KPI Grid */}
      <View style={styles.bentoGrid}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={[
            styles.bentoTile,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={() => navigation.navigate('Chat')}
        >
          <View style={[styles.tileIcon, { backgroundColor: theme.primaryGlow }]}>
            <Ionicons name="chatbubbles" size={20} color="#818CF8" />
          </View>
          <Text style={[styles.tileValue, { color: theme.text }]}>{totalUnread}</Text>
          <Text style={[styles.tileLabel, { color: theme.textMuted }]}>
            Unread Chats
          </Text>
          <Text style={[styles.tileHint, { color: theme.success }]}>
            ● {onlinePeers} online now
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          style={[
            styles.bentoTile,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={() => navigation.navigate('Work')}
        >
          <View style={[styles.tileIcon, { backgroundColor: theme.successSoft }]}>
            <Ionicons name="calendar" size={20} color={theme.success} />
          </View>
          <Text style={[styles.tileValue, { color: theme.text }]}>
            {totalLeavesLeft}
          </Text>
          <Text style={[styles.tileLabel, { color: theme.textMuted }]}>
            Leave Balance
          </Text>
          <Text style={[styles.tileHint, { color: theme.textMuted }]}>
            CL {leaveBal?.casualLeave ?? 0} • SL {leaveBal?.sickLeave ?? 0} • EL{' '}
            {leaveBal?.earnedLeave ?? 0}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          style={[
            styles.bentoTile,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={() => navigation.navigate('Work')}
        >
          <View style={[styles.tileIcon, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="checkbox" size={20} color={theme.warning} />
          </View>
          <Text style={[styles.tileValue, { color: theme.text }]}>{taskCount}</Text>
          <Text style={[styles.tileLabel, { color: theme.textMuted }]}>
            Open Tasks
          </Text>
          <Text style={[styles.tileHint, { color: theme.warning }]}>
            Tap to update
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          style={[
            styles.bentoTile,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={() => navigation.navigate('Work')}
        >
          <View style={[styles.tileIcon, { backgroundColor: theme.infoSoft }]}>
            <Ionicons name="receipt" size={20} color={theme.info} />
          </View>
          <Text style={[styles.tileValue, { color: theme.text }]}>
            {holidays.length}
          </Text>
          <Text style={[styles.tileLabel, { color: theme.textMuted }]}>
            Upcoming Holidays
          </Text>
          <Text style={[styles.tileHint, { color: theme.info }]} numberOfLines={1}>
            {holidays[0] ? formatShortDate(holidays[0].date) : 'None soon'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Announcements */}
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Announcements
        </Text>
        <TouchableOpacity onPress={() => navigation.navigate('More')}>
          <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12.5 }}>
            See all
          </Text>
        </TouchableOpacity>
      </View>
      <GlassCard style={{ marginBottom: spacing.lg }}>
        {announcements.length === 0 ? (
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>
            No announcements yet.
          </Text>
        ) : (
          announcements.map((a, idx) => (
            <View
              key={a.id}
              style={[
                styles.listItem,
                idx > 0 && { borderTopWidth: 1, borderTopColor: theme.border },
              ]}
            >
              <View style={styles.listRow}>
                <StatusPill
                  label={a.category || 'General'}
                  tone={toneForStatus(a.priority)}
                  small
                />
                <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                  {formatShortDate(a.publishDate)}
                </Text>
              </View>
              <Text style={[styles.annTitle, { color: theme.text }]}>{a.title}</Text>
              <Text
                style={[styles.annBody, { color: theme.textMuted }]}
                numberOfLines={2}
              >
                {a.content}
              </Text>
            </View>
          ))
        )}
      </GlassCard>

      {/* Upcoming Holidays */}
      {holidays.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 10 }]}>
            Upcoming Holidays
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, paddingBottom: 6 }}
            style={{ marginBottom: spacing.lg }}
          >
            {holidays.map((h) => (
              <LinearGradient
                key={h.id}
                colors={theme.gradients.cardGlow}
                style={[
                  styles.holidayCard,
                  { borderColor: theme.borderStrong },
                ]}
              >
                <Text style={[styles.holidayDate, { color: theme.primary }]}>
                  {formatShortDate(h.date)}
                </Text>
                <Text
                  style={[styles.holidayName, { color: theme.text }]}
                  numberOfLines={1}
                >
                  {h.name}
                </Text>
                <Text style={[styles.holidayType, { color: theme.textMuted }]}>
                  {h.type}
                </Text>
              </LinearGradient>
            ))}
          </ScrollView>
        </>
      )}

      {/* Celebrations */}
      {(celebrations.birthdays.length > 0 ||
        celebrations.anniversaries.length > 0) && (
        <>
          <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 10 }]}>
            Celebrations 🎉
          </Text>
          <GlassCard>
            {celebrations.birthdays.slice(0, 3).map((b: any, idx: number) => (
              <View key={`b-${idx}`} style={styles.celRow}>
                <Avatar name={b.fullName || b.name || 'Employee'} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.celName, { color: theme.text }]}>
                    {b.fullName || b.name}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    Birthday • {formatShortDate(b.dateOfBirth || b.date)}
                  </Text>
                </View>
                <Text style={{ fontSize: 20 }}>🎂</Text>
              </View>
            ))}
            {celebrations.anniversaries.slice(0, 3).map((a: any, idx: number) => (
              <View key={`a-${idx}`} style={styles.celRow}>
                <Avatar name={a.fullName || a.name || 'Employee'} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.celName, { color: theme.text }]}>
                    {a.fullName || a.name}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    Work Anniversary • {formatShortDate(a.joiningDate || a.date)}
                  </Text>
                </View>
                <Text style={{ fontSize: 20 }}>🏆</Text>
              </View>
            ))}
          </GlassCard>
        </>
      )}
      </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
    gap: 12,
  },
  greeting: { fontSize: 13.5, fontWeight: '600' },
  name: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4, marginTop: 2 },
  roleText: { fontSize: 12.5, marginTop: 2 },
  liveCallBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    gap: 10,
  },
  liveCallText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
    flex: 1,
  },
  heroCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroTime: {
    color: '#FFFFFF',
    fontSize: 34,
    fontWeight: '800',
    marginTop: 10,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.8,
  },
  heroSub: {
    color: 'rgba(226,232,240,0.8)',
    fontSize: 12.5,
    marginTop: 4,
  },
  heroAction: { borderRadius: radius.lg, overflow: 'hidden' },
  heroActionGrad: {
    width: 92,
    height: 92,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroActionText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: spacing.xl,
  },
  bentoTile: {
    width: '48%',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  tileIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  tileValue: {
    fontSize: 26,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  tileLabel: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  tileHint: { fontSize: 11, fontWeight: '600', marginTop: 6 },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  listItem: { paddingVertical: 10 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  annTitle: { fontSize: 14.5, fontWeight: '700' },
  annBody: { fontSize: 12.5, marginTop: 3, lineHeight: 18 },
  holidayCard: {
    width: 150,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 14,
  },
  holidayDate: { fontSize: 12, fontWeight: '800' },
  holidayName: { fontSize: 14, fontWeight: '700', marginTop: 6 },
  holidayType: { fontSize: 11.5, marginTop: 3 },
  celRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  celName: { fontSize: 14, fontWeight: '700' },
});
