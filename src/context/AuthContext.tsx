import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updatePassword as fbUpdatePassword,
  updateProfile as fbUpdateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  authPersistenceReady,
  db,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import {
  changeLocalCredentials,
  changeLocalPassword,
  getActiveLocalSessionId,
  getLocalAccounts,
  loadBranding,
  loginLocalAccount,
  registerLocalAccount,
  saveBranding,
  setActiveLocalSessionId,
  updateLocalProfile,
  updateOfflineMirrorPassword,
  upsertOfflineMirrorForCloudAccount,
} from '../lib/localStore';
import { AppBranding, AuthSession, UserProfile, UserRole } from '../types';

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  company: string;
  branch: string;
  role: UserRole;
  mode: 'cloud' | 'local';
}

interface AuthContextValue {
  authReady: boolean;
  session: AuthSession | null;
  profile: UserProfile | null;
  branding: AppBranding;
  updateBranding: (partial: Partial<AppBranding>) => void;
  resetBranding: () => void;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (identifier: string, password: string, preferredMode?: 'cloud' | 'local') => Promise<void>;
  registerAccount: (payload: RegisterPayload) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  saveProfile: (partial: Partial<Omit<UserProfile, 'ownerId'>>) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  changeLoginDetails: (input: { email: string; username?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  switchToLocalMode: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function defaultProfile(uid: string, email: string, fullName: string): UserProfile {
  return {
    ownerId: uid,
    fullName: fullName.trim() || email.split('@')[0] || 'Dispatcher',
    email,
    phone: '',
    company: 'Zain Al Nojoom Transport',
    branch: 'Main Office',
    role: 'Dispatcher',
    autoSave: true,
  };
}

function cleanFirestoreError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return 'CLOUD_EMAIL_DISABLED';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  if (code === 'auth/network-request-failed') {
    return 'No internet connection. Switch to Offline Local Mode to continue working.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing. Try again or register an Offline account below.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Allow popups for this site, or register an Offline account on this device.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This preview URL is not authorized for Google Sign-In yet. Open the app in a standalone tab or register an Offline account below.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'Popup sign-in is blocked inside this preview frame. Register or sign in with an Offline account on this device.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Sign-in popup was cancelled. Please try again.';
  }
  return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [branding, setBranding] = useState<AppBranding>(() => loadBranding());

  useEffect(() => {
    const title = branding.appName.trim() || 'Zain Al Nojoom';
    document.title = `${title} — Fleet Trip Register`;
  }, [branding.appName]);

  const updateBranding = useCallback((partial: Partial<AppBranding>) => {
    setBranding((prev) => {
      const next: AppBranding = { ...prev, ...partial };
      saveBranding(next);
      return next;
    });
  }, []);

  const resetBranding = useCallback(() => {
    const fresh: AppBranding = {
      appName: 'Zain Al Nojoom',
      tagline: 'Fleet dispatch & trip register',
      logoDataUrl: '/assets/aistudio/Zain_background_1_White_1371b4a4.png',
      address: '',
      phone: '',
      taxId: '',
      defaultTripStatus: 'Planned',
      currency: 'SAR',
      defaultFuelRate: 0.69,
      defaultDieselPrice: 1.66,
      accentColor: '#1f5f94',
      fontFamily: 'default',
      fontSize: 'normal',
    };
    setBranding(fresh);
    saveBranding(fresh);
  }, []);

  const loadOrCreateCloudProfile = useCallback(async (user: User, override?: Partial<UserProfile>) => {
    const profilePath = `users/${user.uid}/profile/info`;
    const ref = doc(db, 'users', user.uid, 'profile', 'info');
    try {
      const snap = await getDoc(ref);
      if (snap.exists() && !override) {
        const d = snap.data();
        const loaded: UserProfile = {
          ownerId: user.uid,
          fullName: String(d.fullName || user.displayName || 'Dispatcher'),
          email: String(d.email || user.email || ''),
          phone: String(d.phone || ''),
          company: String(d.company || 'Zain Al Nojoom Transport'),
          branch: String(d.branch || ''),
          role: (['Owner', 'Fleet Manager', 'Dispatcher', 'Driver Coordinator'].includes(d.role)
            ? d.role
            : 'Dispatcher') as UserRole,
          autoSave: typeof d.autoSave === 'boolean' ? d.autoSave : true,
        };
        setProfile(loaded);
        updateLocalProfile(user.uid, loaded);
        return loaded;
      }
      const next: UserProfile = {
        ...defaultProfile(user.uid, user.email || '', user.displayName || ''),
        ...override,
        ownerId: user.uid,
      };
      await setDoc(ref, {
        ownerId: user.uid,
        fullName: next.fullName.slice(0, 120),
        email: next.email.slice(0, 160),
        phone: next.phone.slice(0, 40),
        company: (next.company || 'Zain Al Nojoom Transport').slice(0, 120),
        branch: next.branch.slice(0, 120),
        role: next.role,
        autoSave: next.autoSave,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProfile(next);
      return next;
    } catch (error) {
      // Keep working with cached/default profile if offline
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const fallback = {
          ...defaultProfile(user.uid, user.email || '', user.displayName || ''),
          ...override,
        };
        setProfile(fallback);
        return fallback;
      }
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    let active = true;
    let unsub: (() => void) | null = null;

    void authPersistenceReady.then(() => {
      if (!active) return;
      unsub = onAuthStateChanged(auth, async (user) => {
        if (!active) return;
        if (user) {
          setActiveLocalSessionId(null);
          const provider = user.providerData[0]?.providerId === 'google.com' ? 'google' : 'password';
          setSession({
            mode: 'cloud',
            uid: user.uid,
            email: user.email || '',
            emailVerified: user.emailVerified,
            provider,
          });
          try {
            await loadOrCreateCloudProfile(user);
          } catch {
            setProfile(defaultProfile(user.uid, user.email || '', user.displayName || ''));
          }
          setAuthReady(true);
        } else {
          // Restore offline local session if still within the same window session
          const localId = getActiveLocalSessionId();
          if (localId) {
            const acc = getLocalAccounts().find((a) => a.id === localId);
            if (acc) {
              setSession({
                mode: 'local',
                uid: acc.id,
                email: acc.email,
                username: acc.username,
                emailVerified: true,
                provider: 'local',
              });
              setProfile(acc.profile);
              setAuthReady(true);
              return;
            }
          }
          setSession(null);
          setProfile(null);
          setAuthReady(true);
        }
      });
    });

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [loadOrCreateCloudProfile]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await authPersistenceReady;
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      throw new Error(cleanFirestoreError(err));
    }
  }, []);

  const loginWithEmail = useCallback(
    async (identifier: string, password: string, preferredMode?: 'cloud' | 'local') => {
      const cleanId = identifier.trim().toLowerCase();
      if (!cleanId || !password) {
        throw new Error('Please enter both your email / login ID and password.');
      }

      const tryLocalUnlock = async () => {
        const acc = await loginLocalAccount(cleanId, password);
        setSession({
          mode: 'local',
          uid: acc.id,
          email: acc.email,
          username: acc.username,
          emailVerified: true,
          provider: 'local',
        });
        setProfile(acc.profile);
      };

      // Offline, explicit local request, or short username login ID (non-email)
      if (preferredMode === 'local' || !navigator.onLine || !cleanId.includes('@')) {
        await tryLocalUnlock();
        return;
      }

      // Online with email: authenticate via Firebase first so the same ID works on any device
      try {
        await authPersistenceReady;
        const cred = await signInWithEmailAndPassword(auth, cleanId, password);
        const syncedProfile =
          (await loadOrCreateCloudProfile(cred.user).catch(() => null)) ||
          defaultProfile(cred.user.uid, cred.user.email || cleanId, cred.user.displayName || '');
        // Cache a salted offline unlock hash on this device so the same ID also signs in offline
        await upsertOfflineMirrorForCloudAccount({
          uid: cred.user.uid,
          email: cred.user.email || cleanId,
          password,
          profile: syncedProfile,
        });
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        const localMatch = getLocalAccounts().some(
          (a) => a.email === cleanId || (a.username && a.username.toLowerCase() === cleanId)
        );
        // If Firebase email login isn't enabled or network drops, seamlessly unlock matching offline ID
        if (
          localMatch &&
          (code === 'auth/network-request-failed' || code === 'auth/operation-not-allowed')
        ) {
          await tryLocalUnlock();
          return;
        }
        // If user created an offline-only ID (loc_*) before Firebase Email/Password was enabled
        if (localMatch && (code === 'auth/user-not-found' || code === 'auth/invalid-credential')) {
          try {
            await tryLocalUnlock();
            return;
          } catch {
            // Fall through to show the standard invalid email/password error
          }
        }
        throw new Error(cleanFirestoreError(err));
      }
    },
    [loadOrCreateCloudProfile]
  );

  const registerAccount = useCallback(
    async (payload: RegisterPayload) => {
      const cleanEmail = payload.email.trim().toLowerCase();
      if (!payload.fullName.trim()) throw new Error('Full name is required.');
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Please enter a valid email address.');
      }
      if (payload.password.length < 6) {
        throw new Error('Password must be at least 6 characters.');
      }

      if (payload.mode === 'local' || !navigator.onLine) {
        const acc = await registerLocalAccount(payload);
        setSession({
          mode: 'local',
          uid: acc.id,
          email: acc.email,
          username: acc.username,
          emailVerified: true,
          provider: 'local',
        });
        setProfile(acc.profile);
        return;
      }

      try {
        await authPersistenceReady;
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, payload.password);
        await fbUpdateProfile(cred.user, { displayName: payload.fullName.trim() });
        const profileData: UserProfile = {
          ownerId: cred.user.uid,
          fullName: payload.fullName.trim(),
          email: cleanEmail,
          phone: payload.phone.trim(),
          company: payload.company.trim() || 'Zain Al Nojoom Transport',
          branch: payload.branch.trim(),
          role: payload.role,
          autoSave: true,
        };
        await loadOrCreateCloudProfile(cred.user, profileData);
        // Save salted offline unlock hash so this new ID works both online AND offline on this device
        await upsertOfflineMirrorForCloudAccount({
          uid: cred.user.uid,
          email: cleanEmail,
          password: payload.password,
          profile: profileData,
        });
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/network-request-failed') {
          const acc = await registerLocalAccount(payload);
          setSession({
            mode: 'local',
            uid: acc.id,
            email: acc.email,
            username: acc.username,
            emailVerified: true,
            provider: 'local',
          });
          setProfile(acc.profile);
          return;
        }
        throw new Error(cleanFirestoreError(err));
      }
    },
    [loadOrCreateCloudProfile]
  );

