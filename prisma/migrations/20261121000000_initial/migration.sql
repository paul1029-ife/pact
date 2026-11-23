-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "AuthChallenge" (
    "nonce" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthChallenge_pkey" PRIMARY KEY ("nonce")
);

-- CreateTable
CREATE TABLE "Session" (
    "tokenHash" TEXT NOT NULL,
    "wallet" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "Agreement" (
    "address" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "freelancer" TEXT NOT NULL,
    "mint" TEXT NOT NULL,
    "metadataHash" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Agreement_pkey" PRIMARY KEY ("address")
);

-- CreateTable
CREATE TABLE "Deliverable" (
    "id" TEXT NOT NULL,
    "agreementAddress" TEXT NOT NULL,
    "milestoneIndex" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "commitmentHash" TEXT NOT NULL,
    "submittedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Deliverable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainObservation" (
    "agreementAddress" TEXT NOT NULL,
    "state" JSONB NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChainObservation_pkey" PRIMARY KEY ("agreementAddress")
);

-- CreateIndex
CREATE INDEX "AuthChallenge_expiresAt_idx" ON "AuthChallenge"("expiresAt");

-- CreateIndex
CREATE INDEX "AuthChallenge_wallet_idx" ON "AuthChallenge"("wallet");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "Agreement_client_createdAt_idx" ON "Agreement"("client", "createdAt");

-- CreateIndex
CREATE INDEX "Agreement_freelancer_createdAt_idx" ON "Agreement"("freelancer", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Deliverable_agreementAddress_milestoneIndex_commitmentHash_key" ON "Deliverable"("agreementAddress", "milestoneIndex", "commitmentHash");

-- AddForeignKey
ALTER TABLE "Deliverable" ADD CONSTRAINT "Deliverable_agreementAddress_fkey" FOREIGN KEY ("agreementAddress") REFERENCES "Agreement"("address") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainObservation" ADD CONSTRAINT "ChainObservation_agreementAddress_fkey" FOREIGN KEY ("agreementAddress") REFERENCES "Agreement"("address") ON DELETE RESTRICT ON UPDATE CASCADE;

