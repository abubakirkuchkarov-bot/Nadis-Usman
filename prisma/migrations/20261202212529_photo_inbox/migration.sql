-- CreateTable
CREATE TABLE "PhotoInboxItem" (
    "id" TEXT NOT NULL,
    "originalKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL DEFAULT '',
    "mimeType" TEXT NOT NULL DEFAULT '',
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "previewKey" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "status" "ImageStatus" NOT NULL DEFAULT 'PROCESSING',
    "error" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhotoInboxItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PhotoInboxItem_createdAt_idx" ON "PhotoInboxItem"("createdAt");
