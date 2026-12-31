import { getApps, initializeApp } from 'firebase/app';
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updatePassword as fbUpdatePassword,
  updateProfile as fbUpdateProfile,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Offline-capable Firestore with IndexedDB persistent cache across tabs
export const db = initializeFirestore(
  app,
  {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  },
  firebaseConfig.firestoreDatabaseId
);

export const auth = getAuth(app);

// Auto-logout when the software window/tab closes, while surviving page reloads (e.g. app updates)
export const authPersistenceReady = setPersistence(auth, browserSessionPersistence).catch((err) => {
  console.warn('Could not enforce session-only auth persistence:', err);
});

const DRIVER_HELPER_APP_NAME = 'driver-auth-helper';

function getSecondaryAuth() {
  const existing = getApps().find((a) => a.name === DRIVER_HELPER_APP_NAME);
  const secondaryApp = existing || initializeApp(firebaseConfig, DRIVER_HELPER_APP_NAME);
  return getAuth(secondaryApp);
}

/**
 * Creates (or updates password for) the shared driver Firebase Auth account
 * using an isolated in-memory secondary app so the office manager stays signed in.
 */
export async function provisionDriverCloudAccount(input: {
  email: string;
  password: string;
  currentPassword?: string;
  displayName?: string;
}): Promise<{ uid: string; updatedExisting: boolean }> {
  const secAuth = getSecondaryAuth();
  await setPersistence(secAuth, inMemoryPersistence);
  const cleanEmail = input.email.trim().toLowerCase();
  const displayName = (input.displayName || 'Driver').trim().slice(0, 80);

  try {
    const cred = await createUserWithEmailAndPassword(secAuth, cleanEmail, input.password);
    try {
      await fbUpdateProfile(cred.user, { displayName });
    } catch {
      // non-critical
    }
    const uid = cred.user.uid;
    await fbSignOut(secAuth);
    return { uid, updatedExisting: false };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      // Attempt to verify with currentPassword (or the same password) to update cleanly
      const verifyPwd = (input.currentPassword || '').trim();
      if (!verifyPwd) {
        try {
          const checkCred = await signInWithEmailAndPassword(secAuth, cleanEmail, input.password);
          const uid = checkCred.user.uid;
          await fbSignOut(secAuth);
          return { uid, updatedExisting: true };
        } catch {
          throw new Error(
            'This Driver ID already exists. Enter the current password below to change it, or pick a new Driver ID.'
          );
        }
      }
      try {
        const existingCred = await signInWithEmailAndPassword(secAuth, cleanEmail, verifyPwd);
        await fbUpdatePassword(existingCred.user, input.password);
        const uid = existingCred.user.uid;
        await fbSignOut(secAuth);
        return { uid, updatedExisting: true };
      } catch (updateErr) {
        await fbSignOut(secAuth).catch(() => {});
        const uCode = (updateErr as { code?: string })?.code || '';
        if (uCode === 'auth/wrong-password' || uCode === 'auth/invalid-credential') {
          throw new Error('Current driver password is incorrect. Try a new Driver ID instead.');
        }
        throw updateErr;
      }
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Email & Password sign-in is disabled in Firebase. Enable it in Firebase Console → Authentication → Sign-in method → Email/Password, then try again.'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('Driver password must be at least 6 characters.');
    }
    if (code === 'auth/invalid-email') {
      throw new Error('Driver ID contains invalid characters. Use letters, numbers, dots, or dashes.');
    }
    throw err;
  } finally {
    await fbSignOut(secAuth).catch(() => {});
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore operating in offline cache mode.');
    }
    return false;
  }
}
