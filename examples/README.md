# Example API requests

`curl` requests for the main routes. Run them in Bash or Zsh, from the root of the repository, with the API running on port 3000.

Successful responses look like `{ "success": true, "data": { ... } }`. Copy the tokens and IDs that you need from `data` into the variables below.

```bash
export API=http://localhost:3000/api/v1
```

## Which account do you need?

| Account | Can do | How to get it |
|---|---|---|
| Standard user | Auth, its own profile, list users, its own files and notifications | Register, as below |
| Admin | Everything on this page | Set `DATABASE_URL`, then run `npm run db:generate && npm run db:migrate && npm run db:seed` |

The in-memory mode has no admin account, so requests marked **admin** return `403` there.

## Register, log in and refresh

```bash
curl -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d '{"email":"a@example.com","name":"A","password":"password123"}'

curl -X POST "$API/auth/login" -H 'content-type: application/json' \
  -d '{"email":"a@example.com","password":"password123"}'
```

For the seeded admin, log in with the values of `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` that you used for the seed.

```bash
export TOKEN='<accessToken>'
export REFRESH='<refreshToken>'
export USER_ID='<user.id>'
```

The access token lasts 15 minutes by default. Get a new pair with:

```bash
curl -X POST "$API/auth/refresh" -H 'content-type: application/json' \
  -d "{\"refreshToken\":\"$REFRESH\"}"
```

Each refresh token works once. Save the new one: using an old one again revokes the whole session.

```bash
curl -X POST "$API/auth/logout" -H 'content-type: application/json' \
  -d "{\"refreshToken\":\"$REFRESH\"}"
```

## Users

```bash
# List, search and sort
curl "$API/users?page=1&limit=20&q=a&sortBy=name&sortOrder=asc" -H "authorization: Bearer $TOKEN"

# Get one user
curl "$API/users/$USER_ID" -H "authorization: Bearer $TOKEN"

# Change your own name (admin: any user)
curl -X PATCH "$API/users/$USER_ID" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"name":"New name"}'

# Create a user (admin). "role" is optional
curl -X POST "$API/users" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -H 'Idempotency-Key: create-user-b-1' \
  -d '{"email":"b@example.com","name":"B","password":"password123","role":"user"}'

# Add a role to a user (admin)
curl -X POST "$API/users/<user-id>/roles" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"role":"admin"}'

# Delete a user (admin)
curl -X DELETE "$API/users/<user-id>" -H "authorization: Bearer $TOKEN"
```

## Roles (admin)

```bash
curl "$API/roles" -H "authorization: Bearer $TOKEN"
curl "$API/roles/permissions" -H "authorization: Bearer $TOKEN"

curl -X POST "$API/roles" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"name":"support","description":"Support team","permissions":["users:read"]}'

# Replaces the full list of permissions
curl -X PATCH "$API/roles/<role-id>" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"permissions":["users:read","audit:read"]}'

# The built-in roles "admin" and "user" can't be deleted
curl -X DELETE "$API/roles/<role-id>" -H "authorization: Bearer $TOKEN"
```

A user gets the new permissions at the next login or refresh.

## Files

The form field must be called `file`. The limit is 5 MB by default.

```bash
curl -X POST "$API/files" -H "authorization: Bearer $TOKEN" -F 'file=@README.md'
curl "$API/files" -H "authorization: Bearer $TOKEN"
curl "$API/files/<file-id>" -H "authorization: Bearer $TOKEN"
curl "$API/files/<file-id>/download" -H "authorization: Bearer $TOKEN" -o downloaded.md
curl -X DELETE "$API/files/<file-id>" -H "authorization: Bearer $TOKEN"
```

## Notifications

```bash
# Send one to a user (admin)
curl -X POST "$API/notifications" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d "{\"userId\":\"$USER_ID\",\"title\":\"Hello\",\"body\":\"First notification\"}"

# List your own
curl "$API/notifications" -H "authorization: Bearer $TOKEN"

# Mark your own as read
curl -X PATCH "$API/notifications/<notification-id>/read" -H "authorization: Bearer $TOKEN"
```

## Common errors

| Status | Meaning |
|---|---|
| `400`, `422` | The request data is not valid. See `errors` in the response |
| `401` | The token is missing or has expired |
| `403` | Your account does not have the permission |
| `409` | The email or role already exists, or the `Idempotency-Key` was used with other data |
| `429` | Too many requests. Wait and try again |

The full API reference is at <http://localhost:3000/api/docs>.
