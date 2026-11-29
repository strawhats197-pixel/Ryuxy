# AniVault Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Only PII**: `/users/{userId}` contains `email` and is readable/writable strictly by `request.auth.uid == userId` or verified admin.
2. **Owner-Only Watchlist**: `/users/{userId}/watchlist/{anilistId}` can only be read, created, updated, or deleted when `request.auth.uid == userId` and `incoming().uid == request.auth.uid`.
3. **Verified Identity**: All writes require `request.auth != null` and `request.auth.token.email_verified == true`.
4. **Friend-Group Isolation**: Shared collections (`/friendProfiles`, `/activity`, `/requests`) mandate `visibility == 'friends'` on every document and enforce `resource.data.visibility == 'friends'` in `allow list`.
5. **Immutable Ownership & Timestamps**: `uid` and `createdAt` cannot change on update; server timestamp equality (`request.time`) is enforced on `createdAt` and `updatedAt`.
6. **Strict Admin Gate**: Only verified bootstrapped owner email (`strawhats197@gmail.com`) or UIDs present in `/admins/{uid}` can modify `/settings/public`, `/admins`, or toggle request `status` to `Added`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Watchlist**: `{ uid: attackerUid, anilistId: 1, title: "X", format: "TV", status: "watching", episodesWatched: 1, mustWatch: false, isAdmin: true, updatedAt: serverTimestamp() }`
2. **Identity Spoofing on Activity**: `{ uid: victimUid, userName: "Victim", anilistId: 1, animeTitle: "X", actionType: "started", mustWatch: false, visibility: "friends", createdAt: serverTimestamp() }`
3. **Oversized Path ID Poisoning**: Document ID of 300 characters or containing `/` / `$` / spaces on `/users/{uid}/watchlist/{id}`.
4. **Unverified Email Spoofing**: Admin-matching email claim with `email_verified: false`.
5. **Cross-User PII Read**: Authenticated User B attempting `get(/users/userA)`.
6. **Non-Admin Settings Tampering**: Regular user attempting `set(/settings/public, { sheetCsvUrl: "https://evil.com/csv", ... })`.
7. **Non-Admin Request Status Hijack**: Regular user updating `/requests/{id}` to set `status: "Added"`.
8. **Fake Timestamp Forgery**: Creating `/activity/{id}` with a backdated `createdAt` not equal to `request.time`.
9. **Oversized String DoW Attack**: Creating `/activity/{id}` with a 50,000-character `note`.
10. **Array Flood Attack**: Writing `watchedEpisodeNumbers` with > 2000 elements or `searchTemplates` with > 25 elements.
11. **Privilege Escalation via Admins**: Non-admin attempting `set(/admins/{attackerUid}, { uid: attackerUid, grantedAt: serverTimestamp() })`.
12. **Terminal State Violation on Request**: Non-admin attempting to edit `requestNote` after `status == 'Added'`.
