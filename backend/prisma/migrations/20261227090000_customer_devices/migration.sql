-- v37.12.0 — push notifications (Firebase Cloud Messaging).
--
-- 1. `customer_device`: one row per app install that can receive the customer's pushes — the
--    FCM registration token Firebase gave the install, its platform and the language to write
--    to it in. The token is unique: the same phone signed into another account moves its row.
--    Deleted with the account; a token Firebase reports dead is deleted on the send that finds it.
-- 2. One audit event: an admin sent a customer a test notification (the customer id and the
--    counts only — never a token).
--
-- New table and a new enum value only: no existing row, offer or quote changes.

-- 1. Audit event
ALTER TYPE "AuditEventType" ADD VALUE IF NOT EXISTS 'CUSTOMER_TEST_PUSH_SENT';

-- 2. The device
CREATE TYPE "DevicePlatform" AS ENUM ('android', 'ios');

CREATE TABLE "customer_device" (
    "id" VARCHAR(30) NOT NULL,
    "customerId" VARCHAR(30) NOT NULL,
    "token" VARCHAR(1024) NOT NULL,
    "platform" "DevicePlatform" NOT NULL,
    "locale" VARCHAR(8) NOT NULL,
    "appVersion" VARCHAR(32),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "lastSeenAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_device_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_device_token_key" ON "customer_device"("token");
CREATE INDEX "idx_customer_device_customer" ON "customer_device"("customerId");

ALTER TABLE "customer_device" ADD CONSTRAINT "customer_device_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
