import { Platform, Vibration, PermissionsAndroid } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';
import { chatApi } from './api';

// Optional native Notifee module
let notifee: any = null;
let AndroidImportance: any = null;
let AndroidCategory: any = null;
let AndroidVisibility: any = null;
let AndroidForegroundServiceType: any = null;
try {
  const n = require('@notifee/react-native');
  notifee = n.default;
  AndroidImportance = n.AndroidImportance;
  AndroidCategory = n.AndroidCategory;
  AndroidVisibility = n.AndroidVisibility;
  AndroidForegroundServiceType = n.AndroidForegroundServiceType;
} catch {
  // Notifee unavailable in Expo Go
}

function getFirebaseMessagingIfReady(): any | null {
  try {
    const fbApp = require('@react-native-firebase/app');
    const apps = fbApp?.getApps ? fbApp.getApps() : fbApp?.default?.apps || [];
    if (!Array.isArray(apps) || apps.length === 0) return null;
    return require('@react-native-firebase/messaging').default;
  } catch {
    return null;
  }
}

// Bumped channel IDs so Android picks up the new custom ringtone & message ping sounds
export const CHANNELS = {
  MESSAGES: 'hr_messages_v2',
  INCOMING_CALLS: 'hr_incoming_calls_v2',
  ACTIVE_CALL: 'hr_active_call_v2',
  BACKGROUND_SYNC: 'hr_background_sync_v1',
} as const;

const ACTIVE_CALL_NOTIF_ID = 'active_call_foreground_service';
const INCOMING_CALL_NOTIF_ID = 'incoming_call_ringing';
const BACKGROUND_SYNC_NOTIF_ID = 'hr_background_sync_service';
let bgSyncRunning = false;

let initialized = false;
let ringPulseTimer: ReturnType<typeof setInterval> | null = null;
let ringSound: Audio.Sound | null = null;
let pingSound: Audio.Sound | null = null;
let isRinging = false;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function initializeNotifications(): Promise<void> {
  if (initialized) return;
  initialized = true;

  try {
    await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowProvisional: false,
      },
    });
  } catch {
    // ignore
  }

  if (notifee) {
    try {
      await notifee.requestPermission();

      if (Platform.OS === 'android') {
        await notifee.createChannel({
          id: CHANNELS.MESSAGES,
          name: 'Team Chat Messages',
          description: 'Notifications for new direct and group messages',
          importance: AndroidImportance.HIGH,
          sound: 'message_ping',
          vibration: true,
          vibrationPattern: [200, 150, 200],
          lights: true,
          lightColor: '#6366F1',
          visibility: AndroidVisibility.PRIVATE,
        });

        await notifee.createChannel({
          id: CHANNELS.INCOMING_CALLS,
          name: 'Incoming Calls',
          description: 'Full-screen ringing alerts for direct and group calls',
          importance: AndroidImportance.HIGH,
          sound: 'ringtone',
          vibration: true,
          vibrationPattern: [0, 900, 500, 900, 500],
          bypassDnd: true,
          lights: true,
          lightColor: '#10B981',
          visibility: AndroidVisibility.PUBLIC,
        });

        await notifee.createChannel({
          id: CHANNELS.ACTIVE_CALL,
          name: 'Ongoing Call & Screen Share',
          description: 'Keeps audio, video, and screen sharing active in background',
          importance: AndroidImportance.LOW,
          vibration: false,
        });

        await notifee.createChannel({
          id: CHANNELS.BACKGROUND_SYNC,
          name: 'Background Calls & Messages',
          description: 'Quiet service that keeps you reachable for calls and chat messages when the app is in the background',
          importance: AndroidImportance.MIN,
          vibration: false,
          badge: false,
        });
      }
    } catch {
      // ignore
    }
  } else if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync(CHANNELS.MESSAGES, {
        name: 'Team Chat Messages',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 150, 250],
        lightColor: '#6366F1',
        sound: 'default',
      });
      await Notifications.setNotificationChannelAsync(CHANNELS.INCOMING_CALLS, {
        name: 'Incoming Calls',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 900, 500, 900, 500],
        lightColor: '#10B981',
        sound: 'default',
        bypassDnd: true,
      });
    } catch {
      // ignore
    }
  }
}

let tokenRefreshUnsub: (() => void) | null = null;

