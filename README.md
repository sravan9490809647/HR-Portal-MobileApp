# Collabgenics HR Portal — React Native Mobile App

A modern, high-craft React Native (Expo + TypeScript) mobile application for the **Collabgenics HR Portal**, featuring an Obsidian Glass & Aurora Indigo design system (Dark & Light modes), complete HR self-service modules, and a full **Team Chat + WebRTC Audio/Video Calling + Multi-User Screen Sharing** suite with background message notifications and incoming call phone ringing.

## Key Features

- **Centralized Environment Config (`src/environments/environment.ts`)**:
  - Change `apiBaseUrl` in one place to switch between Android Emulator (`http://10.0.2.2:5005`), iOS Simulator (`http://localhost:5005`), LAN device IP (`http://<LAN_IP>:5005`), or Production (`https://hrportalbackend.runasp.net`).
- **Stunning Obsidian Glass & Aurora Indigo UI**:
  - Floating frosted bottom tab bar, aurora gradient hero cards, concentric call pulse animations, haptic feedback (`expo-haptics`), tabular timers, and seamless Dark / Light mode toggle.
- **Complete HR Modules**:
  - **Auth**: Email + Password login, Email OTP login, Forgot Password / Reset OTP flow, persistent session.
  - **Dashboard**: Live attendance pulse card, KPI bento grid, live team call banner, announcements, upcoming holidays, birthdays & anniversaries.
  - **Attendance**: Live shift clock, Work Mode pills (`Office` / `WFH` / `OnDuty`), GPS geofence check-in/out (`expo-location`), monthly log & regularization request modal.
  - **Work**: Leaves (balances, apply leave, manager pending approvals), Tasks (priority/status progress bars & quick status cycling), Expenses (claim modal & status list).
  - **More**: Company Directory, Documents, Holiday Calendar, Announcements, Dark Mode toggle, Appear Online/Offline toggle, Sound & Vibration toggle, Logout.
- **Team Chat (SignalR Real-Time)**:
  - Direct messages, Group chats, auto-synced **Department** & **Project** channels.
  - Live online presence, typing indicators, unread badges, pinned & muted chats.
  - Reply-to quotes, edit, delete, pin messages, emoji reactions, image/file attachments (`expo-image-picker` / `expo-document-picker`).
  - Inline interactive **Polls** with live vote progress bars.
  - **Create HR Task from message** & Slash commands (`/leaves`, `/holidays`).
- **HD Audio, Video & Multi-User Screen Sharing (WebRTC)**:
  - Separate `cameraPeers` and `screenOutPeers` / `screenInPeers` with ICE candidate queuing (matching `ChatHub.cs`).
  - Adaptive participant grid, multi-user screen-share presenter switcher, live laser pointer dot, raise hand, floating emoji reactions, camera flip, speakerphone toggle, huddle timer (`+10m`), and **minimizable floating PiP call pill**.
- **Notifications & Phone Ringing**:
  - **In-app & background message notifications** (`@notifee/react-native` + `expo-notifications` high-priority channel `hr_messages` with **Mark Read** action).
  - **Full-screen incoming call ringing** for Direct & Group calls (`IncomingCallModal` + Notifee `hr_incoming_calls` channel with `fullScreenAction`, `bypassDnd`, looping vibration, `Answer` / `Decline` lock-screen buttons).
  - **Android Foreground Service** (`plugins/withCallForegroundService.js`) declaring `mediaProjection|microphone|camera|phoneCall|dataSync` so calls and screen sharing keep running when switching apps.

## Quick Start

```bash
cd "HR-Portal-MobileApp"
npm install
```

### Configure Backend Base URL
Edit [`src/environments/environment.ts`](src/environments/environment.ts):
```ts
apiBaseUrl: 'http://10.0.2.2:5005', // Android Emulator
// apiBaseUrl: 'http://192.168.1.10:5005', // Physical phone on same Wi-Fi
// apiBaseUrl: 'https://hrportalbackend.runasp.net', // Production
```

### Run Type Check
```bash
npm run typecheck
```

### Run with Native WebRTC, Screen Share & Full-Screen Call Ringing (Recommended)
Native WebRTC (`react-native-webrtc`), Notifee full-screen call intents, and Firebase Cloud Messaging require a Development Build (they are not included in stock Expo Go):

```bash
npx expo prebuild --clean
npx expo run:android   # or: npx expo run:ios
```

## Notes for Killed-State Remote Push Notifications
The mobile app already registers FCM/Expo push tokens with `POST /api/chat/push-token` and handles background payloads in `index.js` (`type: "incoming_call"` and `type: "chat_message"`).
When the app is **completely closed (killed)**, add Firebase Admin SDK to the .NET backend with:
1. `POST /api/chat/push-token` to save each user's `{ token, platform }`.
2. Send a high-priority FCM **data message** on new chat messages (`{ type: "chat_message", conversationId, senderName, conversationName, content }`) and on `StartCall` (`{ type: "incoming_call", conversationId, conversationName, callerName, callType, conversationType }`).
3. Place `google-services.json` (Android) / `GoogleService-Info.plist` (iOS) in the project root before running `expo prebuild`.
