-- CreateEnum
CREATE TYPE "Category" AS ENUM ('phones', 'art', 'books', 'other');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('draft', 'live', 'closed');

-- CreateTable
CREATE TABLE "listings" (
    "id" UUID NOT NULL,
    "seller_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "attributes" JSONB NOT NULL,
    "start_price" INTEGER NOT NULL,
    "min_increment" INTEGER NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'draft',
    "ends_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "listings_created_at_id_idx" ON "listings"("created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "listings_seller_id_idx" ON "listings"("seller_id");

-- AddForeignKey
ALTER TABLE "listings" ADD CONSTRAINT "listings_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Written by hand, because the Prisma schema can't describe an index on an expression.
-- listingRepository.ts searches with the same expression
CREATE INDEX "listings_search" ON "listings" USING GIN (to_tsvector('simple', "title" || ' ' || "description"));
