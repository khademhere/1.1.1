# Security Specification — Wayfare Split Cloud Sync

## 1. Data Invariants
1. **User PII Isolation**: `/users/{userId}` documents contain `email` and `displayName` and MUST only be readable and writable by the verified owner (`request.auth.uid == userId`).
2. **Trip Membership Gate**: `/trips/{tripId}` documents MUST only be read (`get`/`list`) by verified users present in `memberUids`, and `ownerUid` cannot be spoofed or reassigned on update.
3. **Subcollection Master Gate**: `/trips/{tripId}/expenses/{expenseId}` and `/trips/{tripId}/photos/{photoId}` MUST verify membership against the parent `/trips/{tripId}` document (`request.auth.uid in get(...).data.memberUids`) and match `tripId == tripId`.
4. **Non-Enumerable Invite Codes**: `/tripInvites/{inviteCode}` MUST strictly forbid `list` queries so invite codes cannot be scraped. Joining a trip via `/trips/{tripId}` MUST require an active matching `/tripInvites/{inviteCode}` document and allow adding ONLY `request.auth.uid` to `memberUids`.
5. **Strict Server Timestamps & Bounded Arrays**: All `createdAt`/`updatedAt` timestamps MUST equal `request.time`, all document IDs MUST pass `isValidId()`, and every string/list field MUST enforce explicit `.size()` bounds.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated read of `/trips/trip-1` -> `PERMISSION_DENIED`.
2. Unverified email user creating `/trips/trip-1` -> `PERMISSION_DENIED`.
3. Creating `/trips/trip-1` with spoofed `ownerUid: "other-uid"` -> `PERMISSION_DENIED`.
4. Creating `/trips/trip-1` with a Ghost Field (`isAdmin: true`) -> `PERMISSION_DENIED`.
5. `list` query on `/tripInvites` to scrape invite codes -> `PERMISSION_DENIED`.
6. Joining `/trips/trip-1` while removing an existing member from `memberUids` -> `PERMISSION_DENIED`.
7. Joining `/trips/trip-1` with a fabricated or inactive `lastJoinInviteCode` -> `PERMISSION_DENIED`.
8. Non-member reading `/trips/trip-1/expenses/exp-1` -> `PERMISSION_DENIED`.
9. Updating `/trips/trip-1` to inject a 1MB string into `tripName` -> `PERMISSION_DENIED`.
10. Creating `/users/victim-uid` or reading `/users/victim-uid` as `attacker-uid` -> `PERMISSION_DENIED`.
11. Creating `/trips/trip-1/expenses/exp-1` with spoofed `authorUid: "someone-else"` or mismatched `tripId` -> `PERMISSION_DENIED`.
12. Creating `/trips/trip-1` with backdated client `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