export async function registerPushTokenIfAvailable(): Promise<string | null> {
  try {
    const messaging = getFirebaseMessagingIfReady();
    if (messaging) {
      await messaging().requestPermission().catch(() => {});
      if (messaging().registerDeviceForRemoteMessages) {
        await messaging().registerDeviceForRemoteMessages().catch(() => {});
      }
      const token = await messaging().getToken();
      if (token) {
        await chatApi.registerPushToken(
          token,
          Platform.OS === 'ios' ? 'ios' : 'android'
        );
      }
      if (!tokenRefreshUnsub) {
        tokenRefreshUnsub = messaging().onTokenRefresh((newToken: string) => {
          if (newToken) {
            chatApi
              .registerPushToken(newToken, Platform.OS === 'ios' ? 'ios' : 'android')
              .catch(() => {});
          }
        });
      }
      return token || null;
    }
    const expoToken = await Notifications.getExpoPushTokenAsync().catch(() => null);
    if (expoToken?.data) {
      await chatApi.registerPushToken(
        expoToken.data,
        Platform.OS === 'ios' ? 'ios' : 'android'
      );
      return expoToken.data;
    }
  } catch {
    // Graceful no-op when FCM credentials aren't configured yet
  }
  return null;
}

export async function displayChatMessageNotification(params: {
  conversationId: number;
  senderName: string;
  conversationName?: string;
  body: string;
}): Promise<void> {
  await initializeNotifications();
  const title =
    params.conversationName && params.conversationName !== params.senderName
      ? `${params.senderName} • ${params.conversationName}`
      : params.senderName;

  // Always play crisp message chime
  playMessagePing().catch(() => {});

  if (notifee) {
    try {
      await notifee.displayNotification({
        id: `msg_${params.conversationId}_${Date.now()}`,
        title,
        body: params.body,
        data: {
          type: 'chat_message',
          conversationId: String(params.conversationId),
          conversationName: params.conversationName || params.senderName,
        },
        android: {
          channelId: CHANNELS.MESSAGES,
          importance: AndroidImportance.HIGH,
          category: AndroidCategory.MESSAGE,
          pressAction: { id: 'open_chat', launchActivity: 'default' },
          actions: [{ title: 'Mark Read', pressAction: { id: 'mark_read' } }],
          color: '#6366F1',
          smallIcon: 'ic_stat_notification',
          sound: 'message_ping',
          timestamp: Date.now(),
          showTimestamp: true,
        },
        ios: {
          sound: 'default',
          interruptionLevel: 'timeSensitive',
        },
      });
      return;
    } catch {
      // Fall through to expo-notifications
    }
  }

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body: params.body,
        sound: 'default',
        data: {
          type: 'chat_message',
          conversationId: params.conversationId,
          conversationName: params.conversationName || params.senderName,
        },
      },
      trigger: null,
    });
  } catch {
    // ignore
  }
}

export async function displayIncomingCallNotification(params: {
  conversationId: number;
  conversationName: string;
  callerName: string;
  callType: 'audio' | 'video';
  isGroup: boolean;
}): Promise<void> {
  await initializeNotifications();
  const kind = params.callType === 'video' ? 'Video Call' : 'Audio Call';
  const title = params.isGroup
    ? `Incoming Group ${kind}`
    : `Incoming ${kind}`;
  const body = params.isGroup
    ? `${params.callerName} is calling ${params.conversationName}`
    : `${params.callerName} is calling you...`;

  if (notifee) {
    try {
      await notifee.displayNotification({
        id: INCOMING_CALL_NOTIF_ID,
        title,
        body,
        data: {
          type: 'incoming_call',
          conversationId: String(params.conversationId),
          conversationName: params.conversationName,
          callerName: params.callerName,
          callType: params.callType,
          conversationType: params.isGroup ? 'Group' : 'Direct',
        },
        android: {
          channelId: CHANNELS.INCOMING_CALLS,
          importance: AndroidImportance.HIGH,
          category: AndroidCategory.CALL,
          ongoing: true,
          autoCancel: false,
          loopSound: true,
          color: '#10B981',
          smallIcon: 'ic_stat_notification',
          sound: 'ringtone',
          vibrationPattern: [0, 900, 500, 900, 500],
          fullScreenAction: {
            id: 'default',
            launchActivity: 'default',
          },
          pressAction: {
            id: 'default',
            launchActivity: 'default',
          },
          actions: [
            {
              title: 'Answer',
              pressAction: { id: 'accept_call', launchActivity: 'default' },
            },
            {
              title: 'Decline',
              pressAction: { id: 'decline_call' },
            },
          ],
          timeoutAfter: 45000,
        },
        ios: {
          sound: 'default',
          critical: true,
          interruptionLevel: 'timeSensitive',
        },
      });
      return;
    } catch {
      // Fallback below
    }
  }

  try {
    await Notifications.scheduleNotificationAsync({
      identifier: INCOMING_CALL_NOTIF_ID,
      content: {
        title,
        body,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: {
          type: 'incoming_call',
          conversationId: params.conversationId,
          conversationName: params.conversationName,
          callerName: params.callerName,
          callType: params.callType,
        },
      },
      trigger: null,
    });
  } catch {
    // ignore
  }
}

