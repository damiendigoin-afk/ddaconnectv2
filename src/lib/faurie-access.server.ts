import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { FAURIE_SITE_CODE } from "./faurie";

/** Autoriser avant toute lecture privilégiée du stockage des secrets. */
export async function authorizeFaurie(
  context: { supabase: SupabaseClient<Database>; userId: string },
  requestedSiteId?: string,
): Promise<string> {
  const sb = context.supabase;
  const [active, manager] = await Promise.all([
    sb.rpc("is_active_user", { _user_id: context.userId }),
    sb.rpc("has_role", { _user_id: context.userId, _role: "manager" }),
  ]);
  if (active.error || manager.error || active.data !== true || manager.data !== true)
    throw new Error("Accès réservé aux administrateurs actifs.");

  const { data: site, error } = await sb.from("sites").select("id, code, active")
    .eq("code", FAURIE_SITE_CODE).eq("active", true).maybeSingle();
  if (error || !site || (requestedSiteId !== undefined && requestedSiteId !== site.id))
    throw new Error("Faurie est limité au garage Castels pour cette étape.");
  const access = await sb.rpc("user_can_access_site", { _user_id: context.userId, _site_id: site.id });
  if (access.error || access.data !== true) throw new Error("Accès au garage Castels non autorisé.");
  return site.id;
}
/** Devis pneus interne : utilisateur actif ayant accès à Castels (pas de rôle admin requis), jamais d'autre site. */
export async function authorizeFaurieQuote(
  context: { supabase: SupabaseClient<Database>; userId: string },
  requestedSiteId: string,
): Promise<string> {
  const sb = context.supabase;
  const active = await sb.rpc("is_active_user", { _user_id: context.userId });
  if (active.error || active.data !== true) throw new Error("Compte inactif.");
  const { data: site, error } = await sb.from("sites").select("id, code, active")
    .eq("code", FAURIE_SITE_CODE).eq("active", true).maybeSingle();
  if (error || !site || requestedSiteId !== site.id) throw new Error("Faurie est limité au garage Castels.");
  const access = await sb.rpc("user_can_access_site", { _user_id: context.userId, _site_id: site.id });
  if (access.error || access.data !== true) throw new Error("Accès au garage Castels non autorisé.");
  return site.id;
}
