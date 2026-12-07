# API Reference — EthioConnect (Release 1)

Base URL (local dev): `http://localhost:4000/api`

All protected endpoints require `Authorization: Bearer <accessToken>`.
The refresh token is delivered as an `httpOnly` cookie named `refresh_token`,
scoped to `/api/auth`.

## Auth

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| POST | `/auth/register` | — | `{ email, fullName, username, password, acceptTerms }` | 201 `{ id, email, username }` |
| GET | `/auth/verify-email` | — | `?token=...` | 200 `{ message }` |
| POST | `/auth/resend-verification` | — | `{ email }` | 200 `{ message }` |
| POST | `/auth/login` | — | `{ identifier, password }` | 200 `{ accessToken, userId }` + cookie |
| POST | `/auth/refresh` | cookie | — | 200 `{ accessToken }` + new cookie |
| POST | `/auth/logout` | cookie | — | 200 `{ message }` |
| POST | `/auth/logout-all` | Bearer | — | 200 `{ message, count }` |
| POST | `/auth/forgot-password` | — | `{ email }` | 200 `{ message }` |
| POST | `/auth/reset-password` | — | `{ token, newPassword }` | 200 `{ message }` |
| POST | `/auth/change-password` | Bearer | `{ currentPassword, newPassword }` | 200 `{ message }` |

## Users

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| GET | `/users/:username` | — | — | 200 public profile |
| PATCH | `/users/me` | Bearer | `{ displayName?, bio?, location?, website?, language?, isPrivate? }` | 200 updated profile |
| POST | `/users/me/avatar` | Bearer | multipart `file` | 200 `{ profilePhotoUrl }` |
| POST | `/users/me/cover` | Bearer | multipart `file` | 200 `{ coverPhotoUrl }` |

## Posts

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| POST | `/posts` | Bearer + verified | `{ text?, hashtags?, mentions?, visibility?, media? }` | 201 post |
| PATCH | `/posts/:id` | Bearer + author | `{ text?, hashtags? }` | 200 post (within 15 min) |
| DELETE | `/posts/:id` | Bearer + author | — | 200 `{ message }` |
| POST | `/posts/:id/like` | Bearer | — | 200 `{ liked, likeCount }` |
| DELETE | `/posts/:id/like` | Bearer | — | 200 `{ liked, likeCount }` |
| POST | `/posts/:id/media` | Bearer + author | multipart `file` | 200 `{ id, url, kind, width, height, order }` |
| DELETE | `/posts/:id/media/:mediaId` | Bearer + author | — | 200 `{ removed }` |

## Comments

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| POST | `/posts/:id/comments` | Bearer + verified | `{ text, parentId? }` | 201 comment |
| GET | `/posts/:id/comments` | optional | `?cursor=&limit=` | 200 `{ items, nextCursor }` |
| DELETE | `/comments/:id` | Bearer + author or post owner | — | 200 `{ message }` |

## Follows

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| POST | `/follows/:username` | Bearer | — | 201 `{ status }` |
| DELETE | `/follows/:username` | Bearer | — | 200 `{ removed }` |
| GET | `/follows/requests/incoming` | Bearer | — | 200 `{ items }` |
| POST | `/follows/requests/:username/approve` | Bearer | — | 200 `{ message }` |
| POST | `/follows/requests/:username/decline` | Bearer | — | 200 `{ removed }` |
| GET | `/follows/:username/followers` | optional | `?cursor=&limit=` | 200 `{ items, nextCursor }` |
| GET | `/follows/:username/following` | optional | `?cursor=&limit=` | 200 `{ items, nextCursor }` |

## Feed

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| GET | `/feed` | Bearer | `?cursor=&limit=` | 200 `{ items, nextCursor }` |

## Blocks

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| GET | `/blocks` | Bearer | `?cursor=&limit=` | 200 `{ items, nextCursor }` |
| POST | `/blocks/:username` | Bearer | — | 200 `{ blocked, alreadyBlocked }` |
| DELETE | `/blocks/:username` | Bearer | — | 200 `{ blocked, removed }` |

## Reports

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| POST | `/reports` | Bearer | `{ targetType, targetId, reason, details? }` | 201 `{ id, message }` |
| GET | `/reports/me` | Bearer | `?cursor=&limit=` | 200 `{ items, nextCursor }` |

## Admin

| Method | Path | Auth | Body / Query | Response |
|--------|------|------|--------------|----------|
| GET | `/admin/ping` | Bearer + role | — | 200 `{ ok, role, userId }` |

Role: `PLATFORM_ADMIN` or `MODERATOR`.

## Health

| Method | Path | Auth | Response |
|--------|------|------|----------|
| GET | `/health` | — | 200 `{ status: "ok" }` |

## Errors

All errors return JSON in the shape:

```json
{ "error": { "message": "string", "status": 400 } }