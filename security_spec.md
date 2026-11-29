# JobRev Firestore Security Specification

## 1. Data Invariants

1. **Default Deny**: Every document path not explicitly matched is denied for all reads and writes.
2. **PII Isolation**: User profiles (`/users/{userId}`) contain email PII. Only the authenticated owner (`request.auth.uid == userId`) can `get` their own document. Blanket `list` on `/users` is always denied.
3. **Master Gate (Relational Ownership)**: A job application at `/users/{userId}/applications/{applicationId}` can only be read, created, updated, or deleted if the parent `/users/{userId}` document exists and belongs to `request.auth.uid` (for single-document operations), and `list` queries are enforced via `request.auth.uid == userId && resource.data.userId == request.auth.uid`.
4. **Verified Identity on Writes**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **Immutable Provenance & Temporal Integrity**: `uid`, `userId`, and `createdAt` can never change after creation; `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time`.
6. **Strict Schema & Bounds**: Every string has explicit `.size()` bounds matching `firebase-blueprint.json`, IDs match `^[a-zA-Z0-9_\-]+$`, and shadow keys are rejected via `hasOnly`.
7. **Terminal State Lock**: Once an application's `stage` is `'Archived'`, subsequent updates are rejected.

## 2. The "Dirty Dozen" Adversarial Payloads

All 12 payloads below MUST evaluate to `PERMISSION_DENIED`:

1. **Unauthenticated Read**: `GET /users/alice` with `auth = null`.
2. **Cross-User PII Read**: `GET /users/alice` while signed in as `bob`.
3. **Users Collection Scrape**: `LIST /users` while signed in as `alice`.
4. **Unverified Email Write**: `CREATE /users/alice` with `auth.token.email_verified = false`.
5. **Shadow / Ghost Field Injection**: `CREATE /users/alice` including `{ "uid": "alice", "displayName": "Alice", "email": "alice@example.com", "isAdmin": true, "createdAt": "<server>", "updatedAt": "<server>" }`.
6. **Email Spoofing on Profile**: `CREATE /users/alice` with `email: "other@example.com"` when `auth.token.email == "alice@example.com"`.
7. **Orphaned Application Create**: `CREATE /users/alice/applications/app1` when `/users/alice` does not exist.
8. **Identity Spoofing on Application**: `CREATE /users/alice/applications/app1` with `{ "userId": "bob", ... }`.
9. **ID Poisoning**: `CREATE /users/alice/applications/../../../evil` or a 200-character document ID.
10. **Denial-of-Wallet Oversized String**: `CREATE /users/alice/applications/app1` with `role` length > 160 or `notes` length > 4000.
11. **Value Poisoning & Forged Timestamp on Update**: `UPDATE /users/alice/applications/app1` setting `stage: "Hired"` (not in enum) or a client-forged `updatedAt != request.time` or mutating `createdAt`.
12. **Terminal State Bypass**: `UPDATE /users/alice/applications/app1` when existing `stage == "Archived"`.
