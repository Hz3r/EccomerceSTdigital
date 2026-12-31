-- Ofertas con tiempo y unidades, y packs de varios planes
CREATE TABLE "offers" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "precio" DECIMAL(10,2) NOT NULL,
    "iniciaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "terminaEn" TIMESTAMP(3) NOT NULL,
    "unidades" INTEGER NOT NULL,
    "destacada" BOOLEAN NOT NULL DEFAULT false,
    "titulo" TEXT,
    "motivo" TEXT,
    "isActivo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "packs" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL DEFAULT '',
    "etiqueta" TEXT,
    "precio" DECIMAL(10,2) NOT NULL,
    "isActivo" BOOLEAN NOT NULL DEFAULT true,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "packs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pack_items" (
    "id" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,

    CONSTRAINT "pack_items_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "order_items" ADD COLUMN "offerId" TEXT;
ALTER TABLE "orders" ADD COLUMN "descuentoPacks" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "orders" ADD COLUMN "packs" TEXT;

CREATE INDEX "offers_planId_idx" ON "offers"("planId");
CREATE UNIQUE INDEX "pack_items_packId_planId_key" ON "pack_items"("packId", "planId");
CREATE INDEX "order_items_offerId_idx" ON "order_items"("offerId");

ALTER TABLE "offers" ADD CONSTRAINT "offers_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pack_items" ADD CONSTRAINT "pack_items_packId_fkey" FOREIGN KEY ("packId") REFERENCES "packs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pack_items" ADD CONSTRAINT "pack_items_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
