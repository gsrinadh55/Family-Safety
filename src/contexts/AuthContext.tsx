import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { createUserProfile, updateUserProfileFields } from '../lib/safetyService';
import { UserProfile, UserRole } from '../types/safety';

interface PendingProfileDraft {
  fullName: string;
  phone: string;
  role: UserRole;
  accessibilityMode: boolean;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  profileLoading: boolean;
  emailVerified: boolean;
  signInWithGoogle: (preferredRole?: UserRole, accessibilityMode?: boolean) => Promise<void>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
    role: UserRole;
    accessibilityMode: boolean;
  }) => Promise<{ requiresVerification: boolean }>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  updateMyProfile: (
    updates: Partial<
      Pick<
        UserProfile,
        'fullName' | 'phone' | 'role' | 'photoUrl' | 'accessibilityMode' | 'isSharingLocation' | 'retentionDays'
      >
    >
  ) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DRAFT_STORAGE_KEY = 'family-safety-pending-profile';

function saveDraft(draft: PendingProfileDraft) {
  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

function loadDraft(): PendingProfileDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingProfileDraft;
  } catch {
    return null;
  }
}

function clearDraft() {
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function formatAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in this Firebase project. Enable it in Firebase Console → Authentication → Sign-in method → Email/Password, or use "Continue with Google" right now.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please log in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials or use Forgot Password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing. Please try again.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in popup was cancelled by another request. Please try again.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in popup. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return `Domain "${window.location.hostname}" is not authorized in Firebase Authentication. Add it in Firebase Console → Authentication → Settings → Authorized domains, or sign in with Email/Password.`;
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your internet connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with the same email using a different sign-in method.';
    default: {
      if (error instanceof Error) {
        try {
          const parsed = JSON.parse(error.message) as {
            error?: string;
            operationType?: string;
            path?: string;
          };
          if (parsed?.error) {
            return `Database access error (${parsed.operationType ?? 'operation'} on ${parsed.path ?? 'profile'}): ${parsed.error}`;
          }
        } catch {
          // not a JSON FirestoreErrorInfo payload
        }
        return error.message;
      }
      return 'Authentication failed. Please try again.';
    }
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const preferredRoleRef = useRef<{ role: UserRole; accessibilityMode: boolean } | null>(null);
  const ensuringPromiseRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);

  const ensureProfileDocument = useCallback((user: User): Promise<void> => {
    if (!user.emailVerified) return Promise.resolve();

    if (ensuringPromiseRef.current?.uid === user.uid) {
      return ensuringPromiseRef.current.promise;
    }

    const run = (async () => {
      const ref = doc(db, 'users', user.uid);
      let exists = false;
      try {
        const snap = await getDoc(ref);
        exists = snap.exists();
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      }

      if (!exists) {
        const draft = loadDraft();
        const role = preferredRoleRef.current?.role || draft?.role || 'member';
        const accessibilityMode =
          preferredRoleRef.current?.accessibilityMode ?? draft?.accessibilityMode ?? false;
        await createUserProfile({
          uid: user.uid,
          fullName:
            draft?.fullName || user.displayName || user.email?.split('@')[0] || 'Family Member',
          email: user.email || '',
          phone: draft?.phone || '',
          role,
          photoUrl: user.photoURL || '',
          accessibilityMode,
        });
        preferredRoleRef.current = null;
        clearDraft();
      }
    })().finally(() => {
      if (ensuringPromiseRef.current?.uid === user.uid) {
        ensuringPromiseRef.current = null;
      }
    });

    ensuringPromiseRef.current = { uid: user.uid, promise: run };
    return run;
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setEmailVerified(Boolean(user?.emailVerified));
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setProfileLoading(false);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }

    if (!emailVerified) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    let active = true;

    void ensureProfileDocument(firebaseUser).catch((err) => {
      console.error('Failed ensuring profile:', err);
    });

    const userRef = doc(db, 'users', firebaseUser.uid);
    const unsubProfile = onSnapshot(
      userRef,
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else {
          setProfile(null);
        }
        setProfileLoading(false);
      },
      (error) => {
        if (!active) return;
        setProfileLoading(false);
        console.error(`Failed listening to users/${firebaseUser.uid}:`, error);
      }
    );

    return () => {
      active = false;
      unsubProfile();
    };
  }, [firebaseUser, emailVerified, ensureProfileDocument]);

  const signInWithGoogle = useCallback(
    async (preferredRole: UserRole = 'member', accessibilityMode = false) => {
      preferredRoleRef.current = { role: preferredRole, accessibilityMode };
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user.emailVerified) {
        setEmailVerified(true);
        await ensureProfileDocument(result.user);
      }
    },
    [ensureProfileDocument]
  );

  const registerWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      fullName: string;
      phone: string;
      role: UserRole;
      accessibilityMode: boolean;
    }) => {
      saveDraft({
        fullName: params.fullName.trim(),
        phone: params.phone.trim(),
        role: params.role,
        accessibilityMode: params.accessibilityMode,
      });
      const credential = await createUserWithEmailAndPassword(
        auth,
        params.email.trim().toLowerCase(),
        params.password
      );
      if (params.fullName.trim()) {
        await updateProfile(credential.user, { displayName: params.fullName.trim() });
      }
      await sendEmailVerification(credential.user);
      setEmailVerified(credential.user.emailVerified);
      return { requiresVerification: !credential.user.emailVerified };
    },
    []
  );

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const credential = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    setEmailVerified(credential.user.emailVerified);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No active account session.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerificationStatus = useCallback(async () => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const verified = Boolean(auth.currentUser.emailVerified);
    setEmailVerified(verified);
    if (verified) {
      await ensureProfileDocument(auth.currentUser);
    }
    return verified;
  }, [ensureProfileDocument]);

  const updateMyProfile = useCallback(
    async (
      updates: Partial<
        Pick<
          UserProfile,
          'fullName' | 'phone' | 'role' | 'photoUrl' | 'accessibilityMode' | 'isSharingLocation' | 'retentionDays'
        >
      >
    ) => {
      if (!firebaseUser) throw new Error('You must be signed in to update your profile.');
      await updateUserProfileFields(firebaseUser.uid, updates);
    },
    [firebaseUser]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        profileLoading,
        emailVerified,
        signInWithGoogle,
        registerWithEmail,
        loginWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerificationStatus,
        updateMyProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