export async function cancelIncomingCallNotification(): Promise<void> {
  if (notifee) {
    try {
      await notifee.cancelNotification(INCOMING_CALL_NOTIF_ID);
    } catch {
      // ignore
    }
  }
  try {
    await Notifications.dismissNotificationAsync(INCOMING_CALL_NOTIF_ID);
  } catch {
    // ignore
  }
}

/**
 * Starts REAL audible phone ringtone (looping WAV via expo-av) +
 * repeating vibration + haptic bursts for both in-app and background calls.
 */
export async function startPhoneRingtone(): Promise<void> {
  if (isRinging) return;
  isRinging = true;

  // Vibration cadence
  const pattern = Platform.OS === 'android' ? [0, 900, 500, 900, 1000] : [0, 800, 800];
  try {
    Vibration.vibrate(pattern, true);
  } catch {
    // ignore
  }

  // Real looping audio ringtone
  try {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: false,
      playThroughEarpieceAndroid: false,
    });
    if (ringSound) {
      await ringSound.unloadAsync().catch(() => {});
      ringSound = null;
    }
    const { sound } = await Audio.Sound.createAsync(
      require('../../assets/ringtone.wav'),
      { shouldPlay: true, isLooping: true, volume: 1.0 }
    );
    ringSound = sound;
    if (!isRinging) {
      await sound.stopAsync().catch(() => {});
      await sound.unloadAsync().catch(() => {});
      ringSound = null;
    }
  } catch {
    // Vibration/notification still rings even if audio focus fails
  }

  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  ringPulseTimer = setInterval(() => {
    if (!isRinging) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  }, 1800);
}

export function stopPhoneRingtone(): void {
  isRinging = false;
  if (ringPulseTimer) {
    clearInterval(ringPulseTimer);
    ringPulseTimer = null;
  }
  if (ringSound) {
    const s = ringSound;
    ringSound = null;
    s.stopAsync()
      .then(() => s.unloadAsync())
      .catch(() => {});
  }
  try {
    Vibration.cancel();
  } catch {
    // ignore
  }
  cancelIncomingCallNotification().catch(() => {});
}

/**
 * Displays an ongoing call / screen-share notification safely.
 * NOTE: We intentionally do NOT use `asForegroundService: true` with MEDIA_PROJECTION
 * because `react-native-webrtc` already manages its own `MediaProjectionService`
 * on Android 14+. Starting a second mediaProjection FGS via Notifee throws a fatal
 * SecurityException crash on screen share!
 */
export async function startActiveCallForegroundService(params: {
  title: string;
  body: string;
  screenSharing?: boolean;
}): Promise<void> {
  if (!notifee || Platform.OS !== 'android') return;
  try {
    await notifee.displayNotification({
      id: ACTIVE_CALL_NOTIF_ID,
      title: params.title,
      body: params.body,
      android: {
        channelId: CHANNELS.ACTIVE_CALL,
        ongoing: true,
        autoCancel: false,
        color: params.screenSharing ? '#6366F1' : '#10B981',
        smallIcon: 'ic_stat_notification',
        pressAction: { id: 'default', launchActivity: 'default' },
      },
    });
  } catch {
    // Never crash the call if OEM blocks notifications
  }
}

export async function stopActiveCallForegroundService(): Promise<void> {
  if (!notifee || Platform.OS !== 'android') return;
  try {
    await notifee.cancelNotification(ACTIVE_CALL_NOTIF_ID);
  } catch {
    // ignore
  }
}

/**
 * NOTE: Removed Notifee `asForegroundService: true` (`FOREGROUND_SERVICE_TYPE_DATA_SYNC`)
 * because on Android 14/15 (`targetSdk 35`) starting Notifee's ForegroundService on login
 * throws an uncaught native exception in the service thread and crashes the app on Sign In!
 *
 * Background reachability while minimized is maintained safely via SignalR's automatic
 * reconnect + 12s heartbeat in ChatContext, with HIGH-priority notifications and looping
 * ringtone via `expo-av` + Notifee regular notifications.
 */
export async function startBackgroundSyncService(): Promise<void> {
  if (bgSyncRunning) return;
  bgSyncRunning = true;
  try {
    await initializeNotifications();
  } catch {
    // ignore
  }
}

export async function stopBackgroundSyncService(): Promise<void> {
  bgSyncRunning = false;
  if (!notifee || Platform.OS !== 'android') return;
  try {
    await notifee.cancelNotification(BACKGROUND_SYNC_NOTIF_ID);
  } catch {
    // ignore
  }
}

export async function playMessagePing(): Promise<void> {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // ignore
  }
  try {
    if (pingSound) {
      await pingSound.replayAsync();
      return;
    }
    const { sound } = await Audio.Sound.createAsync(
      require('../../assets/message_ping.wav'),
      { shouldPlay: true, isLooping: false, volume: 0.9 }
    );
    pingSound = sound;
  } catch {
    // ignore
  }
}
