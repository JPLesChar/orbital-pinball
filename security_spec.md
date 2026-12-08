# Security Specification: Orbital Vanguard Global Leaderboard

## 1. Data Invariants
1. Every high score document in `/highscores/{scoreId}` requires a valid Firebase Authentication session (`request.auth != null`), including Anonymous Auth sessions.
2. `scoreId` must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
3. `authorId` must equal `request.auth.uid` on creation (no identity spoofing).
4. `initials` must be a 1–3 character string matching `^[A-Z0-9]{1,3}$`.
5. `score` must be an integer between `1` and `50000000`.
6. `missionsCompleted` must be an integer between `0` and `200`.
7. `rank` must be one of the 7 valid rank strings and at most 20 characters.
8. `createdAt` must equal `request.time` (no backdating or future-dating).
9. High score records are immutable (`allow update: if false; allow delete: if false;`).
10. Unlisted/shadow fields are rejected via `hasAll` + `hasOnly`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: `request.auth == null` -> `PERMISSION_DENIED`.
2. **Identity Spoofing**: `authorId: "other-user-uid"` when `request.auth.uid == "attacker"` -> `PERMISSION_DENIED`.
3. **Ghost / Shadow Field**: Valid payload + `isVerified: true` -> `PERMISSION_DENIED`.
4. **Excessive Score Overflow**: `score: 999999999` -> `PERMISSION_DENIED`.
5. **Negative / Zero Score**: `score: 0` or `score: -500` -> `PERMISSION_DENIED`.
6. **Float Score Type Poisoning**: `score: 12345.67` (non-integer) -> `PERMISSION_DENIED`.
7. **Invalid Initials Format / XSS**: `initials: "<b>"` or `initials: "ABCD"` -> `PERMISSION_DENIED`.
8. **Invalid Rank Enum**: `rank: "Grand Emperor"` -> `PERMISSION_DENIED`.
9. **Client-Forged Timestamp**: `createdAt: Timestamp(2020-01-01)` != `request.time` -> `PERMISSION_DENIED`.
10. **Path ID Poisoning**: `scoreId = "x".repeat(300)` or `"bad/id"` -> `PERMISSION_DENIED`.
11. **Post-Write Tampering (`update`)**: Attempt to modify `score` or `initials` -> `PERMISSION_DENIED`.
12. **Leaderboard Wipe (`delete`)**: Attempt to delete any score document -> `PERMISSION_DENIED`.
