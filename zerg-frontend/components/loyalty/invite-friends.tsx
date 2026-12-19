"use client";

import { useEffect, useState } from "react";
import { Check, Copy, MessageCircle, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import api from "@/lib/axios";
import { formatPoints } from "@/lib/loyalty";
import { referralLink } from "@/lib/referral";
import { useSite } from "@/hooks/useSiteSettings";

interface ReferralSummary {
  activo: boolean;
  codigo: string;
  premioReferidor: number;
  premioReferido: number;
  maxMes: number;
  invitados: number;
  completados: number;
  puntosGanados: number;
  lista: { nombre: string; desde: string; puntos: number }[];
}

// "Invita y gana": enlace personal del cliente y el avance de sus invitados.
export function InviteFriends({ coin }: { coin: string }) {
  const { settings } = useSite();
  const [data, setData] = useState<ReferralSummary | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ data: ReferralSummary }>("/loyalty/referrals")
      .then((res) => !cancelled && setData(res.data.data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data?.activo) return null;
  const link = referralLink(data.codigo);
  const shareText = `Te invito a ${settings.marca.nombre}: streaming, música e IA al mejor precio. Regístrate con mi enlace y gana ${formatPoints(data.premioReferido)} ${coin} en tu primera compra: ${link}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info("No se pudo copiar", "Selecciona el enlace y cópialo a mano.");
    }
  };

  return (
    <div className="rounded-3xl border bg-card p-5">
      <h3 className="flex items-center gap-2 font-bold">
        <UserPlus className="size-4 text-brand-strong" />
        Invita y gana
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Comparte tu enlace. Cuando tu amigo reciba su primera compra, tú ganas{" "}
        <b className="text-foreground">{formatPoints(data.premioReferidor)} {coin}</b>
        {data.premioReferido > 0 && (
          <>
            {" "}y tu amigo <b className="text-foreground">{formatPoints(data.premioReferido)}</b>
          </>
        )}
        .
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          readOnly
          aria-label="Tu enlace de invitación"
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-transparent px-3 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <Button type="button" className="h-11 rounded-xl" onClick={copy}>
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copiado" : "Copiar enlace"}
        </Button>
        <Button
          variant="outline"
          className="h-11 rounded-xl"
          render={<a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" />}
          nativeButton={false}
        >
          <MessageCircle className="size-4 text-[#25D366]" />
          WhatsApp
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Tu código: <span className="font-mono font-semibold text-foreground">{data.codigo}</span>
        {data.maxMes > 0 && ` · hasta ${data.maxMes} invitados premiados al mes`}
      </p>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ["Invitados", formatPoints(data.invitados)],
          ["Ya compraron", formatPoints(data.completados)],
          [`${coin} ganados`, formatPoints(data.puntosGanados)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-muted/60 px-2 py-3">
            <dd className="text-xl font-black tracking-tight tabular-nums">{value}</dd>
            <dt className="text-xs text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>

      {data.lista.length > 0 && (
        <ul className="mt-4 divide-y rounded-xl border text-sm">
          {data.lista.map((friend, i) => (
            <li key={`${friend.nombre}-${friend.desde}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2">
              <span>{friend.nombre}</span>
              {friend.puntos > 0 ? (
                <span className="font-bold text-brand-strong tabular-nums">+{formatPoints(friend.puntos)}</span>
              ) : (
                <span className="text-xs text-muted-foreground">Sin premio todavía</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
