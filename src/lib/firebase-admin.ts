import { initializeApp, getApps, cert, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let _app: App | undefined;
let _db: Firestore | undefined;

function getAdminApp(): App {
  if (!_app) {
    if (getApps().length === 0) {
      // Use service account credentials from environment
      const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
      if (serviceAccount) {
        _app = initializeApp({
          credential: cert(JSON.parse(serviceAccount)),
        });
      } else {
        // Fallback: use project ID only (works in Firebase-hosted environments)
        _app = initializeApp({
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        });
      }
    } else {
      _app = getApps()[0];
    }
  }
  return _app;
}

export function getAdminDb(): Firestore {
  if (!_db) _db = getFirestore(getAdminApp());
  return _db;
}
