import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Modal,
  FlatList,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { hrApi } from '../services/api';
import { environment } from '../environments/environment';
import { Avatar } from '../components/ui/Avatar';
import { GlassCard } from '../components/ui/GlassCard';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { StatusPill } from '../components/ui/StatusPill';
import { ListCardSkeleton } from '../components/ui/Skeleton';
import { formatDate, formatFileSize } from '../utils/formatters';
import { radius, spacing } from '../theme/theme';

export const MoreScreen: React.FC = () => {
  const { theme, mode, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const { settings, updateSettings, updatePresenceLive } = useChat();
  const insets = useSafeAreaInsets();

  const [sheet, setSheet] = useState<
    null | 'directory' | 'documents' | 'holidays' | 'announcements'
  >(null);
  const [items, setItems] = useState<any[]>([]);
  const [loadingSheet, setLoadingSheet] = useState(false);

  useEffect(() => {
    if (!sheet) return;
    setItems([]);
    setLoadingSheet(true);
    const load = async () => {
      try {
        if (sheet === 'directory') setItems(await hrApi.getEmployees());
        if (sheet === 'documents') setItems(await hrApi.getDocuments());
        if (sheet === 'holidays') setItems(await hrApi.getHolidays());
        if (sheet === 'announcements') setItems(await hrApi.getAnnouncements());
      } catch {
        setItems([]);
      } finally {
        setLoadingSheet(false);
      }
    };
    load();
  }, [sheet]);

  const confirmLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const isAppearOffline = settings.presencePreference === 'Offline';

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <ScreenHeader title="Profile & More" subtitle={user?.companyName || 'Collabgenics HR'} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 110 }}
      >
        {/* Profile Hero */}
        <LinearGradient
          colors={theme.gradients.hero}
          style={[styles.profileHero, { borderColor: theme.borderStrong }]}
        >
          <Avatar
            name={user?.fullName || 'User'}
            size={62}
            showPresence
            online={!isAppearOffline}
            ringColor="#818CF8"
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.profName}>{user?.fullName}</Text>
            <Text style={styles.profEmail}>{user?.email}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              <StatusPill label={user?.role || 'Employee'} tone="primary" small />
              <StatusPill label={user?.employeeCode || 'EMP'} tone="info" small />
            </View>
          </View>
        </LinearGradient>

        {/* Quick HR Modules */}
        <Text style={[styles.secTitle, { color: theme.text }]}>Company Hub</Text>
        <View style={styles.tileGrid}>
          {[
            { key: 'directory', icon: 'people', label: 'Directory', color: '#6366F1' },
            { key: 'documents', icon: 'document-text', label: 'Documents', color: '#06B6D4' },
            { key: 'holidays', icon: 'sunny', label: 'Holidays', color: '#F59E0B' },
            { key: 'announcements', icon: 'megaphone', label: 'News', color: '#EC4899' },
          ].map((tile) => (
            <TouchableOpacity
              key={tile.key}
              activeOpacity={0.8}
              onPress={() => setSheet(tile.key as any)}
              style={[
                styles.gridTile,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={[styles.gridIcon, { backgroundColor: `${tile.color}22` }]}>
                <Ionicons name={tile.icon as any} size={22} color={tile.color} />
              </View>
              <Text style={[styles.gridLabel, { color: theme.text }]}>{tile.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Preferences */}
        <Text style={[styles.secTitle, { color: theme.text }]}>Preferences</Text>
        <GlassCard padded={false}>
          <View style={styles.prefRow}>
            <View style={styles.prefLeft}>
              <Ionicons
                name={mode === 'dark' ? 'moon' : 'sunny'}
                size={20}
                color={theme.primary}
              />
              <View>
                <Text style={[styles.prefTitle, { color: theme.text }]}>Dark Mode</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  Obsidian glass visual theme
                </Text>
              </View>
            </View>
            <Switch
              value={mode === 'dark'}
              onValueChange={toggleTheme}
              trackColor={{ false: '#64748B', true: theme.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.prefRow, { borderTopWidth: 1, borderTopColor: theme.border }]}>
            <View style={styles.prefLeft}>
              <Ionicons
                name="radio-button-on"
                size={20}
                color={isAppearOffline ? theme.textMuted : theme.success}
              />
              <View>
                <Text style={[styles.prefTitle, { color: theme.text }]}>
                  Appear Online in Chat
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  Toggle off to appear offline to colleagues
                </Text>
              </View>
            </View>
            <Switch
              value={!isAppearOffline}
              onValueChange={(val) => updatePresenceLive(val ? 'Online' : 'Offline')}
              trackColor={{ false: '#64748B', true: theme.success }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.prefRow, { borderTopWidth: 1, borderTopColor: theme.border }]}>
            <View style={styles.prefLeft}>
              <Ionicons name="notifications" size={20} color={theme.warning} />
              <View>
                <Text style={[styles.prefTitle, { color: theme.text }]}>
                  Sound & Vibration Alerts
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  Ring for calls & ping for messages
                </Text>
              </View>
            </View>
            <Switch
              value={settings.soundNotifications}
              onValueChange={(val) => updateSettings({ soundNotifications: val })}
              trackColor={{ false: '#64748B', true: theme.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </GlassCard>

        {/* Environment info */}
        <GlassCard style={{ marginTop: spacing.lg }}>
          <View style={styles.envRow}>
            <Ionicons name="server-outline" size={18} color={theme.info} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                Backend Endpoint (environment.ts)
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                {environment.apiBaseUrl}
              </Text>
            </View>
            <StatusPill label={`v${environment.version}`} tone="info" small />
          </View>
        </GlassCard>

        {/* Logout */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={confirmLogout}
          style={[
            styles.logoutBtn,
            { backgroundColor: theme.dangerSoft, borderColor: 'rgba(244,63,94,0.35)' },
          ]}
        >
          <Ionicons name="log-out-outline" size={20} color={theme.danger} />
          <Text style={[styles.logoutText, { color: theme.danger }]}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Module Modal Sheet */}
      <Modal
        visible={!!sheet}
        animationType="slide"
        onRequestClose={() => setSheet(null)}
      >
        <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
          <ScreenHeader
            title={
              sheet === 'directory'
                ? 'Company Directory'
                : sheet === 'documents'
                ? 'My Documents'
                : sheet === 'holidays'
                ? 'Holiday Calendar'
                : 'Announcements'
            }
            onBack={() => setSheet(null)}
          />
          {loadingSheet ? (
            <ListCardSkeleton count={6} />
          ) : (
          <FlatList
            data={items}
            keyExtractor={(item, idx) => String(item.id ?? idx)}
            contentContainerStyle={{ padding: spacing.lg, gap: 10 }}
            renderItem={({ item }) => (
              <GlassCard style={{ padding: 14 }}>
                {sheet === 'directory' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Avatar name={item.fullName} size={42} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                        {item.fullName}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12.5 }}>
                        {item.designationName} • {item.departmentName}
                      </Text>
                      <Text style={{ color: theme.primary, fontSize: 12, marginTop: 2 }}>
                        {item.email}
                      </Text>
                    </View>
                  </View>
                )}
                {sheet === 'documents' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Ionicons name="document-text" size={28} color={theme.info} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '700' }}>
                        {item.title || item.fileName}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {item.documentType} • {formatFileSize(item.fileSizeBytes)}
                      </Text>
                    </View>
                  </View>
                )}
                {sheet === 'holidays' && (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                        {item.name}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12.5, marginTop: 2 }}>
                        {formatDate(item.date)}
                      </Text>
                    </View>
                    <StatusPill label={item.type || 'Holiday'} tone="warning" small />
                  </View>
                )}
                {sheet === 'announcements' && (
                  <View>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                      {item.title}
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 4, lineHeight: 19 }}>
                      {item.content}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11.5, marginTop: 6 }}>
                      {item.createdByName} • {formatDate(item.publishDate)}
                    </Text>
                  </View>
                )}
              </GlassCard>
            )}
          />
          )}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  profileHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: radius.xl,
    borderWidth: 1,
    marginBottom: spacing.xl,
  },
  profName: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  profEmail: { color: 'rgba(226,232,240,0.8)', fontSize: 12.5, marginTop: 2 },
  secTitle: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: spacing.xl,
  },
  gridTile: {
    width: '48.2%',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  gridIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridLabel: { fontSize: 14, fontWeight: '700' },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    gap: 10,
  },
  prefLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  prefTitle: { fontSize: 14.5, fontWeight: '700' },
  envRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: spacing.xl,
    paddingVertical: 14,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  logoutText: { fontSize: 15, fontWeight: '800' },
});
