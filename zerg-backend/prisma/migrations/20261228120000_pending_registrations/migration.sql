-- AlterTable
ALTER TABLE "users" ADD COLUMN "emailCanonico" TEXT;

-- Correo sin alias de las cuentas que ya existen: sin "+etiqueta" y, en Gmail, sin puntos.
UPDATE "users" SET "emailCanonico" = CASE
  WHEN lower(split_part("email", '@', 2)) IN ('gmail.com', 'googlemail.com')
    THEN replace(split_part(lower(split_part("email", '@', 1)), '+', 1), '.', '') || '@gmail.com'
  ELSE split_part(lower(split_part("email", '@', 1)), '+', 1) || '@' || lower(split_part("email", '@', 2))
END;

-- CreateTable
CREATE TABLE "pending_registrations" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailCanonico" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "users_emailCanonico_idx" ON "users"("emailCanonico");

-- CreateIndex
CREATE UNIQUE INDEX "pending_registrations_email_key" ON "pending_registrations"("email");

-- CreateIndex
CREATE INDEX "pending_registrations_creadoEn_idx" ON "pending_registrations"("creadoEn");
