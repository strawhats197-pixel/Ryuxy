# Ryuxy Security Specification (Phase 0)

## 1. Data Invariants
1. **Zero-PII User Profiles**: `/users/{userId}` stores strictly non-PII account metadata (`displayName`, `username`, `linkedProviders`, `photoURL`, live watch stats, rank/level/streak, `contentMix`, `topGenres`, `isListPublic`, and privacy-gated `watchlistItems`), forbidding `email` and `phoneNumber` fields. Signed-in users may `get(/users/{userId})` to view friend profiles, while collection `list` is forbidden and writes remain strictly owner-only.
2. **Owner-Only Watchlist**: `/users/{userId}/watchlist/{anilistId}` can only be read, created, updated, or deleted when `request.auth.uid == userId` and `incoming().uid == request.auth.uid`.
3. **Verified Identity**: All writes require `request.auth != null` and `request.auth.token.email_verified == true`.
4. **Friend-Group Isolation**: Shared collections (`/friendProfiles`, `/groupWatchlist`, `/activity`, `/requests`, `/direct_links`) mandate `visibility == 'friends'` on every document and enforce `resource.data.visibility == 'friends'` in `allow list`.
5. **Immutable Ownership & Timestamps**: `uid` / `createdBy` and `createdAt` cannot change on update; server timestamp equality (`request.time`) is enforced on `createdAt` and `updatedAt`.
6. **Strict Admin / Owner Gate**: Only verified bootstrapped owner email (`strawhats197@gmail.com`) or UIDs present in `/admins/{uid}` can modify `/settings/public`, `/admins`, `/direct_links`, or toggle request `status` to `Added`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Watchlist**: `{ uid: attackerUid, anilistId: 1, title: "X", format: "TV", status: "watching", episodesWatched: 1, mustWatch: false, isAdmin: true, updatedAt: serverTimestamp() }`
2. **Identity Spoofing on Activity**: `{ uid: victimUid, userName: "Victim", anilistId: 1, animeTitle: "X", actionType: "started", mustWatch: false, visibility: "friends", createdAt: serverTimestamp() }`
3. **Oversized Path ID Poisoning**: Document ID of 300 characters or containing `/` / `$` / spaces on `/users/{uid}/watchlist/{id}` or `/direct_links/{id}`.
4. **Unverified Email Spoofing**: Admin-matching email claim with `email_verified: false`.
5. **Unauthenticated User Profile Read or Collection Scan**: Unauthenticated client attempting `get(/users/userA)` or any user attempting `list(/users)` or writing `email`/`phoneNumber` PII onto `/users/{uid}`.
6. **Non-Admin Settings & Direct Link Tampering**: Regular friend attempting `set(/settings/public, ...)` or `set(/direct_links/{id}, ...)`.
7. **Non-Admin Request Status Hijack**: Regular user updating `/requests/{id}` to set `status: "Added"`.
8. **Fake Timestamp Forgery**: Creating `/activity/{id}` or `/direct_links/{id}` with a backdated `createdAt` not equal to `request.time`.
9. **Oversized String DoW Attack**: Creating `/direct_links/{id}` with a 50,000-character `url` or `notes`.
10. **Unsafe URL Scheme Injection on Direct Links**: Creating `/direct_links/{id}` with `url: "javascript:alert(1)"`.
11. **Privilege Escalation via Admins**: Non-admin attempting `set(/admins/{attackerUid}, { uid: attackerUid, grantedAt: serverTimestamp() })`.
12. **Terminal State Violation on Request**: Non-admin attempting to edit `requestNote` after `status == 'Added'`.
