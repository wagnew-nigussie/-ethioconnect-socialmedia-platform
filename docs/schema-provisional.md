# Schema — Provisional Fields

The `User`, `Session`, `EmailVerificationToken`, `PasswordResetToken`, `AuditLog`,
`Post`, `PostMedia`, `Follow`, `Like`, `Comment`, `Mention`, `Block`, and `Report`
models were derived from the SRS Pages 1–16. The remaining pages of the master
project document were not available when the schema was designed, so some fields
are **provisional** and should be confirmed against the full SRS.

## Provisional fields by model

### User
- `isPrivate Boolean @default(false)` — derived from "public, private, followers-only"
  in Scope 1.5; exact field name not in Pages 1–16.
- `defaultPostVisibility PostVisibility @default(PUBLIC)` — derived from FR-SOC-009
  "define a default visibility in their settings"; field name provisional.
- `deactivatedAt`, `deletionRequestedAt` — derived from FR-AUTH-012 and FR-AUTH-013.
- `failedLoginCount`, `lockedUntil` — derived from FR-AUTH-005.
- `language` — derived from FR-AUTH-010 (`English` or `Amharic`); stored as a 2-char
  code (`en`, `am`), not as an enum.

### Session
- `refreshTokenHash` — FR-AUTH-008 requires rotating refresh tokens; hashing at
  rest is a security choice, not a spec requirement.
- `userAgent`, `ipAddress` — not in FR-AUTH-008; added for audit and session listing.

### Post
- `visibility` uses enum `PostVisibility` — derived from FR-SOC-009.
- `hashtags String[]` — SRS requires up to 10 hashtags; array is a storage choice.
- `deletedAt` — FR-SOC-002 requires "delete anytime"; soft delete is a choice,
  not specified.
- `updatedAt` — used as the "edited" signal (`updatedAt > createdAt`); not named
  in FR-SOC-002.

### PostMedia
- `kind` supports `"image" | "video"` — video is deferred (F2), so the field is
  forward-looking.
- `width`, `height` — added for client layout; not in the SRS.

### Follow
- `status String @default("accepted")` — FR-SOC-003 requires pending requests for
  private accounts; `"accepted" | "pending"` is a choice, not an enum (string for
  simplicity).

### Comment
- `parentId` for one-level nesting — FR-SOC-005.
- `deletedAt` — soft delete like Post; not specified.

### Mention
- Separate table — FR-SOC-001 requires `@mentions` of existing users; table vs regex
  is a storage choice.

### Block
- Separate table — FR-SOC-012; not specified as a model.

### Report
- `targetType` + `targetId` polymorphic — FR-SOC-013 lists five target types
  (`post, comment, profile, message, media`); polymorphic is a choice.
- `status` — `"pending"` default; Phase G will add transitions.
- `postId`, `commentId` — denormalized for moderation queries; `targetId` remains
  canonical.

## Action items when the full SRS arrives
1. Confirm the exact `User` privacy field name (`isPrivate` vs `isPrivateAccount` etc.).
2. Confirm `defaultPostVisibility` field name and storage (enum vs string).
3. Confirm `Report.status` values.
4. Confirm whether `Block`/`Report` should be separate tables or a single
   `Interaction` table.
5. Confirm whether `Follow.status` should be a Postgres enum.
6. Confirm hashtag storage (array vs `Hashtag` table).