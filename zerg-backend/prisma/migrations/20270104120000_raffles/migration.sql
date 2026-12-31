-- Sorteos con Zcoins: tickets y resultados
CREATE TABLE "raffle_tickets" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sorteo" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "costo" INTEGER NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raffle_tickets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "raffle_draws" (
    "id" TEXT NOT NULL,
    "sorteo" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "ganadorId" TEXT,
    "ganadorNombre" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "pozo" INTEGER NOT NULL,
    "tickets" INTEGER NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raffle_draws_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "raffle_tickets_sorteo_periodo_numero_key" ON "raffle_tickets"("sorteo", "periodo", "numero");
CREATE INDEX "raffle_tickets_userId_sorteo_periodo_idx" ON "raffle_tickets"("userId", "sorteo", "periodo");
CREATE UNIQUE INDEX "raffle_draws_sorteo_periodo_key" ON "raffle_draws"("sorteo", "periodo");

ALTER TABLE "raffle_tickets" ADD CONSTRAINT "raffle_tickets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
