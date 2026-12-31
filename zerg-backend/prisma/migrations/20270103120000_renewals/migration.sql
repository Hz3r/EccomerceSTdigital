-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "renuevaItemId" TEXT;

-- AlterTable
ALTER TABLE "credentials" ADD COLUMN     "avisoVencimiento" INTEGER;

-- CreateIndex
CREATE INDEX "order_items_renuevaItemId_idx" ON "order_items"("renuevaItemId");

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_renuevaItemId_fkey" FOREIGN KEY ("renuevaItemId") REFERENCES "order_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
