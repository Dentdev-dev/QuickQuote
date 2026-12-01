ALTER TABLE "Customer" ADD COLUMN "status" "BusinessStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Customer" ADD COLUMN "suspensionReason" TEXT;
ALTER TABLE "Customer" ADD COLUMN "suspendedAt" TIMESTAMP(3);
