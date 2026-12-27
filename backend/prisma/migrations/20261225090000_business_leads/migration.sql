-- v37.11.0 — the business-loan request form (masrafy-business-loan-spec.md).
--
-- A business loan is a LEAD, not an application: the company says what it does and what it
-- earns a year, leaves a number, and the Masrafy team calls. Nothing is matched or quoted, so
-- no money figure is stored and no program, question or offer changes.
--
-- 1. Three audit events (ids, keys and the size only — never the phone or the name).
-- 2. `business_lead`, the lead itself.
-- 3. Three Manage-values lists the form reads, so the operator changes them without a release:
--    `business_activity` (Industrial / Services / Commercial), `business_size` (the company
--    size the team works in) and `business_revenue` (the yearly-revenue bands), each band
--    FILED UNDER a size — the size of a lead is the band's parent, worked out on the server.
--    The sizes follow the turnover bands Egyptian banks publish: micro under 1M, small 1 to 50M,
--    medium 50 to 200M, corporate above. Insert-only: an operator's own rename or reorder is
--    never touched, and a re-run writes nothing.

-- 1. Audit events
ALTER TYPE "AuditEventType" ADD VALUE IF NOT EXISTS 'BUSINESS_LEAD_CREATED';
ALTER TYPE "AuditEventType" ADD VALUE IF NOT EXISTS 'BUSINESS_LEAD_STATUS_CHANGED';
ALTER TYPE "AuditEventType" ADD VALUE IF NOT EXISTS 'BUSINESS_LEAD_DELETED';

-- 2. The lead
CREATE TYPE "BusinessLeadStatus" AS ENUM ('new', 'contacted', 'closed');

CREATE TABLE "business_lead" (
    "id" VARCHAR(30) NOT NULL,
    "customerId" VARCHAR(30),
    "activityKey" VARCHAR(64) NOT NULL,
    "activityLabelEn" VARCHAR(160) NOT NULL,
    "activityLabelAr" VARCHAR(160) NOT NULL,
    "revenueKey" VARCHAR(64) NOT NULL,
    "revenueLabelEn" VARCHAR(160) NOT NULL,
    "revenueLabelAr" VARCHAR(160) NOT NULL,
    "sizeKey" VARCHAR(64) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "contactName" VARCHAR(120),
    "language" VARCHAR(2) NOT NULL,
    "source" VARCHAR(40) NOT NULL,
    "status" "BusinessLeadStatus" NOT NULL DEFAULT 'new',
    "statusChangedAt" TIMESTAMPTZ(6),
    "statusChangedBy" VARCHAR(30),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "business_lead_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "idx_business_lead_created" ON "business_lead"("createdAt" DESC);
CREATE INDEX "idx_business_lead_size_created" ON "business_lead"("sizeKey", "createdAt" DESC);
CREATE INDEX "idx_business_lead_status_created" ON "business_lead"("status", "createdAt" DESC);
CREATE INDEX "idx_business_lead_activity" ON "business_lead"("activityKey");
CREATE INDEX "idx_business_lead_customer" ON "business_lead"("customerId");

ALTER TABLE "business_lead" ADD CONSTRAINT "business_lead_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer_account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. The three lists. Builtins the code reads by key (`systemOnly`): relabel, reorder, add and
--    switch off values, yes; rename, re-parent or delete the KIND, no.
INSERT INTO "enumeration_type_def" ("id", "key", "labelEn", "labelAr", "descriptionEn", "descriptionAr", "icon", "parentTypeKey", "deletable", "onValuesRail", "systemOnly", "sortOrder", "updatedAt")
SELECT 'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24), v.key, v.en, v.ar, v.den, v.dar, v.icon, v.parent, false, true, true, v.ord, now()
FROM (VALUES
  ('business_activity', 'Business activities', 'أنشطة الشركات',
   'What the company does — the first question on the business loan form.',
   'نشاط الشركة — أول سؤال في نموذج تمويل الشركات.', 'bank', NULL, 200),
  ('business_size', 'Company sizes', 'أحجام الشركات',
   'How the team groups business leads. Never shown to the customer.',
   'تقسيم الفريق لطلبات الشركات. لا يظهر للعميل.', 'solution', NULL, 210),
  ('business_revenue', 'Yearly revenues', 'الإيرادات السنوية',
   'The revenue bands on the business loan form. Each band is filed under a company size.',
   'شرائح الإيرادات في نموذج تمويل الشركات. كل شريحة تتبع حجم شركة.', 'calculator', 'business_size', 220)
) AS v(key, en, ar, den, dar, icon, parent, ord)
WHERE NOT EXISTS (SELECT 1 FROM "enumeration_type_def" d WHERE d."key" = v.key);

INSERT INTO "platform_enumeration" ("id", "type", "key", "labelEn", "labelAr", "parentKey", "sortOrder", "updatedAt")
SELECT 'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24), v.type, v.key, v.en, v.ar, v.parent, v.ord, now()
FROM (VALUES
  ('business_activity', 'industrial', 'Industrial', 'صناعي', NULL, 1),
  ('business_activity', 'services', 'Services', 'خدمات', NULL, 2),
  ('business_activity', 'commercial', 'Commercial', 'تجاري', NULL, 3),
  ('business_size', 'micro', 'Micro', 'متناهية الصغر', NULL, 1),
  ('business_size', 'small', 'Small', 'صغيرة', NULL, 2),
  ('business_size', 'medium', 'Medium', 'متوسطة', NULL, 3),
  ('business_size', 'corporate', 'Corporate', 'كبيرة', NULL, 4),
  ('business_revenue', 'lt1m', 'Less than 1 million EGP', 'أقل من مليون جنيه', 'micro', 1),
  ('business_revenue', '1-20m', '1 to 20 million EGP', 'من 1 إلى 20 مليون جنيه', 'small', 2),
  ('business_revenue', '20-50m', '20 to 50 million EGP', 'من 20 إلى 50 مليون جنيه', 'small', 3),
  ('business_revenue', '50-200m', '50 to 200 million EGP', 'من 50 إلى 200 مليون جنيه', 'medium', 4),
  ('business_revenue', 'gt200m', 'More than 200 million EGP', 'أكثر من 200 مليون جنيه', 'corporate', 5)
) AS v(type, key, en, ar, parent, ord)
WHERE NOT EXISTS (SELECT 1 FROM "platform_enumeration" p WHERE p."type" = v.type AND p."key" = v.key);

-- Post-condition: every band names a size that exists. A band filed under nothing would give a
-- lead no size, and the lead screen counts by size.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "platform_enumeration" r
    WHERE r."type" = 'business_revenue'
      AND NOT EXISTS (
        SELECT 1 FROM "platform_enumeration" s WHERE s."type" = 'business_size' AND s."key" = r."parentKey"
      )
  ) THEN
    RAISE EXCEPTION 'business_revenue band filed under no business_size';
  END IF;
END $$;
