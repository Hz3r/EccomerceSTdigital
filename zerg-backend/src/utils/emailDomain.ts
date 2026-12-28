import { resolveMx } from "dns/promises";
import { AppError } from "../errors/appError.js";
import { DISPOSABLE_MESSAGE, isDisposableDomain } from "./disposableEmail.js";

// Comprobaciones del correo al registrarse, además de la lista de correos temporales:
//  - el dominio existe y recibe correo (registros MX);
//  - sus servidores de correo no son los de un servicio temporal (dominios recién creados que
//    todavía no están en la lista suelen apuntar a los mismos servidores);
//  - opcional: aceptar solo proveedores conocidos (EMAIL_DOMAIN_POLICY=known).

/** Proveedores de correo personales más usados: no necesitan consulta DNS. */
const KNOWN_PROVIDERS = new Set([
  "gmail.com", "googlemail.com",
  "hotmail.com", "hotmail.es", "hotmail.com.pe", "outlook.com", "outlook.es", "outlook.com.pe", "live.com", "live.com.pe", "msn.com",
  "yahoo.com", "yahoo.es", "yahoo.com.pe", "ymail.com",
  "icloud.com", "me.com", "mac.com",
  "proton.me", "protonmail.com",
]);

const list = (name: string) =>
  (process.env[name] || "")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);

const domainOf = (email: string) => email.trim().toLowerCase().split("@").pop() ?? "";

/**
 * El mismo buzón escrito de otra forma cuenta como el mismo correo: se quita la "+etiqueta" y,
 * en Gmail, los puntos (ana.perez+1@gmail.com y anaperez@gmail.com llegan a la misma persona).
 */
export function canonicalEmail(email: string) {
  const value = email.trim().toLowerCase();
  const at = value.lastIndexOf("@");
  if (at < 1) return value;
  let local = value.slice(0, at).split("+")[0] ?? "";
  let domain = value.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

/** EMAIL_DOMAIN_POLICY=known: solo proveedores conocidos (más los de EMAIL_ALLOWED_DOMAINS). */
export const knownProvidersOnly = () => process.env.EMAIL_DOMAIN_POLICY?.trim().toLowerCase() === "known";

const isKnown = (domain: string) => KNOWN_PROVIDERS.has(domain) || list("EMAIL_ALLOWED_DOMAINS").includes(domain);

const mxCheckEnabled = () => process.env.EMAIL_MX_CHECK?.trim().toLowerCase() !== "off";

const NO_MAIL = "Ese correo no existe o su dominio no recibe mensajes. Revisa que esté bien escrito.";
export const KNOWN_ONLY_MESSAGE = "Regístrate con un correo de Gmail, Outlook/Hotmail, Yahoo o iCloud, o continúa con Google.";

type Verdict = "ok" | "no-mail" | "disposable";
const cache = new Map<string, { verdict: Verdict; until: number }>();
const CACHE_MS = 60 * 60 * 1000;
const DNS_TIMEOUT_MS = 3000;
// Respuestas DNS que significan "este dominio no tiene correo" (lo demás es un fallo pasajero)
const MISSING = new Set(["ENOTFOUND", "ENODATA", "NXDOMAIN"]);

type Resolver = (domain: string) => Promise<{ exchange: string; priority: number }[]>;
let resolver: Resolver = resolveMx;
/** Solo para pruebas: sustituye la consulta DNS y vacía la caché. */
export function setMxResolver(fn: Resolver | null) {
  resolver = fn ?? resolveMx;
  cache.clear();
}

async function mxVerdict(domain: string): Promise<Verdict> {
  const hit = cache.get(domain);
  if (hit && hit.until > Date.now()) return hit.verdict;

  let verdict: Verdict;
  try {
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(Object.assign(new Error("dns timeout"), { code: "ETIMEOUT" })), DNS_TIMEOUT_MS).unref();
    });
    const records = await Promise.race([resolver(domain), timeout]);
    // "." como servidor = el dominio declara que no acepta correo (RFC 7505)
    const hosts = records.map((r) => r.exchange.trim().toLowerCase().replace(/\.$/, "")).filter(Boolean);
    if (hosts.length === 0) verdict = "no-mail";
    else if (hosts.some(isDisposableDomain)) verdict = "disposable";
    else verdict = "ok";
  } catch (err) {
    const code = (err as { code?: string }).code ?? "";
    // Un fallo pasajero del DNS no debe impedir registrarse: el código por correo sigue siendo obligatorio
    if (!MISSING.has(code)) return "ok";
    verdict = "no-mail";
  }
  cache.set(domain, { verdict, until: Date.now() + CACHE_MS });
  return verdict;
}

/** Rechaza (400) los correos que no pueden recibir el código o que vienen de un servicio temporal. */
export async function assertDeliverableEmail(email: string) {
  const domain = domainOf(email);
  if (isDisposableDomain(domain)) throw new AppError(DISPOSABLE_MESSAGE, 400);
  if (isKnown(domain)) return;
  if (knownProvidersOnly()) throw new AppError(KNOWN_ONLY_MESSAGE, 400);
  if (!mxCheckEnabled()) return;

  const verdict = await mxVerdict(domain);
  if (verdict === "no-mail") throw new AppError(NO_MAIL, 400);
  if (verdict === "disposable") throw new AppError(DISPOSABLE_MESSAGE, 400);
}
