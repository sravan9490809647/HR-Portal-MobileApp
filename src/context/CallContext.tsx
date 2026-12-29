import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { environment } from '../environments/environment';
import {
  CallSnapshot,
  FloatingCallReaction,
  IncomingCallAlert,
  LaserDot,
} from '../types/chat';
import { chatSocket } from '../services/chatSocket';
import {
  cancelIncomingCallNotification,
  displayIncomingCallNotification,
  startActiveCallForegroundService,
  startPhoneRingtone,
  stopActiveCallForegroundService,
  stopPhoneRingtone,
} from '../services/notificationService';
import { ensureCallPermissions } from '../services/permissionsService';
import { useAuth } from './AuthContext';

// Safe lazy-loading of react-native-webrtc so TS/Expo Go don't crash if unlinked
let webrtc: any = null;
try {
  webrtc = require('react-native-webrtc');
} catch {
  webrtc = null;
}

export const isWebRtcNativeAvailable = () =>
  !!(webrtc && webrtc.RTCPeerConnection && webrtc.mediaDevices);

export const getRTCView = () => webrtc?.RTCView || null;

interface CallContextValue {
  activeCallsByConv: Record<number, CallSnapshot>;
  currentCall: CallSnapshot | null;
  incomingCall: IncomingCallAlert | null;
  minimized: boolean;
  setMinimized: (m: boolean) => void;
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  speakerOn: boolean;
  handRaised: boolean;
  audioSaverMode: boolean;
  connectionStatus: 'connecting' | 'connected' | 'reconnecting';
  callElapsedSeconds: number;
  callError: string;
  localCameraStream: any | null;
  localScreenStream: any | null;
  remoteCameraStreams: Record<number, any>;
  remoteScreenStreams: Record<number, any>;
  floatingReactions: FloatingCallReaction[];
  laserDot: LaserDot | null;
  startCall: (conversationId: number, callType: 'audio' | 'video', huddleLimitMinutes?: number) => Promise<void>;
  joinCall: (conversationId: number, callType?: 'audio' | 'video') => Promise<void>;
  acceptIncoming: (asVideo?: boolean) => Promise<void>;
  declineIncoming: () => Promise<void>;
  leaveCall: () => Promise<void>;
  toggleAudio: () => void;
  toggleVideo: () => Promise<void>;
  switchCamera: () => void;
  toggleSpeaker: () => void;
  toggleScreenShare: () => Promise<void>;
  stopScreenShare: () => void;
  toggleRaiseHand: () => void;
  toggleAudioSaverMode: () => void;
  sendReaction: (emoji: string) => void;
  sendLaserPointer: (screenOwnerUserId: number, x: number, y: number, active: boolean) => void;
  extendHuddle: (addMinutes?: number) => void;
  clearError: () => void;
}

const CallContext = createContext<CallContextValue>({} as CallContextValue);

