-- CreateEnum
CREATE TYPE "TipoMovimientoPuntos" AS ENUM ('COMPRA', 'BONO', 'CANJE', 'DEVOLUCION', 'REVERSA', 'VENCIMIENTO', 'AJUSTE');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "puntosUsados" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "descuentoPuntos" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "point_movements" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tipo" "TipoMovimientoPuntos" NOT NULL,
    "puntos" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,
    "referencia" TEXT,
    "clave" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "point_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "point_movements_clave_key" ON "point_movements"("clave");

-- CreateIndex
CREATE INDEX "point_movements_userId_creadoEn_idx" ON "point_movements"("userId", "creadoEn");

-- CreateIndex
CREATE INDEX "point_movements_referencia_idx" ON "point_movements"("referencia");

-- AddForeignKey
ALTER TABLE "point_movements" ADD CONSTRAINT "point_movements_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
