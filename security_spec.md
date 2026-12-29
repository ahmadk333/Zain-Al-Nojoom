# Al Nojoom Security Specification

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document (`profile`, `trucks`, `drivers`, `containers`, `places`, `trips`) lives under `/users/{userId}/...` and is readable/writable **only** when `request.auth != null && request.auth.uid == userId` and `ownerId == request.auth.uid`.
2. **PII Isolation**: Driver personal details (Iqama/ID, phone, license number, expiry dates) and user profile email/phone are strictly inaccessible to any other authenticated or unauthenticated user.
3. **Path Variable Hardening**: Every single-document `get`, `create`, `update`, and `delete` checks `isValidId(docId)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars).
4. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` cannot be modified after creation.
5. **Bounded Strings & Strict Keys**: Every string field enforces `.size()` upper limits; `create` enforces `hasAll` + `hasOnly`; `update` validates the complete incoming document via `isValid[Entity]()` plus `affectedKeys().hasOnly(...)`.
6. **Status Enum Integrity**: Truck, driver, and trip statuses are strictly restricted to their defined allowlists.

## 2. Adversarial Test Matrix (Expected `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/u1/trips/r1`.
2. Cross-user read: `u2` reading `/users/u1/drivers/d1`.
3. Cross-user list: `u2` listing `/users/u1/trucks`.
4. Identity spoofing: `u1` creating a trip with `ownerId: "u2"`.
5. Shadow field injection: `u1` adding `isAdmin: true` to `/users/u1/profile/info`.
6. Invalid path ID: `u1` writing `/users/u1/trucks/bad$id!with/junk`.
7. Oversized string DoS: `u1` creating a truck with a 5,000-character `notes` field.
8. Invalid status enum: `u1` creating a trip with `status: "Arbitrary"`.
9. Immutable field tampering: `u1` changing `createdAt` or `ownerId` on an existing trip.
10. Profile timestamp spoofing: `u1` creating a profile with client-forged `updatedAt`.
11. Type confusion: `u1` writing `plate: 12345` instead of string.
12. Unscoped collection write: `u1` writing to `/random/doc`.
