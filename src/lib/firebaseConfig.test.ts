import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('firebase-applet-config.json has valid project and database configuration', () => {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const cfg = JSON.parse(raw) as {
    projectId?: string;
    appId?: string;
    apiKey?: string;
    authDomain?: string;
    firestoreDatabaseId?: string;
  };

  assert.ok(cfg.projectId && cfg.projectId !== 'remixed-project-id');
  assert.ok(cfg.apiKey && cfg.apiKey.length > 10);
  assert.ok(cfg.appId && cfg.appId.includes(':web:'));
  assert.ok(cfg.authDomain && cfg.authDomain.endsWith('.firebaseapp.com'));
  assert.ok(cfg.firestoreDatabaseId && cfg.firestoreDatabaseId.trim().length > 0);
});

test('src/lib/firebase.ts initializes Firestore with explicit databaseId and safe transport/network handling', () => {
  const firebaseTs = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
  assert.match(firebaseTs, /initializeFirestore\(/);
  assert.match(firebaseTs, /experimentalForceLongPolling:\s*true/);
  assert.doesNotMatch(firebaseTs, /experimentalAutoDetectLongPolling:\s*true/);
  assert.match(firebaseTs, /useFetchStreams:\s*false/);
  assert.match(firebaseTs, /timeoutSeconds:\s*8\b/);
  assert.match(firebaseTs, /firebaseConfig\.firestoreDatabaseId/);
  assert.match(firebaseTs, /getDocFromServer\(doc\(db,\s*'test',\s*'connection'\)\)/);
  // Neither disableNetwork(db) nor enableNetwork(db) should be invoked manually:
  // calling enableNetwork(db) on an already-enabled WatchStream resets stream state via
  // inhibitBackoff() without closing the active WebChannel, causing ca9/b815 assertion failures.
  assert.doesNotMatch(firebaseTs, /disableNetwork\(db\)/);
  assert.doesNotMatch(firebaseTs, /enableNetwork\(db\)/);
});

test('src/context/VaultContext.tsx avoids getDocFromServer and guards friendProfiles sync against transient offline errors', () => {
  const vaultTs = fs.readFileSync(path.resolve(process.cwd(), 'src/context/VaultContext.tsx'), 'utf8');
  assert.doesNotMatch(vaultTs, /\bgetDocFromServer\b/);
  assert.match(vaultTs, /if \(isTransientSyncError\(err\)\) return;\s*handleFirestoreError\(err, OperationType\.WRITE, profilePath\);/);
  assert.match(vaultTs, /!snapshot\.metadata\.fromCache/);
});

test('isTransientFirestoreError recognizes offline, wrapped [get] offline, and internal watch state failures', async () => {
  const {isTransientFirestoreError} = await import('./firebase.ts');
  assert.equal(isTransientFirestoreError(new Error('[get] Failed to get document because the client is offline.')), true);
  assert.equal(isTransientFirestoreError({code: 'unavailable', message: 'The service is currently unavailable.'}), true);
  assert.equal(isTransientFirestoreError(new Error('FIRESTORE (13.4.0) INTERNAL ASSERTION FAILED: Unexpected state (ID: ca9)')), true);
  assert.equal(isTransientFirestoreError(new Error('Missing or insufficient permissions.')), false);
});
