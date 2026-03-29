# OrderManagerX

A lightweight, browser-based order management tool that lets operations teams import bulk order data from Excel/CSV files, track and update order statuses through a defined workflow, edit delivery addresses, and maintain a full audit trail of every change made.

---

## Table of Contents

1. [Application Overview](#1-application-overview)
2. [Tech Stack](#2-tech-stack)
3. [Prerequisites](#3-prerequisites)
4. [Local Setup](#4-local-setup)
5. [Environment Variables](#5-environment-variables)
6. [Available Scripts](#6-available-scripts)
7. [Application Workflows](#7-application-workflows)
8. [Status Transition Rules](#8-status-transition-rules)
9. [API Reference](#9-api-reference)
10. [Database Schema](#10-database-schema)
11. [Architecturally Significant Requirements (ASRs)](#11-architecturally-significant-requirements-asrs)
12. [Non-Functional Requirements (NFRs)](#12-non-functional-requirements-nfrs)
13. [Project Structure](#13-project-structure)
14. [Deployment Guide](#14-deployment-guide)

---

## 1. Application Overview

OrderManagerX is a full-stack single-page application built for internal operations teams.

### Core Capabilities

| Feature | Description |
|---|---|
| **Secure Login** | Username and password authentication with JWT tokens (24-hour expiry) |
| **Import Data** | Upload `.xlsx`, `.xls`, or `.csv` order files (max 10 MB); rows are upserted — new orders are inserted, existing ones are updated |
| **Dashboard** | Paginated, searchable, filterable view of all imported orders with live stats by status |
| **Status Management** | Update order status through a strictly controlled workflow (see [Status Transition Rules](#8-status-transition-rules)) |
| **Address Editing** | Modify delivery addresses for orders that are on Hold, using a structured 6-field form |
| **Activity Log** | Immutable, paginated audit trail of every status change and address update, including who made the change and when |

---

## 2. Tech Stack

### Backend
| Technology | Version | Purpose |
|---|---|---|
| Node.js | ≥ 18 | Runtime |
| Express | 4.x | HTTP framework |
| SQLite3 | 5.x | Embedded relational database |
| bcryptjs | 2.x | Password hashing |
| jsonwebtoken | 9.x | JWT authentication |
| multer | 2.x | File upload handling |
| xlsx | 0.18.x | Excel/CSV parsing |
| dotenv | 16.x | Environment variable management |
| nodemon | 3.x | Dev auto-restart |

### Frontend
| Technology | Version | Purpose |
|---|---|---|
| React | 19.x | UI framework |
| Vite | 7.x | Build tool and dev server |
| React Router DOM | 7.x | Client-side routing |
| Axios | 1.x | HTTP client with JWT interceptor |

---

## 3. Prerequisites

### Required
- **Node.js** v18 or higher — [nodejs.org](https://nodejs.org)
- **npm** v9 or higher (bundled with Node.js)

### Verify your installation
```bash
node --version   # should print v18.x.x or higher
npm --version    # should print 9.x.x or higher
```

### Optional (for development)
- **VS Code** — recommended editor
- **Postman** or **Thunder Client** — for testing API endpoints manually
- A PlantUML or Mermaid renderer for viewing included diagrams

---

## 4. Local Setup

### Step 1 — Clone the repository
```bash
git clone <repository-url>
cd OrderManagerX
```

### Step 2 — Install backend dependencies
```bash
cd backend
npm install
```

### Step 3 — Create the backend environment file
```bash
# Inside the backend/ directory, create a .env file:
cp .env.example .env
# Then edit .env and set your own JWT_SECRET value
```

### Step 4 — Seed the database (creates admin user)
```bash
npm run seed
# Default credentials: username=admin  password=admin
```

### Step 5 — Start the backend server
```bash
npm run dev        # development (auto-restarts on changes)
# or
npm start          # production
```
Backend runs on **http://localhost:5001**

### Step 6 — Install frontend dependencies (new terminal)
```bash
cd ../frontend
npm install
```

### Step 7 — Start the frontend dev server
```bash
npm run dev
```
Frontend runs on **http://localhost:5174**

### Step 8 — Open the application
Visit **http://localhost:5174** in your browser and log in with `admin` / `admin`.

---

## 5. Environment Variables

File location: `backend/.env`

| Variable | Required | Default | Description |
|---|---|---|---|
| `JWT_SECRET` | Yes | — | Secret key used to sign JWT tokens. Use a long random string in production. |
| `PORT` | No | `5001` | Port the Express server listens on |
| `DB_PATH` | No | `./database.sqlite` | Path to the SQLite database file |

> ⚠️ Never commit `.env` to source control. Add it to `.gitignore`.

---

## 6. Available Scripts

### Backend (`/backend`)
| Command | Description |
|---|---|
| `npm run dev` | Start server with nodemon (auto-restart on file changes) |
| `npm start` | Start server without auto-restart |
| `npm run seed` | Create the admin user in the database |

### Frontend (`/frontend`)
| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server with hot-module replacement |
| `npm run build` | Compile and bundle for production |
| `npm run preview` | Preview the production build locally |

---

## 7. Application Workflows

### Login
1. User enters username and password
2. Invalid credentials show an error with shake animation
3. On success, a JWT token is stored in `localStorage` and the user is redirected to the Import Data screen

### Import Data
1. Select or drag-drop an Excel (`.xlsx`, `.xls`) or CSV (`.csv`) file up to 10 MB
2. Client-side validation rejects unsupported formats or oversized files before upload
3. On upload, all rows are **upserted** by `order_number` — new rows are inserted, existing rows are updated
4. A results table shows each row with an **Inserted** or **Updated** badge

### Dashboard
- View all orders with a stats bar showing counts per status
- Search across order number, product ID, product type, status, address, and tracking number
- Filter by status using pill buttons
- Update order status via an inline dropdown (only valid transitions shown)
- Edit delivery addresses for **Hold** orders via a structured modal form

### Activity Log
- Full paginated history of all status changes and address updates
- Each record shows: change type, from value, to value, who made the change, and when
- Searchable by order number or username

---

## 8. Status Transition Rules

| Current Status | Allowed Transitions |
|---|---|
| **Hold** | Released, Cancelled |
| **Released** | Confirmed, Cancelled |
| **Confirmed** | Shipped |
| **Shipped** | *(locked — no changes)* |

| **Cancelled** | *(locked — no changes)* |

> Address editing is only permitted for orders with status **Hold**.

---

## 9. API Reference

All endpoints except `/api/auth/login` and `/api/auth/register` require a `Authorization: Bearer <token>` header.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/login` | Authenticate user, returns JWT |
| `POST` | `/api/auth/register` | Register a new user |
| `POST` | `/api/upload` | Upload and import an Excel/CSV order file |
| `GET` | `/api/orderbook` | List orders (search, status filter, pagination) |
| `GET` | `/api/orderbook/stats` | Count of orders grouped by status |
| `PUT` | `/api/orderbook/:orderNumber/status` | Update an order's status |
| `PUT` | `/api/orderbook/:orderNumber/address` | Update delivery address (Hold orders only) |
| `GET` | `/api/audit` | List audit trail records (search, pagination) |
| `GET` | `/api/health` | Health check |

---

## 10. Database Schema

```
users
├── id            INTEGER PK
├── username      TEXT UNIQUE NOT NULL
├── name          TEXT NOT NULL
├── email         TEXT UNIQUE NOT NULL
├── password      TEXT NOT NULL (bcrypt hash)
└── created_at    DATETIME

order_book
├── id                      INTEGER PK
├── order_number            INTEGER UNIQUE NOT NULL
├── product_id              TEXT NOT NULL
├── product_type            TEXT
├── quantity                INTEGER
├── status                  TEXT
├── delivery_address        TEXT
├── expected_delivery_date  TEXT
├── tracking_number         TEXT
├── created_at              DATETIME
└── updated_at              DATETIME

audit_trail
├── id              INTEGER PK
├── order_number    INTEGER FK → order_book
├── user_id         INTEGER FK → users
├── change_type     TEXT  ('status' | 'address')
├── original_value  TEXT
├── new_value       TEXT
└── changed_at      DATETIME
```

---

## 11. Architecturally Significant Requirements (ASRs)

These are the decisions that most constrain the system design and are costly to reverse.

### ASR-1 — Embedded database (SQLite)
**Decision:** Use SQLite rather than a server-based RDBMS.  
**Rationale:** Eliminates a separate database process, simplifies deployment, and is sufficient for the current single-server footprint. No connection pooling or network configuration required.  
**Trade-off:** Not suitable for horizontal scaling or high-concurrency writes without migration to PostgreSQL/MySQL.

### ASR-2 — Stateless JWT authentication
**Decision:** Authenticate using signed JWT tokens stored in `localStorage`; no server-side sessions.  
**Rationale:** Allows the API to be stateless and independently deployable. Each request carries its own identity.  
**Trade-off:** Tokens cannot be individually revoked before expiry (24 h). Mitigate in production by reducing expiry to 1–2 hours and implementing refresh tokens.

### ASR-3 — Upsert-based import
**Decision:** Order imports use `INSERT OR REPLACE` semantics keyed on `order_number`.  
**Rationale:** Supports re-importing the same file without creating duplicates, and allows incremental data corrections.  
**Trade-off:** A corrupt re-upload can silently overwrite good data. Mitigate with upload confirmation or per-row diff preview.

### ASR-4 — Immutable audit trail
**Decision:** The `audit_trail` table is append-only; no update or delete endpoints are exposed.  
**Rationale:** Preserves a trustworthy record of all changes for accountability and compliance.  
**Trade-off:** Table grows indefinitely. Plan for archiving or partitioning in production.

### ASR-5 — Server-side enforcement of status transitions
**Decision:** Business rules for allowed status transitions are enforced in the Express route handler, not only in the UI.  
**Rationale:** The UI is easily bypassed; the API must be the single source of truth for business logic.

### ASR-6 — Single-page application (SPA) architecture
**Decision:** React SPA served by Vite; the backend is a pure JSON API with no server-rendered HTML.  
**Rationale:** Clean separation of concerns, independent deployability of frontend and backend.

---

## 12. Non-Functional Requirements (NFRs)

### Performance
- The order list API must return paginated results (default 20 rows) to avoid full-table reads on large datasets
- File import must handle files up to 10 MB and up to ~5,000 rows without timeout
- Dashboard search must respond within 1 second for datasets up to 100,000 rows using indexed columns

### Security
- Passwords must be stored as bcrypt hashes (cost factor ≥ 10)
- All protected endpoints validate the JWT on every request
- File uploads are restricted to `.xlsx`, `.xls`, `.csv` by both extension check and multer `fileFilter`; temp files are deleted immediately after parsing
- No raw SQL built from user input; all queries use parameterised statements to prevent SQL injection

### Reliability
- The SQLite database file must not be stored inside the application bundle or in a temp directory
- The server must handle unknown routes and uncaught errors gracefully (returns JSON, never crashes)

### Usability
- All form fields display inline validation errors without a full page reload
- Status transitions that are not permitted are hidden from the UI — users are never shown options they cannot use
- The application is responsive and usable on screen widths down to 600 px

### Maintainability
- Frontend and backend are independently structured with their own `package.json`
- Business rules (status transitions, address eligibility) are defined as a single constant in each layer so changes require editing only one place
- All database interactions go through the shared `database.js` module

### Scalability
- The pagination API supports `limit` up to 100 rows and is designed to be replaced by a cursor-based approach if row counts exceed 1 million
- Replacing SQLite with PostgreSQL requires changes only to `config/database.js` and query syntax — no route logic changes

---

## 13. Project Structure

```
OrderManagerX/
├── backend/
│   ├── config/
│   │   └── database.js          # DB connection, schema init
│   ├── controllers/
│   │   └── auth.controller.js   # Login / register logic
│   ├── middleware/
│   │   ├── auth.middleware.js   # JWT verification
│   │   └── validation.middleware.js
│   ├── models/
│   │   └── User.js              # User DB queries
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── upload.routes.js
│   │   ├── orderbook.routes.js  # Orders + status + address
│   │   └── audit.routes.js      # Activity log
│   ├── scripts/
│   │   └── seed.js              # Admin user seeding
│   ├── .env                     # Environment variables (not committed)
│   ├── server.js
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── MainLayout.jsx   # Shared header + tab bar
│   │   │   └── ProtectedRoute.jsx
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   ├── FileUpload.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   └── AuditTrail.jsx
│   │   ├── services/
│   │   │   ├── api.js              # Axios instance + 401 interceptor
│   │   │   ├── authService.js
│   │   │   ├── orderbookService.js
│   │   │   ├── uploadService.js
│   │   │   └── auditTrailService.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
│
├── resources/
│   └── OrderBook.xlsx           # Sample data file (1005 rows)
│
└── README.md
```

---

## 14. Deployment Guide

This guide covers deploying the backend to a Linux server using **PM2** and the frontend as a static build served by **Nginx**.

---

### 14.1 — Prerequisites on the server

```bash
# Install Node.js 18+ (using NodeSource)
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PM2 globally
npm install -g pm2

# Install Nginx
sudo apt-get install -y nginx
```

---

### 14.2 — Deploy the backend

#### Step 1 — Copy files to the server
```bash
# From your local machine
scp -r ./backend user@your-server:/opt/ordermanagerx/backend
```

#### Step 2 — Install dependencies on the server
```bash
cd /opt/ordermanagerx/backend
npm install --omit=dev
```

#### Step 3 — Create the production `.env` file
```bash
cat > /opt/ordermanagerx/backend/.env << 'EOF'
JWT_SECRET=replace-with-a-long-random-secret-at-least-64-chars
PORT=5001
DB_PATH=/opt/ordermanagerx/data/database.sqlite
EOF

# Create the data directory for the SQLite file
mkdir -p /opt/ordermanagerx/data
```

> ⚠️ Never use the default `admin`/`admin` credentials in production. Run `npm run seed` once, then immediately change the password.

#### Step 4 — Seed the database
```bash
cd /opt/ordermanagerx/backend
npm run seed
```

#### Step 5 — Start the backend with PM2
```bash
pm2 start server.js --name ordermanagerx-api

# Save the process list so it restarts on reboot
pm2 save
pm2 startup   # follow the printed command to enable auto-start
```

#### Useful PM2 commands
```bash
pm2 status                        # check running processes
pm2 logs ordermanagerx-api        # tail logs
pm2 restart ordermanagerx-api     # restart after config change
pm2 stop ordermanagerx-api        # stop
```

---

### 14.3 — Build and deploy the frontend

#### Step 1 — Build locally
```bash
cd frontend
npm install
npm run build
# Produces a dist/ folder of static files
```

#### Step 2 — Copy the build to the server
```bash
scp -r ./dist user@your-server:/var/www/ordermanagerx
```

#### Step 3 — Configure Nginx

Create `/etc/nginx/sites-available/ordermanagerx`:

```nginx
server {
    listen 80;
    server_name your-domain.com;   # replace with your domain or IP

    root /var/www/ordermanagerx;
    index index.html;

    # Serve the React SPA — all routes fall back to index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Reverse-proxy API calls to the Express backend
    location /api/ {
        proxy_pass         http://127.0.0.1:5001;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

#### Step 4 — Enable the site and reload Nginx
```bash
sudo ln -s /etc/nginx/sites-available/ordermanagerx /etc/nginx/sites-enabled/
sudo nginx -t          # verify config syntax
sudo systemctl reload nginx
```

---

### 14.4 — Enable HTTPS with Let's Encrypt (recommended)

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
# Certbot automatically updates the Nginx config and schedules renewal
```

---

### 14.5 — Frontend environment variable (API base URL)

By default, the frontend calls the API at `/api` (relative path), which works when Nginx proxies `/api/` to the backend on the same host.

If your frontend and backend are on **different domains**, set the base URL before building:

```bash
# frontend/.env.production
VITE_API_BASE_URL=https://api.your-domain.com
```

Then update [frontend/src/services/api.js](frontend/src/services/api.js) to read:
```js
baseURL: import.meta.env.VITE_API_BASE_URL || '/api'
```

---

### 14.6 — Deployment checklist

- [ ] `JWT_SECRET` is a long random string (not the dev default)
- [ ] `DB_PATH` points to a persistent directory outside the app folder
- [ ] Default `admin`/`admin` password has been changed
- [ ] HTTPS is enabled
- [ ] Nginx config tested with `nginx -t` before reload
- [ ] PM2 auto-start is configured (`pm2 startup` + `pm2 save`)
- [ ] Firewall allows only ports 80 and 443 (block port 5001 from public)
- [ ] SQLite database file is included in your backup routine

---

## Suggested Additional Sections

The following sections would further strengthen this README:

| Section | Why it's useful |
|---|---|
| **Changelog / Release Notes** | Track what changed between versions; useful for stakeholders and ops teams |
| **Known Issues & Limitations** | Honest list of current gaps (e.g. no token refresh, SQLite not production-grade) sets correct expectations |
| **Testing** | Instructions for running unit and integration tests once a test suite is added (Jest, Vitest, Supertest) |
| **Contributing Guide** | Branch naming, commit message conventions, PR process for team development |
| **Security Policy** | How to responsibly disclose a vulnerability |
| **Roadmap** | Planned features: role-based access, email notifications, export to Excel, real-time updates (WebSocket) |
| **Sample Data** | Description of `resources/OrderBook.xlsx` — column definitions, expected formats, how to prepare a new file |
| **Troubleshooting** | Common errors and fixes (port conflicts, SQLite lock errors, CORS issues) |
| **License** | Declare the software license (MIT, Apache, proprietary) |
