"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { saveReferral } from "@/lib/referral";

/** Guarda el código de invitación (?ref=) con el que alguien llegó a cualquier página de la tienda. */
export function ReferralCapture() {
  const ref = useSearchParams().get("ref");
  useEffect(() => {
    if (ref) saveReferral(ref);
  }, [ref]);
  return null;
}
