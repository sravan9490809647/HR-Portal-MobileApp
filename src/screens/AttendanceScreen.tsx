import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
  Modal,
  TextInput,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { hrApi } from '../services/api';
import { Attendance } from '../types/models';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusPill, toneForStatus } from '../components/ui/StatusPill';
import { GradientButton } from '../components/ui/GradientButton';
import { AttendanceLogSkeleton } from '../components/ui/Skeleton';
import { formatDate, formatTime, formatWorkMinutes } from '../utils/formatters';
import { radius, spacing } from '../theme/theme';

export const AttendanceScreen: React.FC = () => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  const [now, setNow] = useState(new Date());
  const [todayAtt, setTodayAtt] = useState<Attendance | null>(null);
  const [history, setHistory] = useState<Attendance[]>([]);
  const [workMode, setWorkMode] = useState<'Office' | 'WFH' | 'OnDuty'>('Office');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [regModal, setRegModal] = useState<Attendance | null>(null);
  const [regReason, setRegReason] = useState('');

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [todayRes, histRes] = await Promise.all([
        hrApi.getTodayAttendance(),
        hrApi.getAttendanceHistory(
          new Date().getMonth() + 1,
          new Date().getFullYear()
        ),
      ]);
      setTodayAtt(todayRes?.attendance || null);
      setHistory(histRes || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const getCoords = async () => {
    const fallback = {
      latitude: 0,
      longitude: 0,
      text: workMode === 'WFH' ? 'Work From Home' : workMode === 'OnDuty' ? 'On Duty' : 'Mobile App',
    };

    const fetchLocation = async () => {
      try {
        const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => false);
        if (!servicesEnabled) return fallback;

        const { status } = await Location.getForegroundPermissionsAsync();
        if (status !== 'granted') return fallback;

        const lastKnown = await Location.getLastKnownPositionAsync().catch(() => null);
        if (lastKnown) {
          return {
            latitude: lastKnown.coords.latitude,
            longitude: lastKnown.coords.longitude,
            text: `${lastKnown.coords.latitude.toFixed(4)}, ${lastKnown.coords.longitude.toFixed(4)}`,
          };
        }

        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Low,
        }).catch(() => null);
        if (!loc) return fallback;
        return {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
          text: `${loc.coords.latitude.toFixed(4)}, ${loc.coords.longitude.toFixed(4)}`,
        };
      } catch {
        return fallback;
      }
    };

    // Hard outer 2.5s cap: Punch In / Punch Out can NEVER get stuck on "Please wait..."!
    const hardTimeout = new Promise<typeof fallback>((resolve) =>
      setTimeout(() => resolve(fallback), 2500)
    );
    return Promise.race([fetchLocation(), hardTimeout]);
  };

  const handleCheckInOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const coords = await getCoords();
      const isCheckedIn = !!todayAtt?.checkInTime && !todayAtt?.checkOutTime;
      if (isCheckedIn) {
        const res = await hrApi.checkOut({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        if (res?.record) setTodayAtt(res.record);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert('Punched Out', res?.message || 'Have a great rest of your day!');
      } else {
        const res = await hrApi.checkIn({
          latitude: coords.latitude,
          longitude: coords.longitude,
          workMode,
          locationText: coords.text,
        });
        if (res?.record) setTodayAtt(res.record);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert('Punched In', res?.message || `You are punched in (${workMode}).`);
      }
      await loadData();
    } catch (err: any) {
      Alert.alert('Attendance Error', err?.message || 'Action failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegularize = async () => {
    if (!regModal || !regReason.trim()) return;
    try {
      await hrApi.regularizeAttendance(regModal.id, regReason.trim());
      Alert.alert('Submitted', 'Regularization request sent for approval.');
      setRegModal(null);
      setRegReason('');
      loadData();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not submit request.');
    }
  };

  const isCheckedIn = !!todayAtt?.checkInTime && !todayAtt?.checkOutTime;
  const isCheckedOut = !!todayAtt?.checkOutTime;

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <ScreenHeader
        title="Attendance"
        subtitle="Smart GPS geofence check-in & shift log"
      />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 110 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadData();
              setRefreshing(false);
            }}
            tintColor={theme.primary}
          />
        }
      >
        {/* Clock & Action Card */}
        <GlassCard style={styles.clockCard}>
          <Text style={[styles.clockTime, { color: theme.text }]}>
            {now.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </Text>
          <Text style={[styles.clockDate, { color: theme.textMuted }]}>
            {now.toLocaleDateString([], {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </Text>

          {/* Work Mode Pills */}
          {!isCheckedIn && !isCheckedOut && (
            <View style={styles.modeRow}>
              {(['Office', 'WFH', 'OnDuty'] as const).map((m) => {
                const active = workMode === m;
                return (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setWorkMode(m)}
                    style={[
                      styles.modePill,
                      {
                        backgroundColor: active ? theme.primary : theme.surfaceSoft,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? '#FFFFFF' : theme.textSecondary,
                        fontWeight: '700',
                        fontSize: 12.5,
                      }}
                    >
                      {m === 'OnDuty' ? 'On Duty' : m}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Big Pulse Check-In / Check-Out Button */}
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={busy}
            onPress={handleCheckInOut}
            style={{ marginVertical: 20 }}
          >
            <LinearGradient
              colors={
                isCheckedIn
                  ? theme.gradients.rose
                  : theme.gradients.emerald
              }
              style={styles.punchCircle}
            >
              <Ionicons
                name={
                  isCheckedIn
                    ? 'log-out-outline'
                    : 'finger-print'
                }
                size={46}
                color="#FFFFFF"
              />
              <Text style={styles.punchText}>
                {busy
                  ? 'Please wait...'
                  : isCheckedIn
                  ? 'PUNCH OUT'
                  : 'PUNCH IN'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={[styles.statLabel, { color: theme.textMuted }]}>Check In</Text>
              <Text style={[styles.statVal, { color: theme.text }]}>
                {todayAtt?.checkInTime ? formatTime(todayAtt.checkInTime) : '--:--'}
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statLabel, { color: theme.textMuted }]}>Check Out</Text>
              <Text style={[styles.statVal, { color: theme.text }]}>
                {todayAtt?.checkOutTime ? formatTime(todayAtt.checkOutTime) : '--:--'}
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statLabel, { color: theme.textMuted }]}>Hours</Text>
              <Text style={[styles.statVal, { color: theme.text }]}>
                {formatWorkMinutes(todayAtt?.workMinutes)}
              </Text>
            </View>
          </View>
        </GlassCard>

        {/* Monthly History */}
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          This Month&apos;s Log
        </Text>
        {loading ? (
          <AttendanceLogSkeleton />
        ) : history.length === 0 ? (
          <GlassCard>
            <Text style={{ color: theme.textMuted, textAlign: 'center' }}>
              No attendance records for this month yet.
            </Text>
          </GlassCard>
        ) : (
          history.map((item) => (
            <GlassCard key={item.id} style={styles.histCard}>
              <View style={styles.histTop}>
                <View>
                  <Text style={[styles.histDate, { color: theme.text }]}>
                    {formatDate(item.date)}
                  </Text>
                  <Text style={[styles.histMeta, { color: theme.textMuted }]}>
                    {item.checkInTime ? formatTime(item.checkInTime) : '--'} →{' '}
                    {item.checkOutTime ? formatTime(item.checkOutTime) : '--'} •{' '}
                    {item.workMode}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <StatusPill
                    label={item.status}
                    tone={toneForStatus(item.status)}
                    small
                  />
                  <Text style={[styles.histHours, { color: theme.textSecondary }]}>
                    {formatWorkMinutes(item.workMinutes)}
                  </Text>
                </View>
              </View>
              {(item.isLate || item.status === 'Absent' || item.status === 'HalfDay') &&
                !item.isRegularisationRequested && (
                  <TouchableOpacity
                    onPress={() => setRegModal(item)}
                    style={{ marginTop: 8 }}
                  >
                    <Text style={{ color: theme.primary, fontSize: 12.5, fontWeight: '700' }}>
                      Request Regularization →
                    </Text>
                  </TouchableOpacity>
                )}
            </GlassCard>
          ))
        )}
      </ScrollView>

      <Modal
        visible={!!regModal}
        transparent
        animationType="fade"
        onRequestClose={() => setRegModal(null)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              Regularize Attendance
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 12.5, marginTop: 4 }}>
              {regModal ? formatDate(regModal.date) : ''}
            </Text>
            <TextInput
              style={[
                styles.reasonInput,
                {
                  backgroundColor: theme.bgElevated,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
              placeholder="Reason for late login / missed punch..."
              placeholderTextColor={theme.textMuted}
              multiline
              value={regReason}
              onChangeText={setRegReason}
            />
            <GradientButton title="Submit Request" onPress={handleRegularize} />
            <TouchableOpacity
              onPress={() => setRegModal(null)}
              style={{ marginTop: 12, alignItems: 'center' }}
            >
              <Text style={{ color: theme.textMuted, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  clockCard: { alignItems: 'center', marginBottom: spacing.xl },
  clockTime: {
    fontSize: 38,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  clockDate: { fontSize: 13, marginTop: 4 },
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  modePill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  punchCircle: {
    width: 152,
    height: 152,
    borderRadius: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
  },
  punchText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,163,184,0.12)',
  },
  statBox: { alignItems: 'center' },
  statLabel: { fontSize: 11.5, fontWeight: '600' },
  statVal: { fontSize: 15, fontWeight: '800', marginTop: 3, fontVariant: ['tabular-nums'] },
  statDivider: { width: 1, height: 32 },
  sectionTitle: { fontSize: 17, fontWeight: '800', marginBottom: 10 },
  histCard: { marginBottom: 10, padding: 14 },
  histTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  histDate: { fontSize: 14.5, fontWeight: '700' },
  histMeta: { fontSize: 12, marginTop: 3 },
  histHours: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 24 },
  modalCard: { borderRadius: radius.xl, borderWidth: 1, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  reasonInput: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 12,
    minHeight: 90,
    marginVertical: 14,
    textAlignVertical: 'top',
  },
});
