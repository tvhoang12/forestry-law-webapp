# Module Documentation: API Key Management & Authentication (`api-key`)

## Overview

The `api-key` module provides a secure, developer-focused API Key management and authentication mechanism for the Forestry Law Web Application. It enforces strict prefix formatting, SHA-256 secure hash storage, priority execution middleware, database indexing, and comprehensive key lifecycle management (generation, listing, revocation, deletion, and usage auditing).

---

## Key Features & Specifications

1. **Strict Key Prefix Formatting**:
   - Every generated API key strictly starts with the prefix `flapikey-` (e.g., `flapikey-a453a41326b780d156fc4538bfb150244ac5671da780f626`).
   - Requests containing keys without the `flapikey-` prefix are immediately rejected with `401 Unauthorized`.

2. **Secure Hashing & Storage**:
   - Raw API keys are displayed **only once** upon creation.
   - The database (`ApiKeys` table) stores only the **SHA-256 hash** (`keyHash`) and public prefix (`keyPrefix`), ensuring zero plain-text leaks even in data breach scenarios.

3. **Priority Execution Middleware Order**:
   - Express middleware (`ApiKeyAuthMiddleware`) intercepts requests to protected endpoints (e.g., `/chatbot/*`) as the **very first step**.
   - Key validation executes **before** request body parsing, input validation pipes, or AI processing logic.

4. **Header Authentication**:
   - Keys can be passed via:
     - `Authorization: Bearer flapikey-...`
     - `X-API-Key: flapikey-...`

5. **Lifecycle & Usage Auditing**:
   - Keys support statuses: `active`, `revoked`, and `expired`.
   - Asynchronous request logging tracks usage in `ApiKeyLogs` without blocking HTTP response cycles.

---

## Directory & File Structure

```
src/
├── common/                               # Shared utilities and scripts across modules
│   ├── interfaces/
│   │   └── api-key.interface.ts          # ApiKeyRecord, ApiKeyValidationResult & Request interfaces
│   ├── utils/
│   │   └── api-key.util.ts               # Key generation, SHA-256 hashing, format validation & header extraction
│   ├── middleware/
│   │   └── api-key-auth.middleware.ts    # Priority Express middleware enforcing early auth check
│   └── guards/
│       └── api-key.guard.ts              # NestJS CanActivate guard for route-level authorization
└── Modules/
    └── api-key/                          # API Key Feature Module
        ├── dto/
        │   └── create-api-key.dto.ts     # DTO for key generation
        ├── entities/
        │   └── api-key.entity.ts         # ApiKey entity definition for Swagger & responses
        ├── api-key.service.ts            # Business logic, SQL table auto-init, cache & verification
        ├── api-key.controller.ts         # REST API endpoints for key management & audit logs
        ├── api-key.module.ts             # NestJS module definition
        └── README.md                     # Module documentation
```

---

## Database Schema (SQL Server)

### `ApiKeys` Table

| Column Name | Data Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `IDENTITY(1,1), PRIMARY KEY` | Unique API Key ID |
| `developerId` | `NVARCHAR(100)` | `NOT NULL` | Developer or client identifier |
| `name` | `NVARCHAR(200)` | `NOT NULL` | Descriptive label (e.g., "Production Key") |
| `keyPrefix` | `NVARCHAR(50)` | `NOT NULL` | Key prefix for display (e.g., `flapikey-a453a413`) |
| `keyHash` | `NVARCHAR(64)` | `NOT NULL, UNIQUE` | SHA-256 hex digest of full key |
| `status` | `NVARCHAR(20)` | `DEFAULT 'active'` | `'active'`, `'revoked'`, or `'expired'` |
| `expiresAt` | `DATETIME` | `NULL` | Optional expiration date |
| `lastUsedAt` | `DATETIME` | `NULL` | Timestamp of last successful usage |
| `createdAt` | `DATETIME` | `DEFAULT GETDATE()` | Key creation timestamp |
| `revokedAt` | `DATETIME` | `NULL` | Revocation timestamp |

