# External RC Lookup API

## Implementation notes — 2026-09-22

Admin-only detail endpoint: `GET /api/usage/keys/:id` returns `key`, `months`, and `recent`. Monthly totals cover all recorded history for that API key; recent requests are limited to the latest 100 for that key. It returns 401 without an admin session and 404 for an unknown key. No key secret or hash is returned. The standalone UI is `/plan/:keyId` (API key identity, not catalog plan identity).

The gateway also checks the assigned active API plan and a monthly quota. The admin usage endpoint is `GET /api/usage` and returns `month`, `keys`, and `recent`; `recent` is limited to the latest 100 global requests. It is not a full per-key monthly report or a billing ledger.

For a particular site key, `GET /api/usage/keys/{id}/export.pdf` and `GET /api/usage/keys/{id}/export.xlsx` download the latest 100 request-history rows for that key. These endpoints require the admin session and are the same exports available as inline actions in the `/plan/{id}` Request history header.

New gateway requests record operational metadata in `api_usage_logs`: client IP, forwarded IP chain, user-agent, device category, accepted language, referer, host, and location status. The service does not infer exact geographic location from a private/local address, and no external IP geolocation service is configured. Existing records cannot be backfilled reliably.

Provider responses are cached even when verification fails after a charge. For example, a Way2API HTTP 422 response with `charged: true` is stored as the raw vehicle-cache response for the normal cache TTL, so repeated requests do not immediately create another paid provider call. The external response keeps the provider HTTP status and body.

Registration validation occurs before authentication quota consumption reaches the provider call. Standard plates require a two-letter state code, a two-digit numeric RTO code, a one-to-three-letter series, and a four-digit final number. Delhi also supports its alphanumeric zonal code format, so `DL3SDV7431` is accepted as `DL` + `3S` + `DV` + `7431`; `UP16AN593` and `UP1A5930` return HTTP 400 and are never sent to Way2API.

The gateway also checks the state/UT prefix against the supported Indian code list. It requires exactly two RTO digits for other states, and accepts Delhi's two-to-three-character alphanumeric zonal code. The alphabetical series remains one-to-three letters and the registration number remains exactly four digits. This is format validation; official issuance still requires a government registry lookup.

BH-series values matching `YYBH####A/AA` are also accepted. Diplomatic and vintage legacy formats are rejected because they require separate provider handling.

Known logging gaps: internal admin lookups are not recorded in `api_usage_logs`, and some failed external calls leave vehicle/status fields null. Do not infer that empty or incomplete usage rows prove no lookup occurred. Key-details routing and exports remain pending full verification; see PROJECT_PROFILE.md.

## Endpoint

```http
GET https://rcvd.xims.au/api/v1/external/rc/{registration_number}
```

Production endpoint: `https://rcvd.xims.au/api/v1/external/rc/{registration_number}`.
For local development, use `http://127.0.0.1:4173/api/v1/external/rc/{registration_number}`.

### API usage summary

`GET /api/v1/external/usage` (also available at `/api/external/usage`) returns the calling key's usage without consuming quota or creating a request-history row. Send the same `X-API-Key` or `Authorization: Bearer` header used for RC lookup. `usage.total_calls` is the monthly plan allowance, while `usage.total_top_up_calls` is the lifetime sum of credited top-up calls from the billing ledger. It also includes current-month used calls, monthly remaining calls, current top-up balance, and combined remaining calls. The secret key and key identity are not returned.

Local example: `http://127.0.0.1:4173/api/v1/external/usage`

```json
{
  "success": true,
  "period": "2026-09",
  "plan": { "id": 1, "name": "Default", "monthly_allowance": 1000 },
  "usage": {
    "total_calls": 1000,
    "total_top_up_calls": 100,
    "used_calls": 13,
    "monthly_remaining_calls": 987,
    "topup_calls": 100,
    "total_remaining_calls": 1087,
    "topup_used": 0
  }
}
```

## Authentication

Send an external API key in either format:

```http
X-API-Key: vdesk_your_key
```

or:

```http
Authorization: Bearer vdesk_your_key
```

External keys are separate from admin login credentials. Create one while authenticated as an admin:

```http
POST /api/external-keys
Content-Type: application/json

{"name":"Fleet Application","rateLimitPerMinute":60,"dailyLimit":1000,"expiresAt":"2027-12-31","allowedIps":"203.0.113.10,203.0.113.11"}
```

The raw key is returned once. Store it securely; it cannot be recovered later. Keys can be listed without the secret, updated, rotated by deactivation/new key creation, or deactivated by ID. Each key supports a per-minute limit, daily quota, optional expiry, and optional comma-separated IP allowlist.

## Example

```bash
curl -H "X-API-Key: vdesk_your_key" \
  https://rcvd.xims.au/api/v1/external/rc/UP16FA0981
```

The endpoint serves a valid cached MySQL response for up to 30 days, regardless of which configured provider originally saved that vehicle. On a cache miss it uses the configured provider, stores the response, and returns it. External requests are written to the audit log with the API client name and vehicle number.

Only provider responses with `charged: true` are valid cache entries. Older cached rows containing `charged: false` errors are ignored during lookup, so a stale `REQUEST_FAILED`/`backend_down` response cannot block a fresh provider retry. Cached charged errors preserve their original provider HTTP status, such as 422.

