import { useLibrary } from '@rumo/core/useLibrary'
import { useToday } from '@rumo/core/useToday'
import type { User } from 'firebase/auth'
import { DarkTheme, Stack, ThemeProvider } from 'expo-router'
import * as SystemUI from 'expo-system-ui'
import { StatusBar } from 'expo-status-bar'
import { useMemo } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { SignInScreen } from '../components/SignInScreen'
import { isFirebaseConfigured } from '../firebase'
import { LibraryContext } from '../library'
import { SessionContext } from '../session'
import { colors } from '../theme'
import { useAuth } from '../useAuth'
import { Text } from '../components/Text'

// the window behind every screen: without it, a swipe back shows white at the edges
SystemUI.setBackgroundColorAsync(colors.background)

// the navigator's own colours, so cards and their shadows sit on the dark ground too
const navigationTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.background, card: colors.background, border: colors.line },
}

/** Signed in: the lists at the bottom of the stack, each list pushed over them, as in Things */
function SignedIn({ user }: { user: User }) {
  const library = useLibrary(user.uid)
  const today = useToday()
  const shared = useMemo(() => ({ library, today }), [library, today])

  return (
    <SessionContext.Provider value={user}>
      <LibraryContext.Provider value={shared}>
        <ThemeProvider value={navigationTheme}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
        </ThemeProvider>
      </LibraryContext.Provider>
    </SessionContext.Provider>
  )
}

/** The whole app: signed out shows sign-in, signed in shows the lists */
export default function RootLayout() {
  const user = useAuth()

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        {!isFirebaseConfigured ? (
          <View style={styles.center}>
            <Text style={styles.text}>
              Firebase isn’t configured. Copy .env.example to .env.local in apps/mobile and fill in the keys.
            </Text>
          </View>
        ) : user === undefined ? (
          // the saved session is still being restored
          <View style={styles.center}>
            <ActivityIndicator color={colors.muted} />
          </View>
        ) : user === null ? (
          <SignInScreen />
        ) : (
          <SignedIn user={user} />
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background },
  text: { color: colors.muted, fontSize: 15, textAlign: 'center' },
})