### Indexes
- `IX_ApiKeys_keyHash` on `ApiKeys(keyHash)` for O(1) key verification.
- `IX_ApiKeys_developerId` on `ApiKeys(developerId)` for developer key listing.

### `ApiKeyLogs` Table

| Column Name | Data Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `IDENTITY(1,1), PRIMARY KEY` | Log entry ID |
| `keyId` | `INT` | `NOT NULL` | Associated API Key ID |
| `endpoint` | `NVARCHAR(255)` | `NOT NULL` | Target request endpoint |
| `ipAddress` | `NVARCHAR(50)` | `NULL` | Client IP address |
| `userAgent` | `NVARCHAR(255)` | `NULL` | Client User-Agent header |
| `statusCode` | `INT` | `NOT NULL` | HTTP Response Status Code |
| `timestamp` | `DATETIME` | `DEFAULT GETDATE()` | Log timestamp |

---

## API Endpoints Reference

### Key Management Endpoints (`/api-keys`)

#### 1. Generate API Key
- **`POST /api-keys/generate`**
- **Body**:
  ```json
  {
    "developerId": "dev_user_123",
    "name": "Chatbot Integration Key",
    "expiresAt": "2027-12-31T23:59:59.000Z"
  }
  ```
- **Response** (`201 Created`):
  ```json
  {
    "apiKey": "flapikey-9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a",
    "record": {
      "id": 1,
      "developerId": "dev_user_123",
      "name": "Chatbot Integration Key",
      "keyPrefix": "flapikey-9f8e7d6c",
      "status": "active",
      "expiresAt": "2027-12-31T23:59:59.000Z",
      "lastUsedAt": null,
      "createdAt": "2026-07-23T10:00:00.000Z",
      "revokedAt": null
    }
  }
  ```

#### 2. List Developer API Keys
- **`GET /api-keys/developer/:developerId`**
- **Response** (`200 OK`): List of keys associated with the developer (sensitive `keyHash` omitted).

#### 3. Revoke API Key
- **`POST /api-keys/:id/revoke`**
- **Response** (`200 OK`): Updated key object with `status: "revoked"`.

#### 4. Delete API Key
- **`DELETE /api-keys/:id`**
- **Response** (`200 OK`): Confirmation message.

#### 5. View Usage Logs
- **`GET /api-keys/logs?keyId=1`**
- **Response** (`200 OK`): Array of audit log entries.

---

## Error Handling & Error Responses

| Scenario | HTTP Status Code | Response Body Example |
| :--- | :--- | :--- |
| Missing API Key header | `401 Unauthorized` | `{"statusCode": 401, "error": "Unauthorized", "message": "API key is missing..."}` |
| Prefix does not start with `flapikey-` | `401 Unauthorized` | `{"statusCode": 401, "error": "Unauthorized", "message": "Invalid API key format..."}` |
| Unrecognized / invalid hash | `401 Unauthorized` | `{"statusCode": 401, "error": "Unauthorized", "message": "Invalid API Key provided."}` |
| Revoked API Key | `403 Forbidden` | `{"statusCode": 403, "error": "Forbidden", "message": "This API Key has been revoked."}` |
| Expired API Key | `403 Forbidden` | `{"statusCode": 403, "error": "Forbidden", "message": "This API Key has expired."}` |

---

## Usage Example (cURL)

### Call Protected Chatbot Endpoint with `X-API-Key`:
```bash
curl -X POST http://localhost:3000/chatbot/message \
  -H "Content-Type: application/json" \
  -H "X-API-Key: flapikey-9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a" \
  -d '{"message": "Bảo vệ rừng đặc dụng như thế nào?"}'
```

### Call Protected Chatbot Endpoint with `Authorization: Bearer`:
```bash
curl -X POST http://localhost:3000/chatbot/message \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer flapikey-9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a" \
  -d '{"message": "Bảo vệ rừng đặc dụng như thế nào?"}'
```
