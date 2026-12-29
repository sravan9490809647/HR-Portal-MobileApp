import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCall } from '../../context/CallContext';
import { Avatar } from '../ui/Avatar';

export const IncomingCallModal: React.FC = () => {
  const { incomingCall, acceptIncoming, declineIncoming } = useCall();
  const insets = useSafeAreaInsets();

  const pulse1 = useRef(new Animated.Value(0)).current;
  const pulse2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!incomingCall) return;

    const anim = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulse1, { toValue: 1, duration: 1500, useNativeDriver: true }),
          Animated.timing(pulse1, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.delay(550),
          Animated.timing(pulse2, { toValue: 1, duration: 1500, useNativeDriver: true }),
          Animated.timing(pulse2, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [incomingCall, pulse1, pulse2]);

  if (!incomingCall) return null;

  const isGroup = incomingCall.conversationType !== 'Direct';
  const isVideo = incomingCall.callType === 'video';

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent>
      <LinearGradient
        colors={['#060913', '#1E1B4B', '#0B1120']}
        style={[
          styles.container,
          { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 42 },
        ]}
      >
        <View style={styles.topBlock}>
          <View style={styles.badge}>
            <Ionicons
              name={isVideo ? 'videocam' : 'call'}
              size={14}
              color="#34D399"
            />
            <Text style={styles.badgeText}>
              {isGroup
                ? `INCOMING GROUP ${isVideo ? 'VIDEO' : 'AUDIO'} CALL`
                : `INCOMING ${isVideo ? 'VIDEO' : 'AUDIO'} CALL`}
            </Text>
          </View>
          <Text style={styles.callerName}>
            {isGroup ? incomingCall.conversationName : incomingCall.callerName}
          </Text>
          <Text style={styles.subText}>
            {isGroup
              ? `${incomingCall.callerName} is ringing the group...`
              : 'Collabgenics HR • Ringing...'}
          </Text>
        </View>

        {/* Concentric pulsing ring avatar */}
        <View style={styles.avatarStage}>
          <Animated.View
            style={[
              styles.pulseRing,
              {
                opacity: pulse1.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
                transform: [
                  { scale: pulse1.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) },
                ],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.pulseRing,
              {
                opacity: pulse2.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                transform: [
                  { scale: pulse2.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) },
                ],
              },
            ]}
          />
          <Avatar
            name={isGroup ? incomingCall.conversationName : incomingCall.callerName}
            seed={incomingCall.conversationId}
            size={124}
            ringColor="#34D399"
          />
        </View>

        {/* Call Actions */}
        <View style={styles.actions}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
              declineIncoming();
            }}
            style={styles.actionWrap}
          >
            <LinearGradient colors={['#E11D48', '#F43F5E']} style={styles.actionCircle}>
              <Ionicons
                name="call"
                size={30}
                color="#FFFFFF"
                style={{ transform: [{ rotate: '135deg' }] }}
              />
            </LinearGradient>
            <Text style={styles.actionLabel}>Decline</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              acceptIncoming(false);
            }}
            style={styles.actionWrap}
          >
            <LinearGradient colors={['#0891B2', '#06B6D4']} style={styles.actionCircle}>
              <Ionicons name="call" size={28} color="#FFFFFF" />
            </LinearGradient>
            <Text style={styles.actionLabel}>Audio</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              acceptIncoming(true);
            }}
            style={styles.actionWrap}
          >
            <LinearGradient colors={['#059669', '#10B981']} style={styles.actionCircle}>
              <Ionicons name="videocam" size={30} color="#FFFFFF" />
            </LinearGradient>
            <Text style={styles.actionLabel}>Video</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  topBlock: { alignItems: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16,185,129,0.16)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.4)',
  },
  badgeText: {
    color: '#6EE7B7',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  callerName: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '800',
    marginTop: 18,
    textAlign: 'center',
  },
  subText: {
    color: 'rgba(203,213,225,0.85)',
    fontSize: 15,
    marginTop: 6,
  },
  avatarStage: {
    width: 240,
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 2,
    borderColor: '#10B981',
    backgroundColor: 'rgba(16,185,129,0.14)',
  },
  actions: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  actionWrap: { alignItems: 'center', gap: 10 },
  actionCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  actionLabel: {
    color: '#E2E8F0',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
