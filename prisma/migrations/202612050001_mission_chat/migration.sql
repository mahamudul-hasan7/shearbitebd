-- CreateTable
CREATE TABLE "mission_messages" (
    "id" SERIAL NOT NULL,
    "claimId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mission_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mission_chat_reads" (
    "claimId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastId" INTEGER NOT NULL,

    CONSTRAINT "mission_chat_reads_pkey" PRIMARY KEY ("claimId","userId")
);

-- CreateIndex
CREATE INDEX "mission_messages_claimId_id_idx" ON "mission_messages"("claimId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "mission_messages_claimId_senderId_requestId_key" ON "mission_messages"("claimId", "senderId", "requestId");

-- AddForeignKey
ALTER TABLE "mission_messages" ADD CONSTRAINT "mission_messages_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_messages" ADD CONSTRAINT "mission_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_chat_reads" ADD CONSTRAINT "mission_chat_reads_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mission_chat_reads" ADD CONSTRAINT "mission_chat_reads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

