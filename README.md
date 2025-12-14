# Orders API

A production-ready NestJS Orders API with idempotent create, optimistic locking, keyset pagination, and transactional outbox pattern.

## Features

- ✅ **Idempotent Create**: Uses `Idempotency-Key` header with Redis caching (1 hour TTL)
- ✅ **Optimistic Locking**: Uses `If-Match` header with version numbers
- ✅ **Keyset Pagination**: Stable, cursor-based pagination for listing orders
- ✅ **Transactional Outbox**: Atomic order closure with outbox entry creation
- ✅ **Multi-tenancy**: Tenant-scoped operations via `X-Tenant-Id` header
- ✅ **Correlation IDs**: Automatic request tracking via `X-Request-ID`
- ✅ **Event Publishing**: Mock Pulsar event publisher (ready for production integration)
- ✅ **Health Checks**: Liveness and readiness probes
- ✅ **OpenAPI/Swagger**: Full API documentation at `/api`

## Tech Stack

- **NestJS** (latest) with TypeScript
- **TypeORM** for database access
- **PostgreSQL** for data persistence
- **Redis** for idempotency key caching
- **Jest + Supertest** for testing
- **class-validator/class-transformer** for validation
- **@nestjs/config** for configuration
- **pnpm** as package manager

## Prerequisites

- Node.js 18+
- pnpm
- Docker and Docker Compose (for local development)

## Quick Start

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Start Services

```bash
docker-compose up -d
```

This starts PostgreSQL and Redis containers.

### 3. Run Migrations

```bash
pnpm migration:run
```

### 4. Start the Application

```bash
pnpm start:dev
```

The API will be available at `http://localhost:3000`
Swagger documentation: `http://localhost:3000/api`

## Environment Variables

Create a `.env` file (see `.env.example`):

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=order_api

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# Application
PORT=3000
NODE_ENV=development
```

## API Endpoints

### Base Path: `/api/v1`

All endpoints require the `X-Tenant-Id` header for tenant identification.

### Create Order (Idempotent)

```bash
curl -X POST http://localhost:3000/api/v1/orders \
  -H "X-Tenant-Id: tenant-123" \
  -H "Idempotency-Key: unique-key-123" \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Response:**
```json
{
  "id": "123e4567-e89b-12d3-a456-426614174000",
  "tenantId": "tenant-123",
  "status": "draft",
  "version": 1,
  "createdAt": "2025-01-26T10:30:00Z"
}
```

### Confirm Order (Optimistic Locking)

```bash
curl -X PATCH http://localhost:3000/api/v1/orders/{orderId}/confirm \
  -H "X-Tenant-Id: tenant-123" \
  -H "If-Match: 1" \
  -H "Content-Type: application/json" \
  -d '{"totalCents": 1234}'
```

**Response:**
```json
{
  "id": "123e4567-e89b-12d3-a456-426614174000",
  "tenantId": "tenant-123",
  "status": "confirmed",
  "version": 2,
  "totalCents": 1234,
  "createdAt": "2025-01-26T10:30:00Z"
}
```

### Close Order (Transactional Outbox)

```bash
curl -X POST http://localhost:3000/api/v1/orders/{orderId}/close \
  -H "X-Tenant-Id: tenant-123" \
  -H "Content-Type: application/json"
```

**Response:**
```json
{
  "id": "123e4567-e89b-12d3-a456-426614174000",
  "tenantId": "tenant-123",
  "status": "closed",
  "version": 3,
  "totalCents": 1234,
  "createdAt": "2025-01-26T10:30:00Z"
}
```

### List Orders (Keyset Pagination)

```bash
curl -X GET "http://localhost:3000/api/v1/orders?limit=10&cursor=eyJjcmVhdGVkQXQiOiIyMDI1LTAxLTI2VDEwOjMwOjAwWiIsImlkIjoiMTIzIn0=" \
  -H "X-Tenant-Id: tenant-123"
```

**Response:**
```json
{
  "items": [
    {
      "id": "123e4567-e89b-12d3-a456-426614174000",
      "tenantId": "tenant-123",
      "status": "closed",
      "version": 3,
      "totalCents": 1234,
      "createdAt": "2025-01-26T10:30:00Z"
    }
  ],
  "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI1LTAxLTI2VDEwOjMwOjAwWiIsImlkIjoiMTIzIn0="
}
```

### Health Checks

```bash
# Liveness
curl http://localhost:3000/health/liveness

# Readiness
curl http://localhost:3000/health/readiness
```

## Testing

Run integration tests:

```bash
pnpm test:e2e
```

The tests cover:
- ✅ Idempotent create (same key returns same order)
- ✅ Idempotency key conflict detection
- ✅ Optimistic locking (correct and stale versions)
- ✅ Transactional outbox (order close + outbox entry)
- ✅ Keyset pagination (no duplicates, stable pages)
- ✅ Tenant filtering

## Project Structure

```
src/
├── modules/
│   └── orders/
│       ├── entities/          # Order, Outbox, IdempotencyKey
│       ├── dto/               # Request/Response DTOs
│       ├── services/          # OrdersService, IdempotencyService
│       ├── orders.controller.ts
│       └── orders.module.ts
├── common/
│   ├── errors/               # Custom errors, exception filter
│   └── interceptors/         # Correlation ID, response headers
├── tenant/
│   ├── guards/               # TenantGuard
│   └── decorators/           # @Tenant() decorator
├── events/
│   └── event-publisher.service.ts  # Mock Pulsar publisher
├── health/                   # Health check endpoints
├── config/                   # Database, Redis configuration
└── migrations/               # TypeORM migrations
```

## Database Schema

### Orders Table
- `id` (UUID, PK)
- `tenant_id` (TEXT, indexed)
- `status` (ENUM: draft | confirmed | closed)
- `version` (INT, starts at 1)
- `total_cents` (INT, nullable)
- `created_at`, `updated_at` (TIMESTAMPTZ)

### Outbox Table
- `id` (UUID, PK)
- `event_type` (TEXT)
- `order_id` (UUID, indexed)
- `tenant_id` (TEXT, indexed)
- `payload` (JSONB)
- `published_at` (TIMESTAMPTZ, nullable)
- `created_at` (TIMESTAMPTZ)

### Idempotency Keys Table
- `tenant_id` (TEXT, PK)
- `key` (TEXT, PK)
- `response_json` (JSONB)
- `created_at` (TIMESTAMPTZ)

**Note:** Idempotency keys are also cached in Redis with 1-hour TTL for faster lookups.

## Key Features Explained

### Idempotency
- Uses `Idempotency-Key` header (required)
- Caches responses in Redis (1 hour TTL) and database
- Same key + same body → returns cached response
- Same key + different body → 409 Conflict

### Optimistic Locking
- Uses `If-Match` header with version number
- Version increments on each mutation
- Stale version → 409 Conflict with current version

### Keyset Pagination
- Cursor encodes `(created_at, id)` tuple
- Stable pagination (no duplicates or skips)
- Sorted by `created_at DESC, id DESC`
- Default limit: 20, max: 100

### Transactional Outbox
- Order closure and outbox entry in single transaction
- Ensures atomicity (all or nothing)
- Outbox entries can be processed asynchronously

## Production Considerations

- **Tenant Isolation**: Currently uses `X-Tenant-Id` header. In production, extract from JWT token.
- **Event Publishing**: Mock implementation. Replace with actual Apache Pulsar client.
- **Idempotency TTL**: Currently 1 hour. Adjust based on business requirements.
- **Database Indexes**: Optimized for tenant-scoped queries and pagination.
- **Error Handling**: Standardized error format with correlation IDs.

## License

UNLICENSED
