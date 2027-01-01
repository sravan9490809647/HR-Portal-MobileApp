import React, { useEffect, useRef } from 'react';
import { Animated, View, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { radius, spacing } from '../../theme/theme';

interface SkeletonBoxProps {
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Smooth pulsing skeleton placeholder that adapts seamlessly to Dark & Light themes.
 */
export const SkeletonBox: React.FC<SkeletonBoxProps> = ({
  width = '100%',
  height,
  borderRadius = 8,
  style,
}) => {
  const { mode } = useTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor:
            mode === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.09)',
          opacity,
        },
        style,
      ]}
    />
  );
};

export const DashboardSkeleton: React.FC = () => {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 14 }}>
      {/* Hero card skeleton */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border, padding: 20 },
        ]}
      >
        <View style={styles.rowBetween}>
          <View style={{ gap: 10, flex: 1 }}>
            <SkeletonBox width={120} height={22} borderRadius={999} />
            <SkeletonBox width={160} height={36} borderRadius={10} />
            <SkeletonBox width={140} height={14} borderRadius={6} />
          </View>
          <SkeletonBox width={92} height={92} borderRadius={18} />
        </View>
      </View>

      {/* 2x2 Bento Grid skeleton */}
      <View style={styles.bentoGrid}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.bentoTile,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <SkeletonBox width={38} height={38} borderRadius={12} />
            <SkeletonBox width={54} height={26} borderRadius={8} style={{ marginTop: 12 }} />
            <SkeletonBox width="72%" height={13} borderRadius={6} style={{ marginTop: 6 }} />
            <SkeletonBox width="55%" height={11} borderRadius={6} style={{ marginTop: 8 }} />
          </View>
        ))}
      </View>

      {/* Announcements skeleton */}
      <SkeletonBox width={140} height={18} borderRadius={6} style={{ marginTop: 4 }} />
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border, gap: 12 },
        ]}
      >
        {[0, 1].map((i) => (
          <View key={i} style={{ gap: 6 }}>
            <SkeletonBox width={80} height={18} borderRadius={999} />
            <SkeletonBox width="85%" height={16} borderRadius={6} />
            <SkeletonBox width="65%" height={12} borderRadius={6} />
          </View>
        ))}
      </View>
    </View>
  );
};

export const AttendanceLogSkeleton: React.FC = () => {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border, padding: 14 },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ gap: 6, flex: 1 }}>
              <SkeletonBox width={110} height={15} borderRadius={6} />
              <SkeletonBox width={170} height={12} borderRadius={6} />
            </View>
            <View style={{ gap: 6, alignItems: 'flex-end' }}>
              <SkeletonBox width={64} height={20} borderRadius={999} />
              <SkeletonBox width={52} height={12} borderRadius={6} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
};

export const WorkSkeleton: React.FC = () => {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.balRow}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.balCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <SkeletonBox width={34} height={24} borderRadius={6} />
            <SkeletonBox width={42} height={11} borderRadius={5} style={{ marginTop: 6 }} />
          </View>
        ))}
      </View>
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border, padding: 14, gap: 8 },
          ]}
        >
          <View style={styles.rowBetween}>
            <SkeletonBox width={96} height={18} borderRadius={999} />
            <SkeletonBox width={70} height={18} borderRadius={999} />
          </View>
          <SkeletonBox width="75%" height={16} borderRadius={6} />
          <SkeletonBox width="52%" height={12} borderRadius={6} />
        </View>
      ))}
    </View>
  );
};

export const ChatListSkeleton: React.FC = () => {
  const { theme } = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.lg, gap: 10 }}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View
          key={i}
          style={[
            styles.convRow,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <SkeletonBox width={50} height={50} borderRadius={25} />
          <View style={{ flex: 1, gap: 7 }}>
            <View style={styles.rowBetween}>
              <SkeletonBox width="52%" height={15} borderRadius={6} />
              <SkeletonBox width={42} height={11} borderRadius={5} />
            </View>
            <SkeletonBox width="78%" height={13} borderRadius={6} />
            <SkeletonBox width={66} height={16} borderRadius={999} />
          </View>
        </View>
      ))}
    </View>
  );
};

export const ChatRoomSkeleton: React.FC = () => {
  return (
    <View style={{ padding: spacing.lg, gap: 14 }}>
      {[false, true, false, false, true, true, false].map((mine, i) => (
        <View
          key={i}
          style={{
            flexDirection: 'row',
            justifyContent: mine ? 'flex-end' : 'flex-start',
            alignItems: 'flex-end',
            gap: 8,
          }}
        >
          {!mine && <SkeletonBox width={28} height={28} borderRadius={14} />}
          <SkeletonBox
            width={mine ? '62%' : '68%'}
            height={i % 3 === 0 ? 58 : 42}
            borderRadius={18}
          />
        </View>
      ))}
    </View>
  );
};

export const ListCardSkeleton: React.FC<{ count?: number }> = ({ count = 5 }) => {
  const { theme } = useTheme();
  return (
    <View style={{ padding: spacing.lg, gap: 10 }}>
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.convRow,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <SkeletonBox width={42} height={42} borderRadius={21} />
          <View style={{ flex: 1, gap: 6 }}>
            <SkeletonBox width="58%" height={15} borderRadius={6} />
            <SkeletonBox width="82%" height={12} borderRadius={6} />
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  bentoTile: {
    width: '48%',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  balRow: {
    flexDirection: 'row',
    gap: 8,
  },
  balCard: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 12,
  },
});
