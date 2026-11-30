# JobRev Firestore Security Specification

## 1. Data Invariants

1. **Default Deny**: Every document path not explicitly matched is denied for all reads and writes. Signed-out requests can never read or write anything.
2. **PII Isolation**: User records (`/users/{userId}`) contain email and consent timestamps. Only the authenticated owner (`request.auth.uid == userId`) can `get`, `create`, `update`, or `delete` their own document. Listing `/users` is always denied.
3. **Consent Integrity**: A user record can only be created with `consentPolicyVersion == 'v1'`, matching `email == request.auth.token.email`, matching `signInMethod` for the sign-in provider, and server timestamps (`request.time`) for `createdAt`, `consentAt`, and `lastActiveAt`. After creation, only `lastActiveAt` may be updated.
4. **Master Gate (Relational Ownership & Consent Gate)**: A job application at `/users/{userId}/applications/{applicationId}` can only be read, listed, created, updated, or deleted by the signed-in owner (`request.auth.uid == userId`) and only once their `/users/{userId}` consent record exists.
5. **Strict Application Schema & Length Limits**: Only the 20 specified application fields are permitted (`hasAll` + `hasOnly`). `jobDescription` is 1..20000 chars, `notes` is <= 5000 chars, all other text fields are <= 300 chars, `companyName` or `jobTitle` must be non-empty, `dateApplied` and `deadline` are `''` or `YYYY-MM-DD`, `applied == false` forces `dateApplied == ''` and `appliedVia == ''`, `keySkills` is a bounded list (<= 50), and `statusHistory` is a bounded non-empty list (<= 100) of `{ status, date }` maps.
6. **Allowed Statuses**: `status` must strictly be one of: `Not applied`, `Pending`, `Online test`, `Interview`, `Waiting for offer`, `Offer received`, `Not gotten`, `No response`.
7. **Temporal & Provenance Integrity**: `userId` and `createdAt` are immutable after creation; `createdAt` (on create) and `updatedAt` (on create and update) must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

All 12 payloads below MUST evaluate to `PERMISSION_DENIED`:

1. **Unauthenticated Read**: `GET /users/alice` with `auth = null`.
2. **Cross-User Application Read**: `GET /users/alice/applications/app1` while signed in as `bob`.
3. **Users Collection Scrape**: `LIST /users` while signed in as `alice`.
4. **Unverified Google Write**: `CREATE /users/alice` with `provider = 'google.com'` and `email_verified = false`.
5. **Shadow / Ghost Field Injection**: `CREATE /users/alice/applications/app1` including an extra field `isAdmin: true`.
6. **Immutable Consent Tampering**: `UPDATE /users/alice` attempting to modify `consentPolicyVersion` or `email`.
7. **Orphaned Application Without Consent Record**: `CREATE /users/alice/applications/app1` when `/users/alice` does not exist.
8. **Identity Spoofing on Application**: `CREATE /users/alice/applications/app1` with `userId: "bob"`.
9. **ID Poisoning**: `CREATE /users/alice/applications/../evil` or document ID > 128 chars.
10. **Disallowed Status (Legacy or Arbitrary)**: `CREATE /users/alice/applications/app1` with `status: "Archived"` or `status: "Applied"`.
11. **Oversized Text Field Exhaustion**: `CREATE /users/alice/applications/app1` with `jobDescription` > 20000 chars, `notes` > 5000 chars, or `companyName` > 300 chars.
12. **Forged Timestamp or Malformed Date**: `UPDATE /users/alice/applications/app1` with `updatedAt != request.time` or `dateApplied: "11/29/2026"` (non-`YYYY-MM-DD`).
