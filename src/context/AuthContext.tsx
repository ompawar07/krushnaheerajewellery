import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, db, googleProvider } from '../lib/firebase';
import type { UserProfile } from '../types/jewellery';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  signingIn: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const authInProgressRef = useRef(false);

  const loadUserAndAdmin = async (currentUser: User | null) => {
    if (!currentUser) {
      setProfile(null);
      setIsAdmin(false);
      return;
    }

    const emailMatchesAdmin =
      currentUser.emailVerified &&
      currentUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    let adminDocExists = false;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
      adminDocExists = adminSnap.exists();
    } catch {
      adminDocExists = false;
    }

    setIsAdmin(Boolean(emailMatchesAdmin || adminDocExists));

    const userRef = doc(db, 'users', currentUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        const newProfile: UserProfile = {
          uid: currentUser.uid,
          displayName: currentUser.displayName?.slice(0, 120) || 'Customer',
          email: currentUser.email?.slice(0, 180) || '',
          phone: '',
          defaultAddress: '',
          city: '',
          pincode: '',
          wishlistIds: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        setProfile({ ...newProfile, createdAt: new Date(), updatedAt: new Date() });
      }
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
      } catch {
        // Non-fatal fallback so header keeps working
      }
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      await loadUserAndAdmin(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    if (authInProgressRef.current) return;
    authInProgressRef.current = true;
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/cancelled-popup-request') {
        // Benign cancellation caused by an overlapping/superseded popup request
        return;
      }
      throw error;
    } finally {
      authInProgressRef.current = false;
      setSigningIn(false);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const refreshProfile = async () => {
    await loadUserAndAdmin(auth.currentUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        signingIn,
        isAdmin,
        signInWithGoogle,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
