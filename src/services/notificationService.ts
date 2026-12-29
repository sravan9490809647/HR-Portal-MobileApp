import { Platform, Vibration } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import { chatApi } from './api';

// Optional native modules (loaded safely so app never crashes in Expo Go / simulators)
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

let messaging: any = null;
try {
  messaging = require('@react-native-firebase/messaging').default;
} catch {
  // Firebase Messaging unavailable in Expo Go
}

export const CHANNELS = {
  MESSAGES: 'hr_messages',
  INCOMING_CALLS: 'hr_incoming_calls',
  ACTIVE_CALL: 'hr_active_call',
} as const;

const ACTIVE_CALL_NOTIF_ID = 'active_call_foreground_service';
const INCOMING_CALL_NOTIF_ID = 'incoming_call_ringing';

let initialized = false;
let ringPulseTimer: ReturnType<typeof setInterval> | null = null;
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
          sound: 'default',
          vibration: true,
          vibrationPattern: [0, 250, 150, 250],
          lights: true,
          lightColor: '#6366F1',
          visibility: AndroidVisibility.PRIVATE,
        });

        await notifee.createChannel({
          id: CHANNELS.INCOMING_CALLS,
          name: 'Incoming Calls',
          description: 'Full-screen ringing alerts for direct and group calls',
          importance: AndroidImportance.HIGH,
          sound: 'default',
          vibration: true,
          vibrationPattern: [0, 1000, 500, 1000, 500, 1000],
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
          sound: undefined,
          vibration: false,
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
        vibrationPattern: [0, 1000, 500, 1000, 500, 1000],
        lightColor: '#10B981',
        sound: 'default',
        bypassDnd: true,
      });
    } catch {
      // ignore
    }
  }
}

export async function registerPushTokenIfAvailable(): Promise<string | null> {
  try {
    if (messaging) {
      await messaging().requestPermission();
      const token = await messaging().getToken();
      if (token) {
        await chatApi.registerPushToken(
          token,
          Platform.OS === 'ios' ? 'ios' : 'android'
        );
        return token;
      }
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
          smallIcon: 'ic_launcher',
          sound: 'default',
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
      // Fallback below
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
          smallIcon: 'ic_launcher',
          sound: 'default',
          vibrationPattern: [0, 1000, 500, 1000, 500, 1000],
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
 * Starts phone ringing cadence (looping vibration + haptic ring bursts)
 * for both in-app and background incoming calls.
 */
export function startPhoneRingtone(): void {
  if (isRinging) return;
  isRinging = true;

  const pattern = Platform.OS === 'android' ? [0, 900, 500, 900, 1200] : [0, 800, 800];
  try {
    Vibration.vibrate(pattern, true);
  } catch {
    // ignore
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
  try {
    Vibration.cancel();
  } catch {
    // ignore
  }
  cancelIncomingCallNotification().catch(() => {});
}

export async function startActiveCallForegroundService(params: {
  title: string;
  body: string;
  screenSharing?: boolean;
}): Promise<void> {
  if (!notifee || Platform.OS !== 'android') return;
  try {
    const types = [AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_MICROPHONE];
    if (params.screenSharing && AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION) {
      types.push(AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
    }
    await notifee.displayNotification({
      id: ACTIVE_CALL_NOTIF_ID,
      title: params.title,
      body: params.body,
      android: {
        channelId: CHANNELS.ACTIVE_CALL,
        asForegroundService: true,
        ongoing: true,
        color: '#6366F1',
        smallIcon: 'ic_launcher',
        foregroundServiceTypes: types,
        pressAction: { id: 'default', launchActivity: 'default' },
      },
    });
  } catch {
    // ignore
  }
}

export async function stopActiveCallForegroundService(): Promise<void> {
  if (!notifee || Platform.OS !== 'android') return;
  try {
    await notifee.stopForegroundService();
    await notifee.cancelNotification(ACTIVE_CALL_NOTIF_ID);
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
}
