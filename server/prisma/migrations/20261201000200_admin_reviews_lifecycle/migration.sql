CREATE TYPE "BusinessStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "ComplaintCategory" AS ENUM ('SERVICE_ISSUE', 'SUSPECTED_FRAUD', 'PAYMENT_DISPUTE', 'SAFETY_CONCERN', 'OTHER');
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED');
CREATE TYPE "NotificationType" AS ENUM ('NEW_REQUEST', 'REQUEST_REMINDER', 'REQUEST_EXPIRED', 'ESTIMATE_REMINDER', 'ESTIMATE_EXPIRED', 'ESTIMATE_RECEIVED', 'ESTIMATE_DECISION', 'JOB_COMPLETED', 'REVIEW_RECEIVED', 'COMPLAINT_UPDATE', 'BUSINESS_STATUS');
CREATE TYPE "NotificationEmailStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED');

ALTER TABLE "Business" ADD COLUMN "status" "BusinessStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Business" ADD COLUMN "suspensionReason" TEXT;
ALTER TABLE "Business" ADD COLUMN "suspendedAt" TIMESTAMP(3);

ALTER TYPE "RequestStatus" ADD VALUE 'EXPIRED';
ALTER TABLE "Request" ADD COLUMN "locationAddress" TEXT;
ALTER TABLE "Request" ADD COLUMN "guestTokenHash" CHAR(64);
ALTER TABLE "Request" ADD COLUMN "expiresAt" TIMESTAMP(3);
ALTER TABLE "Request" ADD COLUMN "archivedAt" TIMESTAMP(3);
ALTER TABLE "Request" ADD COLUMN "reminderSentAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Request_guestTokenHash_key" ON "Request"("guestTokenHash");

DROP INDEX "Estimate_requestId_key";
ALTER TABLE "Estimate" RENAME COLUMN "guestAccessExpiresAt" TO "expiresAt";
ALTER TABLE "Estimate" ADD COLUMN "archivedAt" TIMESTAMP(3);
ALTER TABLE "Estimate" ADD COLUMN "reminderSentAt" TIMESTAMP(3);
CREATE INDEX "Estimate_expiresAt_archivedAt_idx" ON "Estimate"("expiresAt", "archivedAt");
CREATE INDEX "Estimate_requestId_createdAt_idx" ON "Estimate"("requestId", "createdAt");

CREATE TABLE "Admin" (
    "id" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdminSession" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Complaint" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "businessId" UUID NOT NULL,
    "requestId" UUID,
    "customerId" UUID,
    "assignedAdminId" UUID,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "category" "ComplaintCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "internalNotes" TEXT NOT NULL DEFAULT '',
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "Complaint_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Review" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID,
    "rating" SMALLINT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Review_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Review_rating_check" CHECK ("rating" >= 1 AND "rating" <= 5)
);

CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "ownerId" UUID,
    "customerId" UUID,
    "emailTo" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "emailStatus" "NotificationEmailStatus" NOT NULL DEFAULT 'PENDING',
    "emailAttempts" INTEGER NOT NULL DEFAULT 0,
    "lastEmailError" TEXT,
    "lastEmailAttemptAt" TIMESTAMP(3),
    "emailNextAttemptAt" TIMESTAMP(3),
    "emailedAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Admin_email_key" ON "Admin"("email");
CREATE UNIQUE INDEX "AdminSession_tokenHash_key" ON "AdminSession"("tokenHash");
CREATE INDEX "AdminSession_adminId_expiresAt_idx" ON "AdminSession"("adminId", "expiresAt");
CREATE UNIQUE INDEX "Complaint_reference_key" ON "Complaint"("reference");
CREATE INDEX "Complaint_status_createdAt_idx" ON "Complaint"("status", "createdAt");
CREATE INDEX "Complaint_businessId_createdAt_idx" ON "Complaint"("businessId", "createdAt");
CREATE UNIQUE INDEX "Review_requestId_key" ON "Review"("requestId");
CREATE INDEX "Review_businessId_createdAt_idx" ON "Review"("businessId", "createdAt");
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");
CREATE INDEX "Notification_ownerId_readAt_createdAt_idx" ON "Notification"("ownerId", "readAt", "createdAt");
CREATE INDEX "Notification_customerId_readAt_createdAt_idx" ON "Notification"("customerId", "readAt", "createdAt");
CREATE INDEX "Notification_emailStatus_createdAt_idx" ON "Notification"("emailStatus", "createdAt");
CREATE INDEX "AuditLog_targetType_targetId_createdAt_idx" ON "AuditLog"("targetType", "targetId", "createdAt");
CREATE INDEX "AuditLog_adminId_createdAt_idx" ON "AuditLog"("adminId", "createdAt");

ALTER TABLE "AdminSession" ADD CONSTRAINT "AdminSession_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_assignedAdminId_fkey" FOREIGN KEY ("assignedAdminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT "Review_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT "Review_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Review" ADD CONSTRAINT "Review_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
