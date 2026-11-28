/** Même coffre chiffré qu'IXELLIO/Districash, clé distincte par garage ; aucun déchiffrement ni réseau. */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptSecret } from "./crypto.server";
import { faurieProvider } from "./faurie";

export async function readFaurieStatus(siteId: string) {
  const { data, error } = await supabaseAdmin.from("integration_credentials")
    .select("updated_at").eq("provider", faurieProvider(siteId)).maybeSingle();
  if (error) throw new Error("Lecture du statut Faurie impossible.");
  return { configured: Boolean(data), updatedAt: data?.updated_at ?? null };
}

export async function storeFaurieCredentials(siteId: string, username: string, password: string, userId: string) {
  // Ne jamais propager d'erreur brute du chiffrement ou du stockage.
  try {
    const { error } = await supabaseAdmin.from("integration_credentials").upsert({
      provider: faurieProvider(siteId),
      username_enc: encryptSecret(username),
      password_enc: encryptSecret(password),
      updated_by: userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: "provider" });
    if (error) throw new Error("storage");
  } catch {
    throw new Error("Enregistrement sécurisé Faurie impossible.");
  }
}

export async function removeFaurieCredentials(siteId: string) {
  const { error } = await supabaseAdmin.from("integration_credentials")
    .delete().eq("provider", faurieProvider(siteId));
  if (error) throw new Error("Suppression des identifiants Faurie impossible.");
}