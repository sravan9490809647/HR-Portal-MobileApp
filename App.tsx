import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { AuthProvider } from './src/context/AuthContext';
import { ChatProvider } from './src/context/ChatContext';
import { CallProvider } from './src/context/CallContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { IncomingCallModal } from './src/components/call/IncomingCallModal';
import { ActiveCallOverlay } from './src/components/call/ActiveCallOverlay';
import { initializeNotifications } from './src/services/notificationService';
import { requestAllAppPermissions } from './src/services/permissionsService';

const AppContent: React.FC = () => {
  const { mode } = useTheme();

  useEffect(() => {
    const timer = setTimeout(() => {
      initializeNotifications().catch(() => {});
      requestAllAppPermissions().catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <RootNavigator />
      <IncomingCallModal />
      <ActiveCallOverlay />
    </>
  );
};

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <ChatProvider>
              <CallProvider>
                <AppContent />
              </CallProvider>
            </ChatProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
