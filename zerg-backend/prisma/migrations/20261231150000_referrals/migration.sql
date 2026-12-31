-- AlterTable
ALTER TABLE "users" ADD COLUMN     "codigoReferido" TEXT,
ADD COLUMN     "referidoPorId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "users_codigoReferido_key" ON "users"("codigoReferido");

-- CreateIndex
CREATE INDEX "users_referidoPorId_idx" ON "users"("referidoPorId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_referidoPorId_fkey" FOREIGN KEY ("referidoPorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Registro en dos pasos: el código de invitación se guarda hasta que se confirma el correo
ALTER TABLE "pending_registrations" ADD COLUMN     "referidoPorId" TEXT;
