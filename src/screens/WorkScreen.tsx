import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { hrApi } from '../services/api';
import {
  EmployeeTask,
  Expense,
  LeaveBalance,
  LeaveRequest,
} from '../types/models';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { GlassCard } from '../components/ui/GlassCard';
import { StatusPill, toneForStatus } from '../components/ui/StatusPill';
import { GradientButton } from '../components/ui/GradientButton';
import { EmptyState } from '../components/ui/EmptyState';
import { WorkSkeleton } from '../components/ui/Skeleton';
import { formatCurrency, formatShortDate } from '../utils/formatters';
import { radius, spacing } from '../theme/theme';

type WorkTab = 'leaves' | 'tasks' | 'expenses';

export const WorkScreen: React.FC = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const isApprover = ['SuperAdmin', 'CompanyAdmin', 'HRAdmin', 'Manager', 'Finance'].includes(
    user?.role || ''
  );

  const [tab, setTab] = useState<WorkTab>('leaves');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [balance, setBalance] = useState<LeaveBalance | null>(null);
  const [myLeaves, setMyLeaves] = useState<LeaveRequest[]>([]);
  const [pendingLeaves, setPendingLeaves] = useState<LeaveRequest[]>([]);
  const [tasks, setTasks] = useState<EmployeeTask[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  // Leave Apply Modal
  const [leaveModal, setLeaveModal] = useState(false);
  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [fromDate, setFromDate] = useState(new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');

  // Expense Modal
  const [expModal, setExpModal] = useState(false);
  const [expCategory, setExpCategory] = useState('Travel');
  const [expAmount, setExpAmount] = useState('');
  const [expProject, setExpProject] = useState('');
  const [expDesc, setExpDesc] = useState('');

  const loadAll = useCallback(async () => {
    const [b, ml, pl, t, e] = await Promise.allSettled([
      hrApi.getLeaveBalance(),
      hrApi.getMyLeaves(),
      isApprover ? hrApi.getPendingLeaveApprovals() : Promise.resolve([]),
      hrApi.getTasks(),
      hrApi.getExpenses(),
    ]);
    if (b.status === 'fulfilled') setBalance(b.value);
    if (ml.status === 'fulfilled') setMyLeaves(ml.value || []);
    if (pl.status === 'fulfilled') setPendingLeaves((pl.value as LeaveRequest[]) || []);
    if (t.status === 'fulfilled') setTasks(t.value || []);
    if (e.status === 'fulfilled') setExpenses(e.value || []);
    setLoading(false);
  }, [isApprover]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleApplyLeave = async () => {
    if (!leaveReason.trim()) {
      Alert.alert('Missing Reason', 'Please enter a reason for your leave.');
      return;
    }
    try {
      await hrApi.applyLeave({ leaveType, fromDate, toDate, reason: leaveReason.trim() });
      Alert.alert('Leave Applied', 'Your request has been submitted.');
      setLeaveModal(false);
      setLeaveReason('');
      loadAll();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to apply leave.');
    }
  };

  const handleLeaveAction = async (id: number, status: 'Approved' | 'Rejected') => {
    try {
      await hrApi.actionLeave(id, status);
      loadAll();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Action failed.');
    }
  };

  const handleCycleTaskStatus = async (task: EmployeeTask) => {
    const next =
      task.status === 'Not Started'
        ? { status: 'In Progress', progress: 50 }
        : task.status === 'In Progress'
        ? { status: 'Completed', progress: 100 }
        : { status: 'In Progress', progress: 50 };
    try {
      await hrApi.updateTaskStatus(task.id, next.status, next.progress);
      loadAll();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update task.');
    }
  };

  const handleSubmitExpense = async () => {
    const amount = Number(expAmount);
    if (!amount || amount <= 0 || !expDesc.trim()) {
      Alert.alert('Invalid Expense', 'Enter a valid amount and description.');
      return;
    }
    try {
      await hrApi.submitExpense({
        date: new Date().toISOString().slice(0, 10),
        category: expCategory,
        amount,
        clientOrProject: expProject.trim() || 'Internal',
        description: expDesc.trim(),
        paymentMethod: 'Self Paid',
      });
      Alert.alert('Expense Submitted', 'Sent for review.');
      setExpModal(false);
      setExpAmount('');
      setExpDesc('');
      setExpProject('');
      loadAll();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not submit expense.');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <ScreenHeader
        title="Workspace"
        subtitle="Leaves, tasks & expense claims"
        right={
          tab !== 'tasks' ? (
            <TouchableOpacity
              onPress={() => (tab === 'leaves' ? setLeaveModal(true) : setExpModal(true))}
              style={[styles.addBtn, { backgroundColor: theme.primary }]}
            >
              <Ionicons name="add" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          ) : undefined
        }
      />

      {/* Segmented Tabs */}
      <View
        style={[
          styles.segment,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {(
          [
            { key: 'leaves', label: 'Leaves', icon: 'calendar-outline' },
            { key: 'tasks', label: 'Tasks', icon: 'checkbox-outline' },
            { key: 'expenses', label: 'Expenses', icon: 'wallet-outline' },
          ] as const
        ).map((t) => {
          const active = tab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[styles.segBtn, active && { backgroundColor: theme.primary }]}
            >
              <Ionicons
                name={t.icon}
                size={15}
                color={active ? '#FFFFFF' : theme.textMuted}
              />
              <Text
                style={[
                  styles.segText,
                  { color: active ? '#FFFFFF' : theme.textMuted },
                ]}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 110 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadAll();
              setRefreshing(false);
            }}
            tintColor={theme.primary}
          />
        }
      >
        {loading ? (
          <WorkSkeleton />
        ) : (
        <>
        {tab === 'leaves' && (
          <>
            <View style={styles.balRow}>
              {[
                { label: 'Casual', val: balance?.casualLeave ?? 0, color: theme.primary },
                { label: 'Sick', val: balance?.sickLeave ?? 0, color: theme.danger },
                { label: 'Earned', val: balance?.earnedLeave ?? 0, color: theme.success },
                { label: 'Optional', val: balance?.optionalHoliday ?? 0, color: theme.warning },
              ].map((b) => (
                <GlassCard key={b.label} style={styles.balCard} padded={false}>
                  <Text style={[styles.balVal, { color: b.color }]}>{b.val}</Text>
                  <Text style={[styles.balLabel, { color: theme.textMuted }]}>
                    {b.label}
                  </Text>
                </GlassCard>
              ))}
            </View>

            {pendingLeaves.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Pending Approvals ({pendingLeaves.length})
                </Text>
                {pendingLeaves.map((l) => (
                  <GlassCard key={`p-${l.id}`} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.cardTitle, { color: theme.text }]}>
                        {l.employeeName}
                      </Text>
                      <StatusPill label={l.leaveType} tone="info" small />
                    </View>
                    <Text style={{ color: theme.textMuted, fontSize: 12.5, marginTop: 4 }}>
                      {formatShortDate(l.fromDate)} → {formatShortDate(l.toDate)} ({l.daysCount}d)
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 4 }}>
                      {l.reason}
                    </Text>
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={[styles.miniBtn, { backgroundColor: theme.successSoft }]}
                        onPress={() => handleLeaveAction(l.id, 'Approved')}
                      >
                        <Text style={{ color: theme.success, fontWeight: '700', fontSize: 12.5 }}>
                          Approve
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.miniBtn, { backgroundColor: theme.dangerSoft }]}
                        onPress={() => handleLeaveAction(l.id, 'Rejected')}
                      >
                        <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 12.5 }}>
                          Reject
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </GlassCard>
                ))}
              </>
            )}

            <Text style={[styles.sectionTitle, { color: theme.text }]}>My Requests</Text>
            {myLeaves.length === 0 ? (
              <EmptyState
                icon="calendar-outline"
                title="No leave requests yet"
                subtitle="Tap + in the top right to apply for leave."
              />
            ) : (
              myLeaves.map((l) => (
                <GlassCard key={l.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.cardTitle, { color: theme.text }]}>
                      {l.leaveType}
                    </Text>
                    <StatusPill label={l.status} tone={toneForStatus(l.status)} small />
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 12.5, marginTop: 4 }}>
                    {formatShortDate(l.fromDate)} → {formatShortDate(l.toDate)} • {l.daysCount} day(s)
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 4 }}>
                    {l.reason}
                  </Text>
                </GlassCard>
              ))
            )}
          </>
        )}

        {tab === 'tasks' &&
          (tasks.length === 0 ? (
            <EmptyState
              icon="checkbox-outline"
              title="All caught up!"
              subtitle="No tasks assigned right now."
            />
          ) : (
            tasks.map((t) => (
              <GlassCard key={t.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <StatusPill label={t.priority} tone={toneForStatus(t.priority)} small />
                  <StatusPill label={t.status} tone={toneForStatus(t.status)} small />
                </View>
                <Text style={[styles.cardTitle, { color: theme.text, marginTop: 8 }]}>
                  {t.title}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 3 }}>
                  {t.projectName || 'General'} • Due {formatShortDate(t.dueDate)}
                </Text>
                <View
                  style={[styles.progressTrack, { backgroundColor: theme.surfaceSoft }]}
                >
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.min(100, t.progressPercent || 0)}%`,
                        backgroundColor:
                          t.status === 'Completed' ? theme.success : theme.primary,
                      },
                    ]}
                  />
                </View>
                <View style={[styles.rowBetween, { marginTop: 10 }]}>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {t.assignedToName}
                  </Text>
                  <TouchableOpacity onPress={() => handleCycleTaskStatus(t)}>
                    <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12.5 }}>
                      {t.status === 'Completed' ? 'Reopen' : 'Advance Status →'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </GlassCard>
            ))
          ))}

        {tab === 'expenses' &&
          (expenses.length === 0 ? (
            <EmptyState
              icon="wallet-outline"
              title="No expenses claimed"
              subtitle="Tap + in the top right to submit an expense."
            />
          ) : (
            expenses.map((ex) => (
              <GlassCard key={ex.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {ex.category}
                  </Text>
                  <Text style={[styles.amount, { color: theme.success }]}>
                    {formatCurrency(ex.amount)}
                  </Text>
                </View>
                <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 4 }}>
                  {ex.description}
                </Text>
                <View style={[styles.rowBetween, { marginTop: 8 }]}>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {ex.clientOrProject} • {formatShortDate(ex.date)}
                  </Text>
                  <StatusPill label={ex.status} tone={toneForStatus(ex.status)} small />
                </View>
              </GlassCard>
            ))
          ))}
        </>
        )}
      </ScrollView>

      {/* Apply Leave Modal */}
      <Modal
        visible={leaveModal}
        transparent
        animationType="slide"
        onRequestClose={() => setLeaveModal(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>Apply Leave</Text>
            <View style={styles.chipRow}>
              {['Casual Leave', 'Sick Leave', 'Earned Leave'].map((lt) => (
                <TouchableOpacity
                  key={lt}
                  onPress={() => setLeaveType(lt)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: leaveType === lt ? theme.primary : theme.surfaceSoft,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: leaveType === lt ? '#FFFFFF' : theme.textSecondary,
                      fontWeight: '700',
                      fontSize: 12,
                    }}
                  >
                    {lt}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[styles.input, { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text }]}
              placeholder="From YYYY-MM-DD"
              placeholderTextColor={theme.textMuted}
              value={fromDate}
              onChangeText={setFromDate}
            />
            <TextInput
              style={[styles.input, { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text }]}
              placeholder="To YYYY-MM-DD"
              placeholderTextColor={theme.textMuted}
              value={toDate}
              onChangeText={setToDate}
            />
            <TextInput
              style={[styles.input, { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text, height: 80 }]}
              placeholder="Reason..."
              placeholderTextColor={theme.textMuted}
              multiline
              value={leaveReason}
              onChangeText={setLeaveReason}
            />
            <GradientButton title="Submit Leave Request" onPress={handleApplyLeave} />
            <TouchableOpacity onPress={() => setLeaveModal(false)} style={styles.cancelBtn}>
              <Text style={{ color: theme.textMuted, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Submit Expense Modal */}
      <Modal
        visible={expModal}
        transparent
        animationType="slide"
        onRequestClose={() => setExpModal(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>Submit Expense</Text>
            <View style={styles.chipRow}>
              {['Travel', 'Meals', 'Internet', 'Supplies'].map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setExpCategory(c)}
                  style={[
                    styles.chip,
                    { backgroundColor: expCategory === c ? theme.primary : theme.surfaceSoft },
                  ]}
                >
                  <Text
                    style={{
                      color: expCategory === c ? '#FFFFFF' : theme.textSecondary,
                      fontWeight: '700',
                      fontSize: 12,
                    }}
                  >
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[styles.input, { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text }]}
              placeholder="Amount (₹)"
              placeholderTextColor={theme.textMuted}
              keyboardType="numeric"
              value={expAmount}
              onChangeText={setExpAmount}
            />
            <TextInput
              style={[styles.input, { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text }]}
              placeholder="Project / Client"
              placeholderTextColor={theme.textMuted}
              value={expProject}
              onChangeText={setExpProject}
            />
            <TextInput
              style={[styles.input, { backgroundColor: theme.bgElevated, borderColor: theme.border, color: theme.text, height: 76 }]}
              placeholder="Description..."
              placeholderTextColor={theme.textMuted}
              multiline
              value={expDesc}
              onChangeText={setExpDesc}
            />
            <GradientButton title="Submit Claim" onPress={handleSubmitExpense} />
            <TouchableOpacity onPress={() => setExpModal(false)} style={styles.cancelBtn}>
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
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: radius.sm,
  },
  segText: { fontSize: 12.5, fontWeight: '700' },
  balRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.lg },
  balCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
  },
  balVal: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  balLabel: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  card: { marginBottom: 10, padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  amount: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  miniBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 10,
  },
  progressFill: { height: '100%', borderRadius: 3 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  modalSheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    padding: 22,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', marginBottom: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill },
  input: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
    fontSize: 14.5,
  },
  cancelBtn: { alignItems: 'center', marginTop: 12, paddingVertical: 6 },
});
