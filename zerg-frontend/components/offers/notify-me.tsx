"use client";

import { useState } from "react";
import { BellPlus, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

/** "Avísame": el cliente pide que le escriban cuando el producto vuelva a tener stock. */
export function NotifyMe({ product }: { product: string }) {
  const [on, setOn] = useState(false);
  const toggle = () => {
    setOn(!on);
    if (!on) toast.success("Te avisaremos", `Cuando ${product} vuelva a tener stock te escribimos por WhatsApp y correo.`);
  };
  return (
    <Button type="button" variant={on ? "outline" : "default"} aria-pressed={on} className="mt-3 h-10 w-full rounded-xl font-semibold" onClick={toggle}>
      {on ? <BellRing className="size-4 text-brand-strong" /> : <BellPlus className="size-4" />}
      {on ? "Te avisaremos cuando vuelva" : "Avísame cuando vuelva"}
    </Button>
  );
}
