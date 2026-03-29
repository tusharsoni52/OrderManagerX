# OrderManagerX — API Reference

**Base URL:** `http://localhost:5001`  
**Content-Type:** `application/json` (all requests and responses)  
**Authentication:** All endpoints except `/api/auth/login` and `/api/auth/register` require:
```
Authorization: Bearer <jwt_token>
```

---

## Table of Contents

1. [Authentication](#1-authentication)
   - [POST /api/auth/register](#post-apiauthregister)
   - [POST /api/auth/login](#post-apiauthlogin)
2. [File Upload](#2-file-upload)
   - [POST /api/upload](#post-apiupload)
3. [Order Book](#3-order-book)
   - [GET /api/orderbook](#get-apiorderbook)
   - [GET /api/orderbook/stats](#get-apiorderbookstats)
   - [GET /api/orderbook/summary](#get-apiorderbooksummary)
   - [PUT /api/orderbook/:orderNumber/status](#put-apiorderbookordernumberstatus)
   - [PUT /api/orderbook/:orderNumber/address](#put-apiorderbookordernumberaddress)
4. [Audit Trail](#4-audit-trail)
   - [GET /api/audit](#get-apiaudit)
5. [Health Check](#5-health-check)
   - [GET /api/health](#get-apihealth)
6. [Error Responses](#6-error-responses)

---

## 1. Authentication

### `POST /api/auth/register`

Register a new user account.

**Auth required:** No

#### Request body

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | Yes | Full display name |
| `email` | string | Yes | Unique email address |
| `password` | string | Yes | Min 6 characters |

```json
{
  "name": "Jane Smith",
  "email": "jane@example.com",
  "password": "securepassword"
}
```

> **Note:** `username` is derived automatically from the email prefix (e.g. `jane@example.com` → `jane`).

#### Success response — `201 Created`

```json
{
  "message": "User registered successfully",
  "userId": 2
}
```

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `400` | Missing or invalid fields | `{ "error": "..." }` |
| `409` | Email already registered | `{ "error": "Email already registered" }` |
| `500` | Server error | `{ "error": "Registration failed" }` |

---

### `POST /api/auth/login`

Authenticate with username and password. Returns a JWT token.

**Auth required:** No

#### Request body

| Field | Type | Required | Description |
|---|---|---|---|
| `username` | string | Yes | Username (not email) |
| `password` | string | Yes | Account password |

```json
{
  "username": "admin",
  "password": "admin"
}
```

#### Success response — `200 OK`

```json
{
  "message": "Login successful",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "username": "admin",
    "name": "Administrator",
    "email": "admin@ordermanagerx.com"
  }
}
```

The `token` must be included in the `Authorization: Bearer <token>` header for all subsequent requests. It expires after **24 hours**.

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `400` | Missing fields | `{ "error": "..." }` |
| `401` | Wrong username or password | `{ "error": "Invalid credentials" }` |
| `500` | Server error | `{ "error": "Login failed" }` |

---

## 2. File Upload

### `POST /api/upload`

Upload an Excel or CSV file and upsert all rows into the `order_book` table. Rows are matched by `order_number` — new rows are inserted, existing rows are updated. The entire import is wrapped in a single database transaction; if any row fails, the whole import is rolled back.

**Auth required:** Yes  
**Content-Type:** `multipart/form-data`

#### Request

| Field | Type | Required | Description |
|---|---|---|---|
| `file` | file | Yes | `.xlsx`, `.xls`, or `.csv` file, max **10 MB** |

#### Expected file columns

| Column name | Maps to |
|---|---|
| `Order Number` | `order_number` (upsert key — must be numeric) |
| `Product ID` | `product_id` |
| `Product Type` | `product_type` |
| `Quantity` | `quantity` |
| `Status` | `status` |
| `Delivery Address` | `delivery_address` |
| `Expected Delivery Date` | `expected_delivery_date` |
| `Tracking Number` | `tracking_number` |

Rows missing `Order Number` are silently skipped.

#### Success response — `200 OK`

```json
{
  "message": "File processed successfully. 800 inserted, 205 updated.",
  "inserted": 800,
  "updated": 205,
  "skipped": 0,
  "total": 1005,
  "rows": [
    {
      "Order Number": 10001,
      "Product ID": "PRD-001",
      "Product Type": "Electronics",
      "Quantity": 5,
      "Status": "Hold",
      "Delivery Address": "Tower A, 42 Baker St, London, England, UK, NW1 6XE",
      "Expected Delivery Date": "2026-04-15",
      "Tracking Number": "",
      "_action": "Inserted"
    }
  ]
}
```

Each row in `rows` has `_action: "Inserted"` or `_action: "Updated"`.

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `400` | No file attached | `{ "error": "Invalid File" }` |
| `400` | Wrong file type | `{ "error": "Unsupported File. Only Excel (.xlsx, .xls) and CSV (.csv) files are allowed." }` |
| `400` | File exceeds 10 MB | `{ "error": "File too large. Maximum allowed size is 10 MB." }` |
| `400` | File cannot be parsed | `{ "error": "Invalid File: could not parse the uploaded file." }` |
| `400` | File is empty | `{ "error": "Invalid File: the file appears to be empty." }` |
| `401` | Missing / invalid token | `{ "error": "Access denied. No token provided." }` |
| `500` | DB transaction failed | `{ "error": "Failed to save records to the database." }` |

---

## 3. Order Book

### `GET /api/orderbook`

Return a paginated, searchable list of orders.

**Auth required:** Yes

#### Query parameters

| Parameter | Type | Default | Description |
|---|---|---|---|
| `search` | string | `""` | Free-text search across `order_number`, `product_id`, `product_type`, `status`, `delivery_address`, `tracking_number` |
| `status` | string | `""` | Exact status filter (case-insensitive). E.g. `hold`, `Shipped` |
| `page` | integer | `1` | Page number (1-based) |
| `limit` | integer | `20` | Rows per page (min 1, max 100) |

#### Example request

```
GET /api/orderbook?search=PRD-001&status=hold&page=1&limit=20
Authorization: Bearer <token>
```

#### Success response — `200 OK`

```json
{
  "data": [
    {
      "order_number": 10045,
      "product_id": "PRD-001",
      "product_type": "Electronics",
      "quantity": 3,
      "status": "Hold",
      "delivery_address": "Tower A, 42 Baker St, London, England, UK, NW1 6XE",
      "expected_delivery_date": "2026-04-15",
      "tracking_number": "",
      "created_at": "2026-03-20T10:00:00.000Z",
      "updated_at": "2026-03-20T10:00:00.000Z"
    }
  ],
  "total": 142,
  "page": 1,
  "limit": 20,
  "totalPages": 8
}
```

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `401` | Missing / invalid token | `{ "error": "Access denied. No token provided." }` |
| `500` | Server error | `{ "error": "Failed to fetch order book data" }` |

---

### `GET /api/orderbook/stats`

Return total order count and a breakdown of counts per status.

**Auth required:** Yes

#### Example request

```
GET /api/orderbook/stats
Authorization: Bearer <token>
```

#### Success response — `200 OK`

```json
{
  "byStatus": [
    { "status": "Shipped",   "count": 163 },
    { "status": "Hold",      "count": 412 },
    { "status": "Released",  "count": 289 },
    { "status": "Confirmed", "count": 97  },
    { "status": "Cancelled", "count": 44  }
  ],
  "total": 1005
}
```

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `401` | Missing / invalid token | `{ "error": "Access denied. No token provided." }` |
| `500` | Server error | `{ "error": "Failed to fetch stats" }` |

---

### `GET /api/orderbook/summary`

Return total quantity of product units grouped by `product_type` × `status`. Used by the Inventory Summary tab.

**Auth required:** Yes

#### Example request

```
GET /api/orderbook/summary
Authorization: Bearer <token>
```

#### Success response — `200 OK`

```json
{
  "rows": [
    { "product_type": "Electronics", "status": "Hold",      "total_qty": 1240, "order_count": 98  },
    { "product_type": "Electronics", "status": "Shipped",   "total_qty": 870,  "order_count": 63  },
    { "product_type": "Furniture",   "status": "Confirmed", "total_qty": 305,  "order_count": 41  }
  ],
  "statuses": ["Cancelled", "Confirmed", "Hold", "Released", "Shipped"]
}
```

`statuses` contains the distinct statuses present in the data, sorted alphabetically — use this to build pivot table column headers.

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `401` | Missing / invalid token | `{ "error": "Access denied. No token provided." }` |
| `500` | Server error | `{ "error": "Failed to fetch inventory summary." }` |

---

### `PUT /api/orderbook/:orderNumber/status`

Update the status of a single order, enforcing the allowed transition rules. When transitioning to `Shipped`, a tracking number is mandatory and is saved to the order.

**Auth required:** Yes

#### Path parameters

| Parameter | Type | Description |
|---|---|---|
| `orderNumber` | integer | The order number to update |

#### Request body

| Field | Type | Required | Description |
|---|---|---|---|
| `status` | string | Yes | The new status value |
| `tracking_number` | string | Required if `status` is `"Shipped"` | Carrier tracking reference |

```json
{
  "status": "Shipped",
  "tracking_number": "1Z999AA10123456784"
}
```

#### Allowed transitions

| From | To (allowed values) |
|---|---|
| `Hold` | `Released`, `Cancelled` |
| `Released` | `Confirmed`, `Cancelled` |
| `Confirmed` | `Shipped` |
| `Shipped` | *(locked)* |
| `Cancelled` | *(locked)* |

#### Success response — `200 OK`

```json
{
  "success": true,
  "orderNumber": 10045,
  "originalStatus": "Confirmed",
  "newStatus": "Shipped"
}
```

A record is automatically appended to `audit_trail` with `change_type: "status"`.

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `400` | Invalid order number | `{ "error": "Invalid order number." }` |
| `400` | Missing `status` field | `{ "error": "New status is required." }` |
| `400` | Current status is locked | `{ "error": "Status 'Shipped' cannot be modified." }` |
| `400` | Transition not allowed | `{ "error": "Cannot transition from 'Hold' to 'Confirmed'. Allowed: Released, Cancelled." }` |
| `400` | Transitioning to Shipped without tracking number | `{ "error": "Tracking number is required when marking an order as Shipped." }` |
| `401` | Missing / invalid token | `{ "error": "Access denied. No token provided." }` |
| `404` | Order not found | `{ "error": "Order not found." }` |
| `500` | Server error | `{ "error": "Failed to update status." }` |

---

### `PUT /api/orderbook/:orderNumber/address`

Update the delivery address of an order. Only permitted for orders with status **Hold**.

**Auth required:** Yes

#### Path parameters

| Parameter | Type | Description |
|---|---|---|
| `orderNumber` | integer | The order number to update |

#### Request body

| Field | Type | Required | Description |
|---|---|---|---|
| `delivery_address` | string | Yes | Full delivery address string |

```json
{
  "delivery_address": "Tower B, 15 Victoria Road, Manchester, England, UK, M1 2AB"
}
```

#### Success response — `200 OK`

```json
{
  "success": true,
  "orderNumber": 10045,
  "originalAddress": "Tower A, 42 Baker St, London, England, UK, NW1 6XE",
  "newAddress": "Tower B, 15 Victoria Road, Manchester, England, UK, M1 2AB"
}
```

A record is automatically appended to `audit_trail` with `change_type: "address"`.

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `400` | Invalid order number | `{ "error": "Invalid order number." }` |
| `400` | Empty address | `{ "error": "Delivery address cannot be empty." }` |
| `400` | Order is not on Hold | `{ "error": "Delivery address can only be changed for orders on Hold." }` |
| `400` | Address unchanged | `{ "error": "New address is the same as the current address." }` |
| `401` | Missing / invalid token | `{ "error": "Access denied. No token provided." }` |
| `404` | Order not found | `{ "error": "Order not found." }` |
| `500` | Server error | `{ "error": "Failed to update delivery address." }` |

---

## 4. Audit Trail

### `GET /api/audit`

Return a paginated, searchable list of all audit trail records (status changes and address updates), ordered most-recent first.

**Auth required:** Yes

#### Query parameters

| Parameter | Type | Default | Description |
|---|---|---|---|
| `search` | string | `""` | Filter by `order_number`, `username`, or user `name` |
| `page` | integer | `1` | Page number (1-based) |
| `limit` | integer | `20` | Rows per page (min 1, max 100) |

#### Example request

```
GET /api/audit?search=10045&page=1&limit=20
Authorization: Bearer <token>
```

#### Success response — `200 OK`

```json
{
  "data": [
    {
      "id": 17,
      "order_number": 10045,
      "username": "admin",
      "name": "Administrator",
      "change_type": "status",
      "original_value": "Confirmed",
      "new_value": "Shipped",
      "changed_at": "2026-03-27T14:32:10.000Z"
    },
    {
      "id": 12,
      "order_number": 10045,
      "username": "admin",
      "name": "Administrator",
      "change_type": "address",
      "original_value": "Tower A, 42 Baker St, London, England, UK, NW1 6XE",
      "new_value": "Tower B, 15 Victoria Road, Manchester, England, UK, M1 2AB",
      "changed_at": "2026-03-25T09:15:44.000Z"
    }
  ],
  "total": 2,
  "page": 1,
  "limit": 20,
  "totalPages": 1
}
```

`change_type` is always either `"status"` or `"address"`.

#### Error responses

| Status | Condition | Body |
|---|---|---|
| `401` | Missing / invalid token | `{ "error": "Access denied. No token provided." }` |
| `500` | Server error | `{ "error": "Failed to fetch audit trail." }` |

---

## 5. Health Check

### `GET /api/health`

Liveness probe — confirms the API process is running.

**Auth required:** No

#### Success response — `200 OK`

```json
{
  "status": "OK",
  "message": "OrderManagerX API is running"
}
```

---

## 6. Error Responses

### Common error shape

All error responses follow the same JSON structure:

```json
{
  "error": "Human-readable error message."
}
```

### HTTP status codes used

| Code | Meaning |
|---|---|
| `200` | Success |
| `201` | Resource created |
| `400` | Bad request — validation failure or business rule violation |
| `401` | Unauthorised — missing or invalid JWT |
| `404` | Resource not found |
| `409` | Conflict — e.g. duplicate email on registration |
| `500` | Internal server error |

### Authentication errors

If the `Authorization` header is missing or the token is invalid/expired, all protected endpoints return:

```json
HTTP/1.1 401 Unauthorized

{
  "error": "Access denied. No token provided."
}
```

or

```json
HTTP/1.1 401 Unauthorized

{
  "error": "Invalid token."
}
```
