import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getRTCView, useCall } from '../../context/CallContext';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../ui/Avatar';
import { formatDuration } from '../../utils/formatters';
import { radius } from '../../theme/theme';

const CALL_REACTIONS = ['👍', '❤️', '👏', '😂', '🎉', '🔥'];

const getSafeStreamUrl = (stream: any): string | null => {
  try {
    if (stream && typeof stream.toURL === 'function') {
      const url = stream.toURL();
      return typeof url === 'string' && url.length > 0 ? url : null;
    }
  } catch {
    // ignore invalid stream
  }
  return null;
};

export const ActiveCallOverlay: React.FC = () => {
  const { user } = useAuth();
  const {
    currentCall,
    minimized,
    setMinimized,
    audioEnabled,
    videoEnabled,
    screenSharing,
    speakerOn,
    handRaised,
    connectionStatus,
    callElapsedSeconds,
    callError,
    localCameraStream,
    localScreenStream,
    remoteCameraStreams,
    remoteScreenStreams,
    floatingReactions,
    laserDot,
    toggleAudio,
    toggleVideo,
    switchCamera,
    toggleSpeaker,
    toggleScreenShare,
    toggleRaiseHand,
    sendReaction,
    extendHuddle,
    leaveCall,
    clearError,
  } = useCall();
  const insets = useSafeAreaInsets();
  const RTCView = getRTCView();

  const [showReactions, setShowReactions] = useState(false);
  const [selectedScreenOwner, setSelectedScreenOwner] = useState<number | null>(null);

  const screenPresenters = useMemo(() => {
    const list: Array<{ userId: number; name: string; stream: any; isLocal: boolean }> = [];
    if (localScreenStream && screenSharing) {
      list.push({
        userId: user?.userId || 0,
        name: 'Your Screen',
        stream: localScreenStream,
        isLocal: true,
      });
    }
    Object.entries(remoteScreenStreams).forEach(([uidStr, stream]) => {
      const uid = Number(uidStr);
      const part = currentCall?.participants.find((p) => p.userId === uid);
      list.push({
        userId: uid,
        name: part?.userName || 'Presenter',
        stream,
        isLocal: false,
      });
    });
    return list;
  }, [localScreenStream, screenSharing, remoteScreenStreams, currentCall, user?.userId]);

  if (!currentCall) return null;

  // Floating Minimized Call Pill
  if (minimized) {
    return (
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => setMinimized(false)}
        style={[styles.pipPill, { top: insets.top + 8 }]}
      >
        <LinearGradient
          colors={['#059669', '#0D9488']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.pipGrad}
        >
          <View style={styles.pipDot} />
          <Text style={styles.pipTitle} numberOfLines={1}>
            {currentCall.conversationName}
          </Text>
          <Text style={styles.pipTime}>{formatDuration(callElapsedSeconds)}</Text>
          <TouchableOpacity onPress={leaveCall} style={styles.pipEndBtn}>
            <Ionicons
              name="call"
              size={14}
              color="#FFFFFF"
              style={{ transform: [{ rotate: '135deg' }] }}
            />
          </TouchableOpacity>
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  const activePresenter =
    screenPresenters.find((p) => p.userId === selectedScreenOwner) ||
    screenPresenters[0] ||
    null;

  return (
    <Modal visible transparent={false} animationType="slide" statusBarTranslucent>
      <LinearGradient
        colors={['#050814', '#0F172A', '#060913']}
        style={[
          styles.container,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 14 },
        ]}
      >
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => setMinimized(true)} style={styles.topIconBtn}>
            <Ionicons name="chevron-down" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.callTitle} numberOfLines={1}>
              {currentCall.conversationName}
            </Text>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      connectionStatus === 'connected' ? '#10B981' : '#F59E0B',
                  },
                ]}
              />
              <Text style={styles.statusText}>
                {formatDuration(callElapsedSeconds)} • {currentCall.participantCount}{' '}
                {currentCall.participantCount === 1 ? 'participant' : 'participants'}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => extendHuddle(10)}
            style={styles.topPillBtn}
          >
            <Text style={styles.topPillText}>
              {currentCall.huddleLimitMinutes > 0 ? '+10m' : 'HD'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Warning / Info Banner */}
        {callError ? (
          <TouchableOpacity onPress={clearError} style={styles.errorBanner}>
            <Ionicons name="information-circle" size={16} color="#FDE68A" />
            <Text style={styles.errorText}>{callError}</Text>
            <Ionicons name="close" size={16} color="#FDE68A" />
          </TouchableOpacity>
        ) : null}

        {/* Screen Share Stage (if anyone is sharing) */}
        {activePresenter && (() => {
          const screenUrl = getSafeStreamUrl(activePresenter.stream);
          return (
          <View style={styles.screenStage}>
            {RTCView && screenUrl ? (
              <RTCView
                streamURL={screenUrl}
                style={styles.screenVideo}
                objectFit="contain"
                zOrder={0}
              />
            ) : (
              <View style={styles.screenFallback}>
                <Ionicons name="desktop-outline" size={44} color="#818CF8" />
                <Text style={{ color: '#E2E8F0', fontWeight: '700', marginTop: 8 }}>
                  {activePresenter.name} is sharing screen
                </Text>
              </View>
            )}
            <View style={styles.presenterBadge}>
              <Ionicons name="desktop" size={12} color="#34D399" />
              <Text style={styles.presenterText}>{activePresenter.name}</Text>
            </View>

            {/* Live Laser Pointer Dot */}
            {laserDot && laserDot.screenOwnerUserId === activePresenter.userId && (
              <View
                style={[
                  styles.laserDot,
                  {
                    left: `${Math.min(96, Math.max(4, laserDot.x * 100))}%`,
                    top: `${Math.min(96, Math.max(4, laserDot.y * 100))}%`,
                  },
                ]}
              />
            )}

            {/* Presenter switcher for multi-user screen shares */}
            {screenPresenters.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.presenterSwitcher}
                contentContainerStyle={{ gap: 6 }}
              >
                {screenPresenters.map((sp) => (
                  <TouchableOpacity
                    key={sp.userId}
                    onPress={() => setSelectedScreenOwner(sp.userId)}
                    style={[
                      styles.switchChip,
                      activePresenter.userId === sp.userId && {
                        backgroundColor: '#6366F1',
                      },
                    ]}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>
                      {sp.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
          );
        })()}

        {/* Participant Grid */}
        <ScrollView
          contentContainerStyle={[
            styles.grid,
            activePresenter && { paddingVertical: 8 },
          ]}
        >
          {currentCall.participants.map((p) => {
            const isMe = p.userId === user?.userId;
            const stream = isMe ? localCameraStream : remoteCameraStreams[p.userId];
            const streamUrl = getSafeStreamUrl(stream);
            const showVideo =
              RTCView && streamUrl && (isMe ? videoEnabled : p.videoEnabled);

            return (
              <View
                key={p.userId}
                style={[
                  styles.tile,
                  activePresenter && styles.tileSmall,
                  currentCall.participants.length === 1 && !activePresenter && styles.tileFull,
                  p.handRaisedAt && { borderColor: '#F59E0B', borderWidth: 2 },
                ]}
              >
                {showVideo ? (
                  <RTCView
                    streamURL={streamUrl}
                    style={styles.tileVideo}
                    objectFit="cover"
                    mirror={isMe}
                    zOrder={isMe ? 1 : 0}
                  />
                ) : (
                  <View style={styles.tileFallback}>
                    <Avatar
                      name={p.userName}
                      seed={p.userId}
                      size={activePresenter ? 48 : 76}
                    />
                  </View>
                )}

                {p.handRaisedAt && (
                  <View style={styles.handBadge}>
                    <Text style={{ fontSize: 14 }}>✋</Text>
                  </View>
                )}

                {p.screenSharing && (
                  <View style={styles.shareBadge}>
                    <Ionicons name="desktop" size={11} color="#FFFFFF" />
                  </View>
                )}

                <View style={styles.tileFooter}>
                  <Text style={styles.tileName} numberOfLines={1}>
                    {isMe ? 'You' : p.userName}
                  </Text>
                  <Ionicons
                    name={
                      (isMe ? audioEnabled : p.audioEnabled) ? 'mic' : 'mic-off'
                    }
                    size={13}
                    color={
                      (isMe ? audioEnabled : p.audioEnabled) ? '#34D399' : '#FB7185'
                    }
                  />
                </View>
              </View>
            );
          })}
        </ScrollView>

        {/* Floating Reactions */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {floatingReactions.map((r) => (
            <View
              key={r.id}
              style={[styles.floatReaction, { left: `${r.leftPercent}%` }]}
            >
              <Text style={{ fontSize: 34 }}>{r.emoji}</Text>
              <Text style={styles.floatName}>{r.userName}</Text>
            </View>
          ))}
        </View>

        {/* Reactions Tray */}
        {showReactions && (
          <View style={styles.reactTray}>
            {CALL_REACTIONS.map((emoji) => (
              <TouchableOpacity
                key={emoji}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  sendReaction(emoji);
                  setShowReactions(false);
                }}
                style={styles.reactBtn}
              >
                <Text style={{ fontSize: 24 }}>{emoji}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Control Dock */}
        <View style={styles.dock}>
          <TouchableOpacity
            onPress={toggleAudio}
            style={[styles.dockBtn, !audioEnabled && styles.dockBtnOff]}
          >
            <Ionicons
              name={audioEnabled ? 'mic' : 'mic-off'}
              size={22}
              color="#FFFFFF"
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={toggleVideo}
            style={[styles.dockBtn, !videoEnabled && styles.dockBtnOff]}
          >
            <Ionicons
              name={videoEnabled ? 'videocam' : 'videocam-off'}
              size={22}
              color="#FFFFFF"
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={toggleScreenShare}
            style={[
              styles.dockBtn,
              screenSharing && { backgroundColor: '#10B981' },
            ]}
          >
            <Ionicons name="desktop-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity onPress={switchCamera} style={styles.dockBtn}>
            <Ionicons name="camera-reverse-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={toggleSpeaker}
            style={[styles.dockBtn, speakerOn && { backgroundColor: 'rgba(99,102,241,0.55)' }]}
          >
            <Ionicons
              name={speakerOn ? 'volume-high' : 'volume-medium-outline'}
              size={22}
              color="#FFFFFF"
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={toggleRaiseHand}
            style={[styles.dockBtn, handRaised && { backgroundColor: '#D97706' }]}
          >
            <Text style={{ fontSize: 18 }}>✋</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setShowReactions((p) => !p)}
            style={styles.dockBtn}
          >
            <Ionicons name="happy-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Hangup Row */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
            leaveCall();
          }}
          style={styles.hangupWrap}
        >
          <LinearGradient colors={['#E11D48', '#F43F5E']} style={styles.hangupBtn}>
            <Ionicons
              name="call"
              size={24}
              color="#FFFFFF"
              style={{ transform: [{ rotate: '135deg' }] }}
            />
            <Text style={styles.hangupText}>End Call</Text>
          </LinearGradient>
        </TouchableOpacity>
      </LinearGradient>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 14 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  topIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  callTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  topPillBtn: {
    backgroundColor: 'rgba(99,102,241,0.35)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  topPillText: { color: '#E0E7FF', fontSize: 11.5, fontWeight: '800' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(245,158,11,0.18)',
    borderColor: 'rgba(245,158,11,0.4)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  errorText: { color: '#FDE68A', fontSize: 12, flex: 1 },
  screenStage: {
    height: 260,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.4)',
    marginBottom: 10,
  },
  screenVideo: { width: '100%', height: '100%' },
  screenFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  presenterBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.85)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  presenterText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  laserDot: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  presenterSwitcher: { position: 'absolute', bottom: 8, left: 8, right: 8 },
  switchChip: {
    backgroundColor: 'rgba(15,23,42,0.85)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
    flexGrow: 1,
    alignContent: 'center',
  },
  tile: {
    width: '48%',
    height: 200,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#11192E',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.18)',
  },
  tileSmall: { width: '31%', height: 116 },
  tileFull: { width: '100%', height: 360 },
  tileVideo: { width: '100%', height: '100%' },
  tileFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  handBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(245,158,11,0.9)',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  shareBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#10B981',
    borderRadius: 10,
    padding: 4,
  },
  tileFooter: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(2,6,23,0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  tileName: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700', flex: 1 },
  floatReaction: {
    position: 'absolute',
    bottom: 160,
    alignItems: 'center',
  },
  floatName: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  reactTray: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(17,25,46,0.95)',
    borderRadius: 999,
    paddingVertical: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
  },
  reactBtn: { padding: 4 },
  dock: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(17,25,46,0.92)',
    borderRadius: 28,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.16)',
  },
  dockBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockBtnOff: { backgroundColor: '#E11D48' },
  hangupWrap: { alignItems: 'center', marginTop: 12 },
  hangupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 32,
    paddingVertical: 13,
    borderRadius: 999,
  },
  hangupText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  pipPill: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 9999,
    borderRadius: 999,
    overflow: 'hidden',
    elevation: 20,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.55,
    shadowRadius: 14,
  },
  pipGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 8,
  },
  pipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  pipTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 13, maxWidth: 140 },
  pipTime: { color: '#ECFDF5', fontWeight: '700', fontSize: 12, fontVariant: ['tabular-nums'] },
  pipEndBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
