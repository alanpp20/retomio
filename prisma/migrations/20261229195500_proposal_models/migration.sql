CREATE TABLE "ProposalModel" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "valueCents" INTEGER NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProposalModel_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProposalModel_tenantId_id_key" ON "ProposalModel"("tenantId","id");
CREATE UNIQUE INDEX "ProposalModel_tenantId_name_key" ON "ProposalModel"("tenantId","name");
ALTER TABLE "ProposalModel" ADD CONSTRAINT "ProposalModel_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
