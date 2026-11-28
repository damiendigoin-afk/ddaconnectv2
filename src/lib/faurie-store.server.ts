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
/** Déchiffrement serveur uniquement, pour la session Faurie ; jamais renvoyé ni journalisé. */
export async function readFaurieCredentials(siteId: string): Promise<{ username: string; password: string } | null> {
  const { decryptSecret } = await import("./crypto.server");
  const { data, error } = await supabaseAdmin.from("integration_credentials")
    .select("username_enc,password_enc").eq("provider", faurieProvider(siteId)).maybeSingle();
  if (error) throw new Error("Lecture des accès Faurie impossible.");
  if (!data?.username_enc || !data.password_enc) return null;
  try { return { username: decryptSecret(data.username_enc), password: decryptSecret(data.password_enc) }; }
  catch { throw new Error("Accès Faurie illisibles : à ré-enregistrer."); }
}
