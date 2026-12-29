import { Platform, PermissionsAndroid } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

let permissionsRequestedThisSession = false;

/**
 * Checks whether a specific Android runtime permission is granted.
 */
export async function hasAndroidPermission(permission: string): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return await PermissionsAndroid.check(permission as any);
  } catch {
    return false;
  }
}

/**
 * Requests Camera + Microphone (+ Bluetooth Connect on Android 12+)
 * before starting WebRTC Audio/Video calls or Screen Share.
 */
export async function ensureCallPermissions(wantVideo: boolean): Promise<{
  audio: boolean;
  video: boolean;
}> {
  if (Platform.OS !== 'android') {
    return { audio: true, video: wantVideo };
  }

  try {
    const reqs: any[] = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
    if (wantVideo) {
      reqs.push(PermissionsAndroid.PERMISSIONS.CAMERA);
    }
    if (Platform.Version >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
      reqs.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
    }

    const res = await PermissionsAndroid.requestMultiple(reqs);
    const audio =
      res[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
      PermissionsAndroid.RESULTS.GRANTED;
    const video = wantVideo
      ? res[PermissionsAndroid.PERMISSIONS.CAMERA] ===
        PermissionsAndroid.RESULTS.GRANTED
      : false;
    return { audio, video };
  } catch {
    return { audio: false, video: false };
  }
}

/**
 * Requests all essential HR Portal permissions right after installation /
 * on first app open so Attendance GPS, Team Chat attachments, Notifications,
 * Audio/Video calls, and Bluetooth headsets work seamlessly.
 */
export async function requestAllAppPermissions(force = false): Promise<void> {
  if (permissionsRequestedThisSession && !force) return;
  permissionsRequestedThisSession = true;

  // 1. Notifications (Expo + Android 13+ POST_NOTIFICATIONS)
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

  try {
    const notifee = require('@notifee/react-native').default;
    await notifee.requestPermission();
  } catch {
    // ignore
  }

  // 2. Android Runtime Permissions (Mic, Camera, Location, Notifications, Bluetooth, Media)
  if (Platform.OS === 'android') {
    const perms: any[] = [
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      PermissionsAndroid.PERMISSIONS.CAMERA,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ];

    if (Platform.Version >= 33) {
      if (PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
        perms.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      }
      if (PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES) {
        perms.push(PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES);
      }
    } else if (PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE) {
      perms.push(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE);
    }

    if (Platform.Version >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
      perms.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
    }

    try {
      await PermissionsAndroid.requestMultiple(perms);
    } catch {
      // ignore
    }
  }

  // 3. Expo Location foreground permission
  try {
    await Location.requestForegroundPermissionsAsync();
  } catch {
    // ignore
  }
}
