import { authMessage } from '@rumo/core/authErrors'
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth'
import { useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { firebase } from '../firebase'
import { colors, radius } from '../theme'
import { Text, TextInput } from './Text'

type Mode = 'sign-in' | 'sign-up'

/** The same account as on the Mac: sign in once and the tasks sync */
export function SignInScreen() {
  const [mode, setMode] = useState<Mode>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  const submit = async () => {
    if (!firebase || !email || !password) return
    setBusy(true)
    setMessage(null)
    try {
      if (mode === 'sign-in') await signInWithEmailAndPassword(firebase.auth, email.trim(), password)
      else await createUserWithEmailAndPassword(firebase.auth, email.trim(), password)
    } catch (error) {
      setMessage({ text: authMessage(error), error: true })
    } finally {
      setBusy(false)
    }
  }

  const resetPassword = async () => {
    if (!firebase) return
    if (!email.trim()) return setMessage({ text: 'Enter your email first.', error: true })
    try {
      await sendPasswordResetEmail(firebase.auth, email.trim())
      setMessage({ text: 'Check your inbox for a reset link.', error: false })
    } catch (error) {
      setMessage({ text: authMessage(error), error: true })
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.center}>
        <View style={styles.card}>
          <Text style={styles.title}>Rumo</Text>
          <Text style={styles.lead}>{mode === 'sign-in' ? 'Sign in to sync your tasks.' : 'Create your account.'}</Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            accessibilityLabel="Email"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholderTextColor={colors.faint}
            style={styles.input}
            textContentType="emailAddress"
            value={email}
          />
          <Text style={styles.label}>Password</Text>
          <TextInput
            accessibilityLabel="Password"
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            onChangeText={setPassword}
            onSubmitEditing={submit}
            secureTextEntry
            style={styles.input}
            textContentType={mode === 'sign-in' ? 'password' : 'newPassword'}
            value={password}
          />

          {message && (
            <Text role={message.error ? 'alert' : undefined} style={[styles.message, message.error && styles.error]}>
              {message.text}
            </Text>
          )}

          <Pressable
            role="button"
            disabled={busy || !email || !password}
            onPress={submit}
            style={({ pressed }) => [styles.primary, (busy || !email || !password) && styles.disabled, pressed && styles.pressed]}
          >
            {busy ? (
              <ActivityIndicator color={colors.accentInk} />
            ) : (
              <Text style={styles.primaryText}>{mode === 'sign-in' ? 'Sign in' : 'Create account'}</Text>
            )}
          </Pressable>

          <View style={styles.links}>
            <Pressable
              role="button"
              hitSlop={10}
              onPress={() => {
                setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
                setMessage(null)
              }}
            >
              <Text style={styles.link}>{mode === 'sign-in' ? 'Create an account' : 'I already have an account'}</Text>
            </Pressable>
            {mode === 'sign-in' && (
              <Pressable role="button" hitSlop={10} onPress={resetPassword}>
                <Text style={styles.link}>Forgot password?</Text>
              </Pressable>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', padding: 20 },
  card: { gap: 8, padding: 24, borderRadius: 20, backgroundColor: colors.raised },
  title: { color: colors.textStrong, fontSize: 32, fontWeight: '700', letterSpacing: -0.6 },
  lead: { marginBottom: 12, color: colors.muted, fontSize: 15 },
  label: { marginTop: 6, color: colors.muted, fontSize: 13 },
  input: {
    height: 46,
    paddingHorizontal: 14,
    color: colors.text,
    backgroundColor: colors.wash,
    borderRadius: radius.md,
    fontSize: 16,
  },
  message: { marginTop: 6, color: colors.muted, fontSize: 14 },
  error: { color: colors.danger },
  primary: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    marginTop: 14,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  primaryText: { color: colors.accentInk, fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.8 },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  link: { color: colors.muted, fontSize: 14 },
})
