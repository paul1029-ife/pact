-- CreateTable
CREATE TABLE "AccountWallet" (
    "wallet" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountWallet_pkey" PRIMARY KEY ("wallet")
);

-- CreateIndex
CREATE INDEX "AccountWallet_userId_idx" ON "AccountWallet"("userId");
