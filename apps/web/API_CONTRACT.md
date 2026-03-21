# Nexsphere API Contract

All endpoints are on the same origin in development (Vite proxy → `localhost:5000`).
In production set `VITE_API_BASE_URL` to the deployed API origin.

---

## Authentication

All protected endpoints require:
```
Authorization: Bearer <access_token>
```
Tokens are JWTs, expire in 1 hour. Obtain via `POST /sessions`.

---

## Endpoints

### `POST /sessions`
Bootstrap a session. Creates user + entitlement if first visit.

**Request**
```json
{
  "install_id": "string (uuid, persisted in localStorage)",
  "platform": "web | android | ios",
  "app_version": "string"
}
```

**Response 200**
```json
{
  "access_token": "string (JWT)",
  "user": {
    "id": "uuid",
    "install_id": "string",
    "revenuecat_app_user_id": "string",
    "status": "active | inactive",
    "locale": "string",
    "timezone": "string",
    "created_at": "ISO8601"
  },
  "entitlements": {
    "user_id": "uuid",
    "plan_id": "string",
    "status": "active | inactive | ...",
    "will_renew": "boolean",
    "expires_at": "ISO8601",
    "grace_until": "ISO8601 | null",
    "synced_at": "ISO8601",
    "rc_event_id": "string | null",
    "cap_override": "number | null"
  },
  "allowed_models": [
    {
      "id": "string",
      "label": "string",
      "supports_stream": "boolean",
      "tier": "string",
      "availability": "active | inactive"
    }
  ],
  "usage_state": {
    "estimated_cost_usd": "number",
    "usage_percent": "number (0–100)",
    "cap_state": "normal | soft_warning | downgraded | hard_stop",
    "reset_at": "ISO8601"
  }
}
```

---

### `GET /usage/me` 🔒
Current billing period usage.

**Response 200**
```json
{
  "estimated_cost_usd": "number",
  "usage_percent": "number",
  "cap_state": "normal | soft_warning | downgraded | hard_stop",
  "reset_at": "ISO8601"
}
```

**Cap states:**
| State | Threshold | Behaviour |
|-------|-----------|-----------|
| `normal` | < 60% | Full access |
| `soft_warning` | 60–85% | Warning shown |
| `downgraded` | 85–100% | Forced to fallback model |
| `hard_stop` | ≥ 100% | Chat blocked (403) |

---

### `GET /entitlements/me` 🔒
Active subscription entitlement.

**Response 200** — same shape as `entitlements` inside `POST /sessions`.

**Response 404** — `{ "code": "not_found", "message": "..." }`

---

### `POST /chat` 🔒
Send messages and stream the assistant response via SSE.

**Headers**
```
Idempotency-Key: <uuid>   (required, generated per send)
```

**Request**
```json
{
  "model_id": "string",
  "stream": true,
  "messages": [
    { "role": "user | assistant", "content": "string" }
  ],
  "conversation_id": "uuid (optional)"
}
```

**Response — `text/event-stream`**

Three event types in order:

```
event: delta
data: { "content": "string" }

event: usage
data: {
  "actual_cost_usd": number,
  "estimated_cost_usd": number,
  "model_id": "string"
}

event: done
data: { "request_id": "string" }
```

**Error responses (JSON, not SSE)**
| Code | HTTP | Meaning |
|------|------|---------|
| `hard_cap_reached` | 403 | Monthly budget exhausted |
| `duplicate_request` | 409 | Idempotency key already used |
| `invalid_request` | 400 | Bad payload |
| `unauthorized` | 401 | Bad/missing token |

---

## Error envelope (all non-2xx)
```json
{ "code": "string", "message": "string" }
```

---

## Cost notes
- NanoGPT bills in XNO; USD cost is always estimated from token counts × pricing snapshot
- `actual_cost_usd` in the SSE usage event == `estimated_cost_usd` for NanoGPT
- `usage_percent` in `GET /usage/me` reflects DB-stored costs (rounded to 6dp)

---

## Models (current)
| id | label | tier |
|----|-------|------|
| `nano-basic` | Nano Basic | default |
| `nano-plus` | Nano Plus | premium |

Model list is returned in `allowed_models` from `POST /sessions`.
When `cap_state === "downgraded"`, the API silently forces `nano-basic` regardless of requested model.
