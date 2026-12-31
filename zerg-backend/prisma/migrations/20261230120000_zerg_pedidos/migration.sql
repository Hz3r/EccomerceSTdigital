-- Varios accesos por producto comprado (un combo lleva uno por cuenta). Los que ya existen quedan como "principal".
ALTER TABLE "credentials"
  ADD COLUMN "clave" TEXT NOT NULL DEFAULT 'principal',
  ADD COLUMN "titulo" TEXT,
  ADD COLUMN "origen" TEXT NOT NULL DEFAULT 'PANEL';
DROP INDEX "credentials_orderItemId_key";
CREATE UNIQUE INDEX "credentials_orderItemId_clave_key" ON "credentials"("orderItemId", "clave");

-- Cuándo se le avisó al cliente que todo su pedido está listo. A los ya entregados no se les avisa otra vez.
ALTER TABLE "orders" ADD COLUMN "accesosAvisadosEn" TIMESTAMP(3);
UPDATE "orders" SET "accesosAvisadosEn" = "actualizado" WHERE "status" IN ('ENVIADO', 'COMPLETADO');
