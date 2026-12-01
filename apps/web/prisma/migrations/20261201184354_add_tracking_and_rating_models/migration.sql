-- CreateEnum
CREATE TYPE "list_status" AS ENUM ('to_be_watched', 'watching', 'watched', 'dropped');

-- CreateTable
CREATE TABLE "tracking" (
    "id" SERIAL NOT NULL,
    "userId" UUID NOT NULL,
    "titleId" INTEGER NOT NULL,
    "status" "list_status" NOT NULL,
    "watchedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tracking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "title_rating" (
    "id" SERIAL NOT NULL,
    "userId" UUID NOT NULL,
    "titleId" INTEGER NOT NULL,
    "value" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "title_rating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tracking_userId_status_updatedAt_idx" ON "tracking"("userId", "status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "tracking_userId_titleId_key" ON "tracking"("userId", "titleId");

-- CreateIndex
CREATE INDEX "title_rating_titleId_idx" ON "title_rating"("titleId");

-- CreateIndex
CREATE UNIQUE INDEX "title_rating_userId_titleId_key" ON "title_rating"("userId", "titleId");

-- AddForeignKey
ALTER TABLE "tracking" ADD CONSTRAINT "tracking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracking" ADD CONSTRAINT "tracking_titleId_fkey" FOREIGN KEY ("titleId") REFERENCES "title"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "title_rating" ADD CONSTRAINT "title_rating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "title_rating" ADD CONSTRAINT "title_rating_titleId_fkey" FOREIGN KEY ("titleId") REFERENCES "title"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
