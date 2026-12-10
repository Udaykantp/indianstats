# Security Specification — Sarkari Result Live

## 1. Data Invariants

1. **Public Read / Admin Write on Listings**: `/posts/{postId}` and `/notifications/{notificationId}` are readable only when `isPublic == true`. Only verified admins (`email_verified == true` AND either bootstrapped admin email or `/admins/{uid}` record) may create, update, or delete listings and broadcast alerts.
2. **Relational Referential Integrity**: Every `/notifications/{notificationId}` document MUST reference a `postId` that exists in `/posts/{postId}` at creation time. Every `/users/{userId}/savedJobs/{savedJobId}` and `/users/{userId}/studyLogs/{logId}` MUST have a valid parent `/users/{userId}` document (Master Gate).
3. **Strict PII Isolation**: `/users/{userId}` stores email and preferences. `list` is strictly forbidden on `/users`. `get`, `create`, and `update` are strictly restricted to `request.auth.uid == userId` (verified) or `isAdmin()`.
4. **No Self-Assigned Privileges**: Users cannot create or modify `/admins/{adminUid}` or inject `role`/`isAdmin` shadow keys into `/users/{userId}`.
5. **Immutable Audit Fields & Server Timestamps**: `createdAt`, `createdBy`, `uid`, `userId`, and `postId` are immutable after creation. All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.
6. **Terminal State Locking**: Once a `/users/{userId}/savedJobs/{savedJobId}` reaches `stage == 'selected'`, standard user updates are locked unless overridden by an admin.
7. **Volumetric & Type Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 64 chars), every string enforces explicit `.size()` bounds, arrays (`targetCategories`) are capped at `<= 10` elements with element type checks, and numeric ranges (`vacancies >= 0`, `preparationProgress 0..100`, `studyMinutes 0..1440`, `mockScore 0..100`) are strictly enforced.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on User Profile Create**: Authenticated user `uidA` tries to create `/users/uidB` with `uid: "uidB"`. -> **DENY**
2. **Shadow Field Injection (Privilege Escalation)**: User `uidA` creates `/users/uidA` with all valid fields plus `"isAdmin": true`. -> **DENY**
3. **Unverified Admin Email Spoofing**: User with `email: "udaykantp9199@gmail.com"` and `email_verified: false` tries to create a post in `/posts/spoof_job`. -> **DENY**
4. **PII Blanket Read Attack**: Authenticated user `uidA` tries to `get` `/users/uidB` or `list` `/users`. -> **DENY**
5. **Non-Admin Post Creation**: Regular verified user `uidA` tries to create `/posts/fake_job`. -> **DENY**
6. **Orphaned Notification Creation**: Admin tries to create `/notifications/notif_1` referencing nonexistent `postId: "does_not_exist"`. -> **DENY**
7. **ID Poisoning Attack**: User tries to create `/users/uidA/savedJobs/<200-char-junk-id!@#>` violating `isValidId`. -> **DENY**
8. **Value Poisoning on Whitelisted Update Key**: User `uidA` updates `/users/uidA/savedJobs/job_1` setting `preparationProgress: 9999` or `notes` with 2000 characters. -> **DENY**
9. **Terminal State Violation**: User `uidA` attempts to mutate `/users/uidA/savedJobs/job_1` after `existing().stage == 'selected'`. -> **DENY**
10. **Immutable Timestamp / Ownership Tampering**: User `uidA` tries to update `createdAt` or `userId` on `/users/uidA/savedJobs/job_1` or supplies a forged client timestamp not equal to `request.time`. -> **DENY**
11. **Unbounded Array / Denial of Wallet**: User `uidA` creates `/users/uidA` with `targetCategories` containing 15 elements or a non-string element `[123]`. -> **DENY**
12. **Client-Side Admin Registry Tampering & Unauthorized Report Access**: Regular verified user `uidA` tries to write `/admins/uidA` or create/read `/adminReports/rep_1`. -> **DENY**
13. **Scheduled Reminder Identity & Field Bounds Attack**: User `uidA` attempts to create `/users/uidA/scheduledReminders/rem_1` with `userId: "uidB"`, `leadHours: 999`, malformed `examDateIso: "tomorrow"`, or an injected shadow key `"isDeliveredByServer": true`, OR attempts to update a terminal `status == 'cancelled'` reminder. -> **DENY**

