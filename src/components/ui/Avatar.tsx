import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getAvatarGradient } from '../../theme/theme';
import { getInitials } from '../../utils/formatters';
import { useTheme } from '../../context/ThemeContext';

interface AvatarProps {
  name: string;
  size?: number;
  seed?: string | number;
  online?: boolean;
  showPresence?: boolean;
  ringColor?: string;
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  size = 44,
  seed,
  online,
  showPresence = false,
  ringColor,
}) => {
  const { theme } = useTheme();
  const colors = getAvatarGradient(seed ?? name);
  const dotSize = Math.max(10, Math.round(size * 0.27));

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
        ringColor
          ? {
              borderWidth: 2,
              borderColor: ringColor,
              padding: 2,
            }
          : null,
      ]}
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.circle,
          {
            width: '100%',
            height: '100%',
            borderRadius: size / 2,
          },
        ]}
      >
        <Text
          style={[
            styles.initials,
            { fontSize: Math.max(11, Math.round(size * 0.36)) },
          ]}
        >
          {getInitials(name)}
        </Text>
      </LinearGradient>

      {showPresence && (
        <View
          style={[
            styles.presenceDot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: online ? theme.success : theme.textMuted,
              borderColor: theme.bgElevated,
            },
          ]}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: '#FFFFFF',
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  presenceDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    borderWidth: 2,
  },
});
