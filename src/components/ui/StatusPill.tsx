import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { radius } from '../../theme/theme';

interface StatusPillProps {
  label: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  dot?: boolean;
  small?: boolean;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  label,
  tone = 'neutral',
  dot = false,
  small = false,
}) => {
  const { theme } = useTheme();

  const colors = {
    primary: { bg: theme.primaryGlow, fg: '#A5B4FC' },
    success: { bg: theme.successSoft, fg: theme.success },
    warning: { bg: theme.warningSoft, fg: theme.warning },
    danger: { bg: theme.dangerSoft, fg: theme.danger },
    info: { bg: theme.infoSoft, fg: theme.info },
    neutral: { bg: theme.surfaceSoft, fg: theme.textSecondary },
  }[tone];

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: colors.bg,
          paddingHorizontal: small ? 8 : 10,
          paddingVertical: small ? 3 : 4,
        },
      ]}
    >
      {dot && <View style={[styles.dot, { backgroundColor: colors.fg }]} />}
      <Text
        style={[
          styles.text,
          { color: colors.fg, fontSize: small ? 10.5 : 11.5 },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
};

export const toneForStatus = (
  status?: string
): 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' => {
  const s = (status || '').toLowerCase();
  if (['approved', 'completed', 'paid', 'present', 'in office', 'online', 'active'].includes(s))
    return 'success';
  if (['pending', 'late', 'waiting', 'halfday', 'wfh', 'on duty', 'medium'].includes(s))
    return 'warning';
  if (['rejected', 'absent', 'cancelled', 'urgent', 'high', 'on leave'].includes(s))
    return 'danger';
  if (['in progress', 'financeapproved', 'approvedbymanager'].includes(s))
    return 'info';
  return 'neutral';
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    gap: 5,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
