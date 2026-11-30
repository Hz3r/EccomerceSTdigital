-- CreateEnum
CREATE TYPE "TipoVerificacion" AS ENUM ('EMAIL', 'TELEFONO');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "emailVerificado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "telefonoVerificado" TEXT;

-- Las cuentas que ya demostraron ser reales no vuelven a verificar su correo:
-- administradores, cuentas con Google y clientes con al menos un pedido entregado.
UPDATE "users" SET "emailVerificado" = true
WHERE "rol" = 'ADMIN'
   OR "googleId" IS NOT NULL
   OR "id" IN (SELECT "userId" FROM "orders" WHERE "userId" IS NOT NULL AND "status" IN ('ENVIADO', 'COMPLETADO'));

-- CreateTable
CREATE TABLE "verification_codes" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tipo" "TipoVerificacion" NOT NULL,
    "destino" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_telefonoVerificado_key" ON "users"("telefonoVerificado");

-- CreateIndex
CREATE UNIQUE INDEX "verification_codes_userId_tipo_key" ON "verification_codes"("userId", "tipo");

-- AddForeignKey
ALTER TABLE "verification_codes" ADD CONSTRAINT "verification_codes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
