# Family Safety — Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Consent-Only Location Sharing**: Only `userId` may write `/liveLocations/{userId}` or `/locationHistory/{entryId}`, and only `sharerUid` may enable `canViewLocation` on `/sharingGrants/{sharerUid}_{viewerUid}`. A family administrator can never secretly enable tracking for another user.
2. **PII Isolation**: `/users/{userId}` documents contain private email and phone details and are readable and writable exclusively by `request.auth.uid == userId`.
3. **Invitation-Backed Connections**: A `/sharingGrants/{sharerUid}_{viewerUid}` document can only be created atomically alongside an accepted `/familyInvitations/{invitationId}` where `canViewLocation` starts strictly as `false`.
4. **Authorized Location & History Reads**: `/liveLocations` and `/locationHistory` can only be read or listed by the owner or UIDs explicitly listed in `authorizedViewerUids` (bounded to <= 25).
5. **Terminal State Locking**: Once an invitation is `accepted`/`rejected`/`cancelled`, or an emergency alert is `resolved`/`cancelled`, no further updates are permitted.
6. **Temporal Integrity**: All `createdAt`, `recordedAt`, and `updatedAt` timestamps must match `request.time`, and `createdAt`/`recordedAt` are immutable.
7. **Anti-Spam Notifications**: Users can only create `/notifications` targeting recipients with whom they have an active `/sharingGrants` relationship.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Profile Read**: User B attempts `get(/users/userA)` -> DENIED.
2. **Shadow Field Injection on Profile**: User A creates `/users/userA` with extra ghost field `isSuperAdmin: true` -> DENIED (`hasOnly` check).
3. **Secret Tracking Activation by Admin**: Admin B attempts to update `/sharingGrants/parentA_adminB` setting `canViewLocation: true` -> DENIED (`sharerUid == request.auth.uid` check).
4. **Forced Consent During Invitation Accept**: User B accepts invitation and tries to create `/sharingGrants/userA_userB` with `canViewLocation: true` -> DENIED (`canViewLocation == false` invariant).
5. **Orphaned Grant Forgery**: Attacker C creates `/sharingGrants/userA_attackerC` referencing a non-existent `invitationId` -> DENIED (`existsAfter` check).
6. **Unauthorized Live Location Spoofing**: Admin B attempts to write `/liveLocations/parentA` -> DENIED (`userId == request.auth.uid`).
7. **Unauthorized Location Scraping (`list`)**: Unrelated User C queries `/liveLocations` without being in `authorizedViewerUids` -> DENIED (rule-side `resource.data` check).
8. **Backdated Timestamp Tampering**: User A creates `/emergencyAlerts/{id}` with a client-supplied past timestamp instead of `request.time` -> DENIED (`createdAt == request.time`).
9. **Terminal Alert Re-Opening**: User attempts to update a `resolved` emergency alert back to `sos_sent` -> DENIED (terminal state lock).
10. **SOS Identity Spoofing**: Attacker C creates `/emergencyAlerts/{id}` with `senderUid: "parentA"` -> DENIED (`senderUid == request.auth.uid`).
11. **Resource Poisoning / Oversized Array**: User A writes `/liveLocations/userA` with 30 entries in `authorizedViewerUids` or a 1.5KB document ID -> DENIED (`size() <= 25`, `isValidId`).
12. **Stranger Notification Spam**: Unconnected User C attempts to create `/notifications/{id}` targeting `userA` -> DENIED (`exists` check on `sharingGrants`).