Automatic expiry refresh is controlled by the administrator settings `puccRefreshDays`, `insuranceRefreshDays`, and `registrationRefreshDays` (each default `7`). If a cached PUCC, insurance, or registration/fitness date is expired and the last sync is at least that document's configured number of days old, the next internal or external lookup bypasses the cache and refreshes through the provider. This is separate from the manual refresh cooldown.

Administrators can customize response text from the **Settings → Response messages** tab using a JSON object keyed by `message_code`. Overrides change only the returned `message` field; status codes, `charged`, retry, and cache behavior are unchanged.

The **Settings → API Provider** tab controls the default provider for authenticated internal vehicle searches and the queued external gateway. It supports Way2API and LorryInfo; an explicit `provider` value in an internal lookup request takes precedence. Provider credentials entered in Settings are stored server-side and are not returned by the settings API. Way2API RC requests use `POST /api/v1/rc/verify` by default, with `Authorization: Bearer <API_KEY>` and `{ "rc_number": "..." }`; the optional `reset` field is not sent. Administrators can switch to `/api/v1/rc/lite` through the `way2apiRcEndpoint` setting in the protected application settings. Both endpoints use the same normalized application response and cache format. For local/provider testing, `DEFAULT_PROVIDER=lorryinfo` in `.env` overrides the database default. `LORRYINFO_BASE_URL` configures the LorryInfo API base URL. Cache reads and single-flight locks are provider-specific, so a Way2API cache row is not returned while LorryInfo is active.

Eko EPS is also supported as provider `eko`. Configure `EKO_BASE_URL` (UAT: `https://staging.eko.in/ekoapi/v3`, production: `https://api.eko.in/ekoicici/v3`), `EKO_DEVELOPER_KEY`, `EKO_ACCESS_KEY`, `EKO_INITIATOR_ID`, and optionally `EKO_CONTENT_TYPE` (defaults to `application/json`). Each request uses `POST /tools/kyc/vehicle-rc` with `developer_key`, `secret-key`, `secret-key-timestamp`, and JSON content type headers. The `access_key` is not sent as a header: it is first Base64-encoded as UTF-8 text, then used as the HMAC-SHA256 key for the current millisecond timestamp; the HMAC output is Base64-encoded into `secret-key`. Therefore `secret-key` and `secret-key-timestamp` must not be saved as static settings; they are generated freshly for every request. The JSON body sends only the documented `initiator_id`, optional client reference, and `vehicle_number`. Eko responses are normalized into the application response envelope and cached under provider `eko` only after a successful response. Provider activation and the default provider are managed separately in Settings; the server rejects an inactive provider as the default.

Way2API failures are classified using the response `charged` flag and `message_code`, never HTTP status alone. Only explicitly non-charged transient failures (`charged: false` with `REQUEST_FAILED`, `PROVIDER_UNAVAILABLE`, or `INTERNAL_ERROR`, including HTTP 500/503) are retried up to two additional times. Charged failures are never retried automatically, even when their HTTP status is 500 or 503. `VERIFICATION_FAILED`, `NO_RECORD_FOUND`, and `SOURCE_UNAVAILABLE` are charged provider outcomes and are cached so repeated requests do not create another paid call. Invalid input, authentication, quota, and other permanent errors are not retried. A final non-charged transient failure is not cached as vehicle data, so a later request can try the provider again.

Cache misses are processed through the external lookup queue when `REDIS_URL` is configured. Redis/BullMQ applies a maximum of five provider jobs per minute, joins concurrent requests for the same normalized RC into one provider call, bounds waiting work, and returns `202` with `message_code: LOOKUP_QUEUED` and a job ID when the synchronous wait budget expires. Queue overload returns non-charged `503` with `message_code: QUEUE_FULL`. Without Redis, local development uses a bounded in-process single-flight fallback; it is not suitable for multiple production instances. A `202` means the provider response is still processing, not that the provider returned a failed result.

Every successful external RC response also includes the same `usage` object as `/api/v1/external/usage`. It is calculated after the current request is recorded, so the caller immediately sees updated `used_calls`, `monthly_remaining_calls`, `topup_calls`, `total_remaining_calls`, and `topup_used` values.

## Common errors

- `401` — missing or invalid API key
- `400` — invalid registration number
- `403` — the key is expired or the caller IP is not allowlisted
- `429` — per-minute rate limit or daily quota exceeded
- `500` — provider configuration or server error

Never expose an external API key in frontend JavaScript or public repositories. Put the API behind HTTPS in production, keep it server-to-server, and use a separate key per consuming application so access can be revoked independently. The API is cache-first: a valid cached record is returned without a paid provider call until the cache TTL expires.
Newly completed gateway requests finalize their `api_usage_logs` row with the registration number, source, HTTP status, and cache-hit flag. Older incomplete rows may remain NULL because the missing metadata cannot be inferred after the fact.
Internal vehicle searches use the selected provider's cache first. If the selected provider has no fresh usable record and the request is not a forced refresh, the application may return a fresh successful record cached from another provider. The response marks this with `_cache.fallback: true`, includes the actual cached `provider`, and includes the requested provider separately. A forced refresh always attempts the selected provider.
The browser refreshes the database-selected default provider after authentication before a search is submitted.
