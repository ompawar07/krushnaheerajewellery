import { auth } from './firebase';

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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyFirestoreError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return 'Daily free-tier Firestore quota reached. It resets at midnight Pacific Time.';
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    return 'You do not have permission to perform this action.';
  }
  if (raw.includes('cancelled-popup-request')) {
    return 'A sign-in window is already open or was replaced. Please wait a moment and try again.';
  }
  if (raw.includes('popup-closed-by-user')) {
    return 'Sign-in window was closed before completing login. Please try again.';
  }
  if (raw.includes('popup-blocked')) {
    return 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.';
  }
  if (raw.includes('unauthorized-domain')) {
    return 'This domain is not authorized for Google Sign-In in Firebase Authentication.';
  }
  if (raw.includes('network-request-failed') || raw.includes('unavailable') || raw.includes('client is offline')) {
    return 'Unable to reach the database right now. Please check your internet connection and try again.';
  }
  if (raw.includes('invalid-argument') || raw.includes('Unsupported field value')) {
    return 'Some order or form details were invalid. Please review all fields and try again.';
  }
  if (raw.includes('failed-precondition')) {
    return 'Database request could not complete because a required condition or index is missing. Please try again.';
  }
  if (raw.includes('deadline-exceeded')) {
    return 'The request timed out. Please try again in a moment.';
  }
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed.error) return parsed.error;
  } catch {
    // Plain error string
  }
  return raw;
}
