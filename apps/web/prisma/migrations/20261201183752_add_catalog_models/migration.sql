-- CreateTable
CREATE TABLE "title" (
    "id" SERIAL NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "posterPath" TEXT,
    "backdropPath" TEXT,
    "releaseDate" DATE,
    "runtimeMinutes" INTEGER,
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "title_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "genre" (
    "id" SERIAL NOT NULL,
    "tmdbId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "genre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "title_genre" (
    "titleId" INTEGER NOT NULL,
    "genreId" INTEGER NOT NULL,

    CONSTRAINT "title_genre_pkey" PRIMARY KEY ("titleId","genreId")
);

-- CreateIndex
CREATE UNIQUE INDEX "title_tmdbId_key" ON "title"("tmdbId");

-- CreateIndex
CREATE UNIQUE INDEX "genre_tmdbId_key" ON "genre"("tmdbId");

-- AddForeignKey
ALTER TABLE "title_genre" ADD CONSTRAINT "title_genre_titleId_fkey" FOREIGN KEY ("titleId") REFERENCES "title"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "title_genre" ADD CONSTRAINT "title_genre_genreId_fkey" FOREIGN KEY ("genreId") REFERENCES "genre"("id") ON DELETE CASCADE ON UPDATE CASCADE;