  const resetPassword = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Enter the email address for your online ID first.');
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (err) {
      throw new Error(cleanFirestoreError(err));
    }
  }, []);

  const saveProfile = useCallback(
    async (partial: Partial<Omit<UserProfile, 'ownerId'>>) => {
      if (!session || !profile) return;
      const next: UserProfile = {
        ...profile,
        ...partial,
        ownerId: session.uid,
        company: (partial.company ?? profile.company) || 'Zain Al Nojoom Transport',
      };
      setProfile(next);
      // Keep offline mirror profile in sync so offline logins reflect latest name/company
      updateLocalProfile(session.uid, next);

      if (session.mode === 'local') {
        return;
      }

      const ref = doc(db, 'users', session.uid, 'profile', 'info');
      try {
        await setDoc(
          ref,
          {
            ownerId: session.uid,
            fullName: next.fullName.trim().slice(0, 120) || 'Dispatcher',
            email: next.email.trim().slice(0, 160),
            phone: next.phone.trim().slice(0, 40),
            company: next.company.trim().slice(0, 120) || 'Zain Al Nojoom Transport',
            branch: next.branch.trim().slice(0, 120),
            role: next.role,
            autoSave: next.autoSave,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (error) {
        if (navigator.onLine) {
          handleFirestoreError(error, OperationType.UPDATE, `users/${session.uid}/profile/info`);
        }
      }
    },
    [profile, session]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!session) throw new Error('Not signed in.');
      if (newPassword.length < 6) {
        throw new Error('New password must be at least 6 characters.');
      }
      if (session.mode === 'local') {
        if (!session.uid.startsWith('loc_')) {
          throw new Error('Connect to the internet to change your cloud password so it updates across all devices.');
        }
        await changeLocalPassword(session.uid, currentPassword, newPassword);
        return;
      }
      const user = auth.currentUser;
      if (!user) throw new Error('Cloud session expired. Please sign in again.');
      if (session.provider === 'google') {
        throw new Error('Google Sign-In accounts manage their password in Google Account settings.');
      }
      try {
        if (currentPassword && user.email) {
          const cred = EmailAuthProvider.credential(user.email, currentPassword);
          await reauthenticateWithCredential(user, cred);
        }
        await fbUpdatePassword(user, newPassword);
        await updateOfflineMirrorPassword(user.uid, newPassword);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          throw new Error('Current password is incorrect.');
        }
        if (code === 'auth/requires-recent-login') {
          throw new Error('For security, please sign out and sign back in before changing your password.');
        }
        throw new Error(cleanFirestoreError(err));
      }
    },
    [session]
  );

  const changeLoginDetails = useCallback(
    async (input: { email: string; username?: string }) => {
      if (!session) throw new Error('Not signed in.');
      if (session.mode === 'local') {
        const updated = changeLocalCredentials(session.uid, input);
        setSession((prev) =>
          prev
            ? {
                ...prev,
                email: updated.email,
                username: updated.username,
              }
            : null
        );
        setProfile(updated.profile);
        return;
      }
      throw new Error(
        'Cloud email changes must be verified in your Google/Cloud account. Switch to an offline account to freely edit Login ID and email.'
      );
    },
    [session]
  );

  const switchToLocalMode = useCallback(async () => {
    const existingAccounts = getLocalAccounts();
    if (existingAccounts.length > 0) {
      const acc = existingAccounts[0];
      setActiveLocalSessionId(acc.id);
      if (auth.currentUser) {
        await fbSignOut(auth);
      }
      setSession({
        mode: 'local',
        uid: acc.id,
        email: acc.email,
        username: acc.username,
        emailVerified: true,
        provider: 'local',
      });
      setProfile(acc.profile);
    }
  }, []);

  const signOut = useCallback(async () => {
    setActiveLocalSessionId(null);
    if (auth.currentUser) {
      await fbSignOut(auth);
    }
    setSession(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        session,
        profile,
        branding,
        updateBranding,
        resetBranding,
        signInWithGoogle,
        loginWithEmail,
        registerAccount,
        resetPassword,
        saveProfile,
        changePassword,
        changeLoginDetails,
        signOut,
        switchToLocalMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
