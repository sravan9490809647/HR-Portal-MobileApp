import { registerRootComponent } from 'expo';
import App from './App';

// Register background push / Notifee handlers BEFORE React mounts so
// incoming calls ring and message notifications display even when the
// app is backgrounded or killed.
try {
  const notifee = require('@notifee/react-native').default;
  const { EventType } = require('@notifee/react-native');

  notifee.onBackgroundEvent(async ({ type, detail }) => {
    try {
      const data = detail?.notification?.data || {};
      const pressId = detail?.pressAction?.id;

      if (type === EventType.ACTION_PRESS) {
        if (pressId === 'decline_call' && detail?.notification?.id) {
          await notifee.cancelNotification(detail.notification.id);
          // Store pending decline so CallService notifies SignalR on wake
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          await AsyncStorage.setItem(
            'pending_call_action',
            JSON.stringify({
              action: 'decline',
              conversationId: Number(data.conversationId || 0),
              timestamp: Date.now(),
            })
          );
        } else if (pressId === 'accept_call' && detail?.notification?.id) {
          await notifee.cancelNotification(detail.notification.id);
          const AsyncStorage = require('@react-native-async-storage/async-storage').default;
          await AsyncStorage.setItem(
            'pending_call_action',
            JSON.stringify({
              action: 'accept',
              conversationId: Number(data.conversationId || 0),
              callType: data.callType || 'video',
              callerName: data.callerName || 'Colleague',
              conversationName: data.conversationName || 'Call',
              timestamp: Date.now(),
            })
          );
        } else if (pressId === 'mark_read' && detail?.notification?.id) {
          await notifee.cancelNotification(detail.notification.id);
        }
      }
    } catch {
      // Safe no-op in background
    }
  });
} catch {
  // @notifee/react-native not linked (e.g. Expo Go)
}

try {
  const messaging = require('@react-native-firebase/messaging').default;
  messaging().setBackgroundMessageHandler(async (remoteMessage) => {
    try {
      const {
        displayIncomingCallNotification,
        displayChatMessageNotification,
      } = require('./src/services/notificationService');

      const data = remoteMessage?.data || {};
      if (data.type === 'incoming_call') {
        await displayIncomingCallNotification({
          conversationId: Number(data.conversationId || 0),
          conversationName: String(data.conversationName || 'Team Call'),
          callerName: String(data.callerName || 'Colleague'),
          callType: data.callType === 'audio' ? 'audio' : 'video',
          isGroup: data.conversationType !== 'Direct',
        });
      } else if (data.type === 'chat_message') {
        await displayChatMessageNotification({
          conversationId: Number(data.conversationId || 0),
          senderName: String(data.senderName || 'New Message'),
          conversationName: String(data.conversationName || ''),
          body: String(data.content || remoteMessage?.notification?.body || 'Sent a message'),
        });
      }
    } catch {
      // Safe no-op
    }
  });
} catch {
  // @react-native-firebase/messaging not linked (e.g. Expo Go)
}

registerRootComponent(App);
