"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { OrderCelebration } from "@/components/checkout/order-celebration";
import { USE_MOCKS } from "@/lib/api";

// Pantalla de pedido confirmado. Muestra un pedido de ejemplo, así que con backend lleva a los pedidos reales.
export default function OrderDonePage() {
  const router = useRouter();
  useEffect(() => {
    if (!USE_MOCKS) router.replace("/account?tab=pedidos");
  }, [router]);
  return USE_MOCKS ? <OrderCelebration /> : null;
}
