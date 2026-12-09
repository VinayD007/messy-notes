import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StatusBar as RnStatusBar, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthScreen } from './screens/AuthScreen';
import { FeedScreen } from './screens/FeedScreen';
import { useAuthStore } from './store/authStore';
import { useNotesStore } from './store/notesStore';
import { useThemeStore } from './store/themeStore';

export function App() {
  const { user, session, initialized, initialize } = useAuthStore();
  const { startSync, stopSync } = useNotesStore();
  const [reauthenticating, setReauthenticating] = useState(false);
  const sessionUserId = session?.user.id;
  const { isDark, palette } = useThemeStore();

  useEffect(() => {
    const unsubscribeAuth = initialize();
    return unsubscribeAuth;
  }, [initialize]);

  useEffect(() => {
    RnStatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content', true);
    if (Platform.OS === 'android') {
      RnStatusBar.setBackgroundColor(palette.bg, true);
    }
  }, [isDark, palette.bg]);

  useEffect(() => {
    if (!user?.id) {
      stopSync();
      return;
    }

    void startSync(user.id);
    return () => {
      stopSync();
    };
  }, [user?.id, sessionUserId, startSync, stopSync]);

  useEffect(() => {
    if (sessionUserId) setReauthenticating(false);
  }, [sessionUserId]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]}>
        <StatusBar
          style={isDark ? 'light' : 'dark'}
          backgroundColor={palette.bg}
          translucent={false}
        />
        {!initialized ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={palette.noteBubbleAccent} />
          </View>
        ) : !user ? (
          <AuthScreen />
        ) : reauthenticating && !sessionUserId ? (
          <AuthScreen onBackToNotes={() => setReauthenticating(false)} />
        ) : (
          <FeedScreen onSignInAgain={() => setReauthenticating(true)} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
