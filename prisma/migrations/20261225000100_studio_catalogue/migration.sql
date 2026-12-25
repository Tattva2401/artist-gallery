-- Older checkouts contain CommissionRequest, and lack several current Artwork fields.
-- Preserve legacy data and leave all existing records in review until published.
BEGIN;
ALTER TABLE "Artwork"
  ADD COLUMN IF NOT EXISTS "dimensions" TEXT,
  ADD COLUMN IF NOT EXISTS "category" TEXT,
  ADD COLUMN IF NOT EXISTS "isAvailable" BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS "Commission" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "requestedSize" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Commission_pkey" PRIMARY KEY ("id")
);

-- CreateEnum
CREATE TYPE "Publication" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SaleStatus" AS ENUM ('DISPLAY', 'AVAILABLE', 'SOLD', 'NOT_FOR_SALE');

-- AlterTable
ALTER TABLE "Artwork" ADD COLUMN "altText" TEXT,
ADD COLUMN "imageHash" TEXT,
ADD COLUMN "imageHeight" INTEGER,
ADD COLUMN "imageWidth" INTEGER,
ADD COLUMN "medium" TEXT,
ADD COLUMN "publication" "Publication" NOT NULL DEFAULT 'DRAFT',
ADD COLUMN "saleStatus" "SaleStatus" NOT NULL DEFAULT 'DISPLAY',
ADD COLUMN "year" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "Artwork_imageHash_key" ON "Artwork"("imageHash");

-- CreateIndex
CREATE INDEX "Artwork_publication_createdAt_id_idx" ON "Artwork"("publication", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Commission_email_createdAt_idx" ON "Commission"("email", "createdAt");

-- Gallery and enquiry access goes through Prisma on the server.
-- Verify the application connection owns these tables or has an appropriate policy.
ALTER TABLE "Artwork" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Commission" ENABLE ROW LEVEL SECURITY;
DO $studio$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "Artwork", "Commission" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "Artwork", "Commission" FROM authenticated;
  END IF;
END
$studio$;

COMMIT;
