import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import bundledConfig from '../firebase-applet-config.json';

const env = import.meta.env;

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || bundledConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || bundledConfig.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || bundledConfig.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || bundledConfig.storageBucket,
  messagingSenderId:
    env.VITE_FIREBASE_MESSAGING_SENDER_ID || bundledConfig.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || bundledConfig.appId,
};

const databaseId =
  env.VITE_FIREBASE_DATABASE_ID || bundledConfig.firestoreDatabaseId;

const app = initializeApp(firebaseConfig);

// Always bind explicitly to the provisioned named Firestore database
export const db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  code?: string;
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

export function formatFirestoreErrorReason(error: unknown): string {
  if (error && typeof error === 'object') {
    const rawCode = (error as { code?: unknown }).code;
    const rawMsg = error instanceof Error ? error.message : String(error);
    if (typeof rawCode === 'string' && rawCode.trim()) {
      return `${rawCode}: ${rawMsg}`;
    }
    try {
      const parsed = JSON.parse(rawMsg) as Partial<FirestoreErrorInfo>;
      if (parsed && typeof parsed === 'object' && parsed.error) {
        return parsed.code ? `${parsed.code}: ${parsed.error}` : parsed.error;
      }
    } catch {
      // Not a JSON-wrapped FirestoreErrorInfo
    }
    return rawMsg;
  }
  return String(error);
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const rawCode =
    error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : undefined;
  const errInfo: FirestoreErrorInfo = {
    ...(rawCode ? { code: rawCode } : {}),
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
  console.error('Firestore Error:', { code: rawCode, message: errInfo.error, path, operationType }, errInfo);
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return false;
  }
}

void testConnection();
