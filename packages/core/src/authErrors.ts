import { FirebaseError } from 'firebase/app'

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/invalid-email': 'That email doesn’t look right.',
  'auth/email-already-in-use': 'There’s already an account with this email.',
  'auth/weak-password': 'Use at least 6 characters.',
  'auth/missing-password': 'Enter your password.',
  'auth/too-many-requests': 'Too many attempts. Try again in a moment.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
}

/** A sign-in error in words a person can act on */
export const authMessage = (error: unknown) =>
  (error instanceof FirebaseError && MESSAGES[error.code]) || 'Something went wrong. Try again.'