const RTC_CONFIG = {
  iceServers: environment.iceServers,
  iceCandidatePoolSize: 4,
};

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const myUserId = user?.userId || 0;

  const [activeCallsByConv, setActiveCallsByConv] = useState<Record<number, CallSnapshot>>({});
  const [currentCall, setCurrentCall] = useState<CallSnapshot | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallAlert | null>(null);
  const [minimized, setMinimized] = useState(false);

  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [audioSaverMode, setAudioSaverMode] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');
  const [callElapsedSeconds, setCallElapsedSeconds] = useState(0);
  const [callError, setCallError] = useState('');

  const [localCameraStream, setLocalCameraStream] = useState<any | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<any | null>(null);
  const [remoteCameraStreams, setRemoteCameraStreams] = useState<Record<number, any>>({});
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Record<number, any>>({});
  const [floatingReactions, setFloatingReactions] = useState<FloatingCallReaction[]>([]);
  const [laserDot, setLaserDot] = useState<LaserDot | null>(null);

  // Refs for WebRTC state inside async SignalR callbacks
  const currentCallRef = useRef<CallSnapshot | null>(null);
  const localCamRef = useRef<any | null>(null);
  const localScreenRef = useRef<any | null>(null);
  const audioEnabledRef = useRef(true);
  const videoEnabledRef = useRef(true);
  const screenSharingRef = useRef(false);
  const myUserIdRef = useRef(myUserId);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const laserTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cameraPeers = useRef<Map<number, any>>(new Map());
  const screenOutPeers = useRef<Map<number, any>>(new Map());
  const screenInPeers = useRef<Map<number, any>>(new Map());
  const pendingCameraIce = useRef<Map<number, any[]>>(new Map());
  const pendingScreenInIce = useRef<Map<number, any[]>>(new Map());
  const pendingScreenOutIce = useRef<Map<number, any[]>>(new Map());

  useEffect(() => { currentCallRef.current = currentCall; }, [currentCall]);
  useEffect(() => { localCamRef.current = localCameraStream; }, [localCameraStream]);
  useEffect(() => { localScreenRef.current = localScreenStream; }, [localScreenStream]);
  useEffect(() => { audioEnabledRef.current = audioEnabled; }, [audioEnabled]);
  useEffect(() => { videoEnabledRef.current = videoEnabled; }, [videoEnabled]);
  useEffect(() => { screenSharingRef.current = screenSharing; }, [screenSharing]);
  useEffect(() => { myUserIdRef.current = myUserId; }, [myUserId]);

  const enqueueIce = (map: Map<number, any[]>, peerId: number, candidate: any) => {
    const list = map.get(peerId) || [];
    list.push(candidate);
    map.set(peerId, list);
  };

  const flushIceQueue = async (pc: any, map: Map<number, any[]>, peerId: number) => {
    const list = map.get(peerId);
    if (!list?.length || !webrtc) return;
    map.delete(peerId);
    for (const c of list) {
      try {
        await pc.addIceCandidate(new webrtc.RTCIceCandidate(c));
      } catch {
        // ignore stale ICE
      }
    }
  };

  const closePeerResources = useCallback((peerId: number) => {
    cameraPeers.current.get(peerId)?.close?.();
    cameraPeers.current.delete(peerId);
    screenOutPeers.current.get(peerId)?.close?.();
    screenOutPeers.current.delete(peerId);
    screenInPeers.current.get(peerId)?.close?.();
    screenInPeers.current.delete(peerId);
    pendingCameraIce.current.delete(peerId);
    pendingScreenInIce.current.delete(peerId);
    pendingScreenOutIce.current.delete(peerId);

    setRemoteCameraStreams((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
    setRemoteScreenStreams((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const cleanupLocalCall = useCallback(() => {
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (laserTimerRef.current) {
      clearTimeout(laserTimerRef.current);
      laserTimerRef.current = null;
    }
    stopPhoneRingtone();
    stopActiveCallForegroundService().catch(() => {});

    localCamRef.current?.getTracks?.().forEach((t: any) => t.stop?.());
    localScreenRef.current?.getTracks?.().forEach((t: any) => t.stop?.());
    cameraPeers.current.forEach((pc) => pc.close?.());
    screenOutPeers.current.forEach((pc) => pc.close?.());
    screenInPeers.current.forEach((pc) => pc.close?.());

    cameraPeers.current.clear();
    screenOutPeers.current.clear();
    screenInPeers.current.clear();
    pendingCameraIce.current.clear();
    pendingScreenInIce.current.clear();
    pendingScreenOutIce.current.clear();

    setLocalCameraStream(null);
    setLocalScreenStream(null);
    setRemoteCameraStreams({});
    setRemoteScreenStreams({});
    setCurrentCall(null);
    setMinimized(false);
    setScreenSharing(false);
    setHandRaised(false);
    setAudioSaverMode(false);
    setCallElapsedSeconds(0);
    setFloatingReactions([]);
    setLaserDot(null);
  }, []);

  const startElapsedTimer = (startedAtIso: string) => {
    if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    const startMs = new Date(startedAtIso).getTime() || Date.now();
    const tick = () => setCallElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    tick();
    elapsedTimerRef.current = setInterval(tick, 1000);
  };

  const broadcastMediaState = (
    a = audioEnabledRef.current,
    v = videoEnabledRef.current,
    s = screenSharingRef.current
  ) => {
    const call = currentCallRef.current;
    if (!call) return;
    chatSocket.invoke('UpdateCallMediaState', call.conversationId, a, v, s);
  };

  const acquireLocalMedia = async (wantVideo: boolean): Promise<boolean> => {
    // Always request Android runtime Camera + Microphone permissions BEFORE getUserMedia!
    const perms = await ensureCallPermissions(wantVideo);
    if (!perms.audio) {
      setCallError('Microphone permission is required for calls. Please allow Mic access in App Settings.');
      return false;
    }

    const canVideo = wantVideo && perms.video;

    if (!isWebRtcNativeAvailable()) {
      setCallError(
        'Native WebRTC is unavailable in this build. Signaling & call UI remain active.'
      );
      setAudioEnabled(true);
      setVideoEnabled(canVideo);
      setHandRaised(false);
      return true;
    }

    try {
      const stream = await webrtc.mediaDevices.getUserMedia({
        audio: true,
        video: canVideo
          ? {
              width: 640,
              height: 480,
              frameRate: 24,
              facingMode: 'user',
            }
          : false,
      });
      setLocalCameraStream(stream);
      setAudioEnabled(true);
      setVideoEnabled(canVideo);
      setHandRaised(false);
      return true;
    } catch {
      try {
        const audioOnly = await webrtc.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        setLocalCameraStream(audioOnly);
        setAudioEnabled(true);
        setVideoEnabled(false);
        setCallError('Camera unavailable — joined with audio only.');
        return true;
      } catch {
        setCallError('Could not access microphone. Please check device permissions.');
        return false;
      }
    }
  };

  const createCameraPeer = (convId: number, peerId: number) => {
    const existing = cameraPeers.current.get(peerId);
    if (existing) existing.close?.();

    const pc = new webrtc.RTCPeerConnection(RTC_CONFIG);
    const local = localCamRef.current;
    if (local) {
      local.getTracks().forEach((track: any) => pc.addTrack(track, local));
    }

    pc.onicecandidate = (e: any) => {
      if (e.candidate) {
        chatSocket.invoke('SendSignal', convId, peerId, 'ice', JSON.stringify(e.candidate.toJSON()));
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setConnectionStatus('connected');
      else if (pc.connectionState === 'connecting') setConnectionStatus('connecting');
      else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setConnectionStatus('reconnecting');
        if (pc.connectionState === 'failed') pc.restartIce?.();
      }
    };

    pc.ontrack = (e: any) => {
      const incomingStream = e.streams?.[0];
      setRemoteCameraStreams((prev) => {
        let target = incomingStream || prev[peerId];
        if (!incomingStream) {
          target = new webrtc.MediaStream(
            target
              ? [...target.getTracks().filter((t: any) => t.id !== e.track.id), e.track]
              : [e.track]
          );
        }
        return { ...prev, [peerId]: target };
      });
    };

    cameraPeers.current.set(peerId, pc);
    return pc;
  };

  const createAndSendCameraOffer = async (convId: number, peerId: number) => {
    if (!isWebRtcNativeAvailable()) return;
    const pc = createCameraPeer(convId, peerId);
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    await chatSocket.invoke('SendSignal', convId, peerId, 'offer', JSON.stringify(offer));
  };

  const createAndSendScreenOffer = async (convId: number, peerId: number, displayStream: any) => {
    if (!isWebRtcNativeAvailable()) return;
    const existing = screenOutPeers.current.get(peerId);
    if (existing) existing.close?.();

    const pc = new webrtc.RTCPeerConnection(RTC_CONFIG);
    displayStream.getTracks().forEach((t: any) => pc.addTrack(t, displayStream));

    pc.onicecandidate = (e: any) => {
      if (e.candidate) {
        chatSocket.invoke('SendSignal', convId, peerId, 'screen-ice-to-viewer', JSON.stringify(e.candidate.toJSON()));
      }
    };

    screenOutPeers.current.set(peerId, pc);
    const offer = await pc.createOffer({ offerToReceiveVideo: false, offerToReceiveAudio: false });
    await pc.setLocalDescription(offer);
    await chatSocket.invoke('SendSignal', convId, peerId, 'screen-offer', JSON.stringify(offer));
  };

  const handleWebRtcSignal = async (sig: {
    conversationId: number;
    fromUserId: number;
    signalType: string;
    payloadJson: string;
  }) => {
    if (!isWebRtcNativeAvailable()) return;
    const { conversationId: convId, fromUserId: peerId, signalType, payloadJson } = sig;

    try {
      if (signalType === 'offer') {
        const pc = cameraPeers.current.get(peerId) || createCameraPeer(convId, peerId);
        await pc.setRemoteDescription(new webrtc.RTCSessionDescription(JSON.parse(payloadJson)));
        await flushIceQueue(pc, pendingCameraIce.current, peerId);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await chatSocket.invoke('SendSignal', convId, peerId, 'answer', JSON.stringify(answer));
      } else if (signalType === 'answer') {
        const pc = cameraPeers.current.get(peerId);
        if (pc) {
          await pc.setRemoteDescription(new webrtc.RTCSessionDescription(JSON.parse(payloadJson)));
          await flushIceQueue(pc, pendingCameraIce.current, peerId);
        }
      } else if (signalType === 'ice') {
        const candidate = JSON.parse(payloadJson);
        const pc = cameraPeers.current.get(peerId);
        if (pc?.remoteDescription) {
          await pc.addIceCandidate(new webrtc.RTCIceCandidate(candidate));
        } else {
          enqueueIce(pendingCameraIce.current, peerId, candidate);
        }
      } else if (signalType === 'screen-offer') {
        const existing = screenInPeers.current.get(peerId);
        if (existing) existing.close?.();
        const pc = new webrtc.RTCPeerConnection(RTC_CONFIG);
        pc.onicecandidate = (e: any) => {
          if (e.candidate) {
            chatSocket.invoke('SendSignal', convId, peerId, 'screen-ice-to-sharer', JSON.stringify(e.candidate.toJSON()));
          }
        };
        pc.ontrack = (e: any) => {
          const stream = e.streams?.[0] ?? new webrtc.MediaStream([e.track]);
          setRemoteScreenStreams((prev) => ({ ...prev, [peerId]: stream }));
        };
        screenInPeers.current.set(peerId, pc);
        await pc.setRemoteDescription(new webrtc.RTCSessionDescription(JSON.parse(payloadJson)));
        await flushIceQueue(pc, pendingScreenInIce.current, peerId);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await chatSocket.invoke('SendSignal', convId, peerId, 'screen-answer', JSON.stringify(answer));
      } else if (signalType === 'screen-answer') {
        const pc = screenOutPeers.current.get(peerId);
        if (pc) {
          await pc.setRemoteDescription(new webrtc.RTCSessionDescription(JSON.parse(payloadJson)));
          await flushIceQueue(pc, pendingScreenOutIce.current, peerId);
        }
      } else if (signalType === 'screen-ice-to-viewer') {
        const candidate = JSON.parse(payloadJson);
        const pc = screenInPeers.current.get(peerId);
        if (pc?.remoteDescription) {
          await pc.addIceCandidate(new webrtc.RTCIceCandidate(candidate));
        } else {
          enqueueIce(pendingScreenInIce.current, peerId, candidate);
        }
      } else if (signalType === 'screen-ice-to-sharer') {
        const candidate = JSON.parse(payloadJson);
        const pc = screenOutPeers.current.get(peerId);
        if (pc?.remoteDescription) {
          await pc.addIceCandidate(new webrtc.RTCIceCandidate(candidate));
        } else {
          enqueueIce(pendingScreenOutIce.current, peerId, candidate);
        }
      } else if (signalType === 'screen-stopped') {
        screenInPeers.current.get(peerId)?.close?.();
        screenInPeers.current.delete(peerId);
        pendingScreenInIce.current.delete(peerId);
        setRemoteScreenStreams((prev) => {
          const next = { ...prev };
          delete next[peerId];
          return next;
        });
      }
    } catch {
      // ignore malformed signal
    }
  };

  // Actions
  const startCall = async (conversationId: number, callType: 'audio' | 'video', huddleLimitMinutes = 0) => {
    setCallError('');
    setConnectionStatus('connecting');
    const ok = await acquireLocalMedia(callType === 'video');
    if (!ok) return;
    setMinimized(false);
    await chatSocket.invoke('StartCall', conversationId, callType, huddleLimitMinutes);
  };

  const joinCall = async (conversationId: number, callType: 'audio' | 'video' = 'video') => {
    setCallError('');
    setConnectionStatus('connecting');
    stopPhoneRingtone();
    setIncomingCall(null);
    const ok = await acquireLocalMedia(callType === 'video');
    if (!ok) return;
    setMinimized(false);
    await chatSocket.invoke('JoinCall', conversationId);
  };

  const acceptIncoming = async (asVideo?: boolean) => {
    if (!incomingCall) return;
    const type = asVideo === undefined ? incomingCall.callType : asVideo ? 'video' : 'audio';
    await joinCall(incomingCall.conversationId, type);
  };

  const declineIncoming = async () => {
    if (!incomingCall) return;
    stopPhoneRingtone();
    const convId = incomingCall.conversationId;
    setIncomingCall(null);
    await chatSocket.invoke('DeclineCall', convId);
  };

  const leaveCall = async () => {
    const call = currentCallRef.current;
    if (call) {
      await chatSocket.invoke('LeaveCall', call.conversationId);
    }
    cleanupLocalCall();
  };

  const toggleAudio = () => {
    const next = !audioEnabledRef.current;
    setAudioEnabled(next);
    localCamRef.current?.getAudioTracks?.().forEach((t: any) => {
      t.enabled = next;
    });
    broadcastMediaState(next, videoEnabledRef.current, screenSharingRef.current);
  };

  const toggleVideo = async () => {
    const stream = localCamRef.current;
    const tracks = stream?.getVideoTracks?.() || [];
    if (tracks.length > 0) {
      const next = !videoEnabledRef.current;
      setVideoEnabled(next);
      tracks.forEach((t: any) => {
        t.enabled = next;
      });
      broadcastMediaState(audioEnabledRef.current, next, screenSharingRef.current);
      return;
    }

    if (!isWebRtcNativeAvailable()) {
      const next = !videoEnabledRef.current;
      setVideoEnabled(next);
      broadcastMediaState(audioEnabledRef.current, next, screenSharingRef.current);
      return;
    }

    try {
      const cam = await webrtc.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      });
      const track = cam.getVideoTracks()[0];
      if (track && stream) {
        stream.addTrack(track);
        setVideoEnabled(true);
        setLocalCameraStream(new webrtc.MediaStream(stream.getTracks()));
        cameraPeers.current.forEach(async (pc, peerId) => {
          pc.addTrack(track, stream);
          const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
          await pc.setLocalDescription(offer);
          chatSocket.invoke('SendSignal', currentCallRef.current?.conversationId, peerId, 'offer', JSON.stringify(offer));
        });
        broadcastMediaState(audioEnabledRef.current, true, screenSharingRef.current);
      }
    } catch {
      setCallError('Could not access camera.');
    }
  };

  const switchCamera = () => {
    const videoTrack = localCamRef.current?.getVideoTracks?.()?.[0];
    if (videoTrack?._switchCamera) {
      videoTrack._switchCamera();
    }
  };

  const toggleSpeaker = () => {
    setSpeakerOn((prev) => !prev);
  };

  const stopScreenShare = () => {
    const screen = localScreenRef.current;
    if (screen) {
      screen.getTracks?.().forEach((t: any) => t.stop?.());
      setLocalScreenStream(null);
    }
    screenOutPeers.current.forEach((pc) => pc.close?.());
    screenOutPeers.current.clear();
    pendingScreenOutIce.current.clear();
    setScreenSharing(false);

    const call = currentCallRef.current;
    if (call) {
      broadcastMediaState(audioEnabledRef.current, videoEnabledRef.current, false);
      startActiveCallForegroundService({
        title: `In Call • ${call.conversationName}`,
        body: 'Tap to return to the call',
        screenSharing: false,
      }).catch(() => {});
      call.participants.forEach((p) => {
        if (p.userId !== myUserIdRef.current) {
          chatSocket.invoke('SendSignal', call.conversationId, p.userId, 'screen-stopped', '{}');
        }
      });
    }
  };

  const toggleScreenShare = async () => {
    if (screenSharingRef.current) {
      stopScreenShare();
      return;
    }
    const call = currentCallRef.current;
    if (!call) return;

    if (!isWebRtcNativeAvailable() || !webrtc.mediaDevices.getDisplayMedia) {
      setCallError(
        'Screen sharing requires a native Dev Build with MediaProjection (Android) or ReplayKit (iOS). You can still view shared screens!'
      );
      return;
    }

    try {
      // `react-native-webrtc` manages MediaProjectionService natively on Android 14+.
      // We just request getDisplayMedia() directly and update our non-FGS ongoing banner.
      const displayStream = await webrtc.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      if (!displayStream) {
        setCallError('Screen sharing was cancelled.');
        return;
      }

      if (Platform.OS === 'android') {
        startActiveCallForegroundService({
          title: `Sharing Screen • ${call.conversationName}`,
          body: 'Your screen is being shared with the team',
          screenSharing: true,
        }).catch(() => {});
      }

      setLocalScreenStream(displayStream);
      setScreenSharing(true);
      setCallError('');

      const track = displayStream.getVideoTracks?.()?.[0];
      if (track) {
        track.onended = () => stopScreenShare();
      }

      broadcastMediaState(audioEnabledRef.current, videoEnabledRef.current, true);

      for (const p of call.participants) {
        if (p.userId !== myUserIdRef.current) {
          await createAndSendScreenOffer(call.conversationId, p.userId, displayStream);
        }
      }
    } catch {
      // User cancelled or system denied screen capture
      startActiveCallForegroundService({
        title: `In Call • ${call.conversationName}`,
        body: 'Tap to return to the call',
        screenSharing: false,
      }).catch(() => {});
    }
  };

  const toggleRaiseHand = () => {
    const call = currentCallRef.current;
    if (!call) return;
    const next = !handRaised;
    setHandRaised(next);
    chatSocket.invoke('ToggleRaiseHand', call.conversationId, next);
  };

  const toggleAudioSaverMode = () => {
    const next = !audioSaverMode;
    setAudioSaverMode(next);
    if (next && videoEnabledRef.current) {
      setVideoEnabled(false);
      localCamRef.current?.getVideoTracks?.().forEach((t: any) => {
        t.enabled = false;
      });
      broadcastMediaState(audioEnabledRef.current, false, screenSharingRef.current);
    }
  };

  const sendReaction = (emoji: string) => {
    const call = currentCallRef.current;
    if (!call) return;
    chatSocket.invoke('SendCallReaction', call.conversationId, emoji);
  };

  const sendLaserPointer = (screenOwnerUserId: number, x: number, y: number, active: boolean) => {
    const call = currentCallRef.current;
    if (!call) return;
    chatSocket.invoke('SendLaserPointer', call.conversationId, screenOwnerUserId, x, y, active);
  };

  const extendHuddle = (addMinutes = 10) => {
    const call = currentCallRef.current;
    if (!call) return;
    chatSocket.invoke('ExtendHuddle', call.conversationId, addMinutes);
  };

  // Pick up Answer / Decline pressed on background lock-screen notification
  const checkPendingCallAction = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem('pending_call_action');
      if (!raw) return;
      await AsyncStorage.removeItem('pending_call_action');
      const action = JSON.parse(raw);
      if (Date.now() - (action.timestamp || 0) > 60000) return;

      if (action.action === 'decline' && action.conversationId) {
        await chatSocket.invoke('DeclineCall', action.conversationId);
        stopPhoneRingtone();
      } else if (action.action === 'accept' && action.conversationId) {
        await joinCall(action.conversationId, action.callType === 'audio' ? 'audio' : 'video');
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      cleanupLocalCall();
      setIncomingCall(null);
      setActiveCallsByConv({});
      return;
    }

    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') checkPendingCallAction();
    });

    const unsubs = [
      chatSocket.on('__connected', () => {
        chatSocket.invoke('GetActiveCalls');
        checkPendingCallAction();
      }),
      chatSocket.on<CallSnapshot[]>('ActiveCallsSnapshot', (list) => {
        const map: Record<number, CallSnapshot> = {};
        (list || []).forEach((c) => {
          map[c.conversationId] = c;
        });
        setActiveCallsByConv(map);
      }),
      chatSocket.on<any>('ActiveCallUpdated', (payload) => {
        setActiveCallsByConv((prev) => {
          const next = { ...prev };
          if (payload.active && payload.call) next[payload.conversationId] = payload.call;
          else delete next[payload.conversationId];
          return next;
        });
      }),
      chatSocket.on<IncomingCallAlert>('IncomingCall', (alert) => {
        if (currentCallRef.current) return;
        setIncomingCall(alert);
        startPhoneRingtone();
        displayIncomingCallNotification({
          conversationId: alert.conversationId,
          conversationName: alert.conversationName,
          callerName: alert.callerName,
          callType: alert.callType,
          isGroup: alert.conversationType !== 'Direct',
        }).catch(() => {});
      }),
      chatSocket.on<any>('CallAnsweredElsewhere', (payload) => {
        setIncomingCall((prev) => {
          if (prev?.conversationId === payload.conversationId) {
            stopPhoneRingtone();
            cancelIncomingCallNotification().catch(() => {});
            return null;
          }
          return prev;
        });
      }),
      chatSocket.on<CallSnapshot>('CallJoined', async (snap) => {
        setCurrentCall(snap);
        startElapsedTimer(snap.startedAt);
        startActiveCallForegroundService({
          title: `In Call • ${snap.conversationName}`,
          body: `${snap.callType === 'video' ? 'Video' : 'Audio'} call active — tap to return`,
          screenSharing: false,
        }).catch(() => {});

        for (const p of snap.participants) {
          if (p.userId !== myUserIdRef.current) {
            await createAndSendCameraOffer(snap.conversationId, p.userId);
          }
        }
        if (snap.participants.length <= 1) {
          setConnectionStatus('connected');
        }
      }),
      chatSocket.on<any>('CallParticipantJoined', (payload) => {
        if (currentCallRef.current?.conversationId === payload.conversationId) {
          setCurrentCall(payload.call);
          if (localScreenRef.current && payload.userId !== myUserIdRef.current) {
            setTimeout(() => {
              createAndSendScreenOffer(payload.call.conversationId, payload.userId, localScreenRef.current);
            }, 350);
          }
        }
      }),
      chatSocket.on<any>('CallParticipantLeft', (payload) => {
        if (currentCallRef.current?.conversationId === payload.conversationId) {
          closePeerResources(payload.userId);
          if (payload.ended) cleanupLocalCall();
          else if (payload.call) setCurrentCall(payload.call);
        }
      }),
      chatSocket.on<any>('CallSignal', (payload) => {
        handleWebRtcSignal(payload);
      }),
      chatSocket.on<any>('CallMediaStateChanged', (payload) => {
        setCurrentCall((prev) => {
          if (!prev || prev.conversationId !== payload.conversationId) return prev;
          return {
            ...prev,
            participants: prev.participants.map((p) =>
              p.userId === payload.userId
                ? {
                    ...p,
                    audioEnabled: payload.audioEnabled,
                    videoEnabled: payload.videoEnabled,
                    screenSharing: payload.screenSharing,
                  }
                : p
            ),
          };
        });
      }),
      chatSocket.on<any>('CallHandRaisedChanged', (payload) => {
        setCurrentCall((prev) => {
          if (!prev || prev.conversationId !== payload.conversationId) return prev;
          return {
            ...prev,
            participants: prev.participants.map((p) =>
              p.userId === payload.userId ? { ...p, handRaisedAt: payload.handRaisedAt } : p
            ),
          };
        });
      }),
      chatSocket.on<any>('CallReaction', (payload) => {
        if (currentCallRef.current?.conversationId !== payload.conversationId) return;
        const r: FloatingCallReaction = {
          id: payload.id || String(Date.now()),
          userId: payload.userId,
          userName: payload.userName,
          emoji: payload.emoji,
          leftPercent: 16 + Math.random() * 68,
        };
        setFloatingReactions((prev) => [...prev, r]);
        setTimeout(() => {
          setFloatingReactions((prev) => prev.filter((x) => x.id !== r.id));
        }, 3200);
      }),
      chatSocket.on<any>('CallLaserPointer', (payload) => {
        if (currentCallRef.current?.conversationId !== payload.conversationId) return;
        if (payload.active) {
          setLaserDot(payload);
          if (laserTimerRef.current) clearTimeout(laserTimerRef.current);
          laserTimerRef.current = setTimeout(() => setLaserDot(null), 1500);
        } else {
          setLaserDot(null);
        }
      }),
      chatSocket.on<any>('CallHuddleExtended', (payload) => {
        setCurrentCall((prev) =>
          prev && prev.conversationId === payload.conversationId
            ? { ...prev, huddleLimitMinutes: payload.huddleLimitMinutes }
            : prev
        );
      }),
    ];

    return () => {
      appSub.remove();
      unsubs.forEach((u) => u());
    };
  }, [isAuthenticated, checkPendingCallAction, cleanupLocalCall, closePeerResources]);

  return (
    <CallContext.Provider
      value={{
        activeCallsByConv,
        currentCall,
        incomingCall,
        minimized,
        setMinimized,
        audioEnabled,
        videoEnabled,
        screenSharing,
        speakerOn,
        handRaised,
        audioSaverMode,
        connectionStatus,
        callElapsedSeconds,
        callError,
        localCameraStream,
        localScreenStream,
        remoteCameraStreams,
        remoteScreenStreams,
        floatingReactions,
        laserDot,
        startCall,
        joinCall,
        acceptIncoming,
        declineIncoming,
        leaveCall,
        toggleAudio,
        toggleVideo,
        switchCamera,
        toggleSpeaker,
        toggleScreenShare,
        stopScreenShare,
        toggleRaiseHand,
        toggleAudioSaverMode,
        sendReaction,
        sendLaserPointer,
        extendHuddle,
        clearError: () => setCallError(''),
      }}
    >
      {children}
    </CallContext.Provider>
  );
};

export const useCall = () => useContext(CallContext);
