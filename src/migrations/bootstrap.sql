-- Bootstrap SQL for Orders API
-- Run this if you prefer SQL over TypeORM migrations

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create order status enum
DO $$ BEGIN
  CREATE TYPE order_status_enum AS ENUM ('draft', 'confirmed', 'closed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Create orders table
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id TEXT NOT NULL,
  status order_status_enum NOT NULL DEFAULT 'draft',
  version INT NOT NULL DEFAULT 1,
  total_cents INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for orders
CREATE INDEX IF NOT EXISTS IDX_orders_tenant_id ON orders(tenant_id);
CREATE INDEX IF NOT EXISTS IDX_orders_tenant_created_id ON orders(tenant_id, created_at, id);

-- Create outbox table
CREATE TABLE IF NOT EXISTS outbox (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_type TEXT NOT NULL,
  order_id UUID NOT NULL,
  tenant_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for outbox
CREATE INDEX IF NOT EXISTS IDX_outbox_event_type ON outbox(event_type);
CREATE INDEX IF NOT EXISTS IDX_outbox_order_id ON outbox(order_id);
CREATE INDEX IF NOT EXISTS IDX_outbox_tenant_id ON outbox(tenant_id);
CREATE INDEX IF NOT EXISTS IDX_outbox_published_created ON outbox(published_at, created_at);

-- Create idempotency_keys table
CREATE TABLE IF NOT EXISTS idempotency_keys (
  tenant_id TEXT NOT NULL,
  key TEXT NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tenant_id, key)
);

-- Create unique index for idempotency_keys
CREATE UNIQUE INDEX IF NOT EXISTS IDX_idempotency_keys_tenant_key ON idempotency_keys(tenant_id, key);

