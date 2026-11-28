import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { LockKeyhole, Save, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FaurieRecipe } from "@/components/FaurieRecipe";
import { FAURIE_BLOCKER, FAURIE_PORTAL } from "@/lib/faurie";
import { deleteFaurieSettings, getFaurieSettings, saveFaurieSettings } from "@/lib/faurie.functions";

export function FaurieSettings() {
  const load = useServerFn(getFaurieSettings);
  const save = useServerFn(saveFaurieSettings);
  const remove = useServerFn(deleteFaurieSettings);
  const q = useQuery({ queryKey: ["faurie-settings"], queryFn: () => load({}), retry: false });
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  async function run(action: () => Promise<unknown>, success: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await action();
      setEditing(false);
      setUsername("");
      toast.success(success);
      await q.refetch();
    } catch {
      toast.error("Action Faurie impossible. Vérifiez vos droits et réessayez.");
    } finally {
      setPassword("");
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="faurie-title" className="space-y-3 border-t border-border py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="faurie-title" className="flex items-center gap-2 text-sm font-extrabold uppercase">
          <LockKeyhole className="h-4 w-4 text-brand" /> Faurie AutoConnect — Castels
        </h2>
        <span className="text-xs font-semibold text-muted-foreground">
          {q.isPending ? "Chargement…" : q.isError ? "Statut indisponible" : q.data.configured ? "Accès enregistré" : "Accès non enregistré"}
        </span>
      </div>
      <a href={FAURIE_PORTAL} target="_blank" rel="noopener noreferrer" className="block break-all text-xs text-brand underline">
        {FAURIE_PORTAL}
      </a>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p>Consultation uniquement — Lalinde hors périmètre. Aucun panier, commande ou Top Prix.</p>
        <p>Catalogue authentifié : à vérifier avec « Tester la connexion ». {FAURIE_BLOCKER}</p>
        <p>Une réponse publique du portail ne prouve pas l’accès au catalogue Castels.</p>
      </div>
      {q.isError ? (
        <div role="alert" className="text-sm text-destructive">
          <p>Statut Faurie indisponible : vérifiez vos droits administrateur et l’accès à Castels.</p>
          <Button variant="outline" size="sm" onClick={() => void q.refetch()}>Réessayer</Button>
        </div>
      ) : q.data ? (
        <div className="space-y-3">
          {q.data.updatedAt ? <p className="text-xs text-muted-foreground">Identifiants enregistrés le {new Date(q.data.updatedAt).toLocaleString("fr-FR")} — connexion non vérifiée.</p> : null}
          {editing || !q.data.configured ? (
            <form className="grid max-w-lg gap-3" autoComplete="off" onSubmit={(event) => {
              event.preventDefault();
              const siteId = q.data?.siteId;
              if (!siteId) return;
              void run(() => save({ data: { siteId, username, password } }), "Identifiants Faurie enregistrés, connexion non vérifiée.");
            }}>
              <label className="space-y-1 text-xs">Utilisateur portail Castels
                <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" maxLength={120} disabled={busy} required />
              </label>
              <label className="space-y-1 text-xs">Mot de passe portail Castels
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" maxLength={200} disabled={busy} required />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" disabled={busy || !username.trim() || !password.trim()}><Save />{busy ? "Enregistrement…" : "Enregistrer les identifiants"}</Button>
                {q.data.configured ? <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(false); setUsername(""); setPassword(""); }}>Annuler</Button> : null}
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(true)}><Pencil />Modifier les identifiants</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => {
                const siteId = q.data?.siteId;
                if (siteId && window.confirm("Supprimer les identifiants Faurie de Castels ?"))
                  void run(() => remove({ data: { siteId } }), "Identifiants Faurie supprimés.");
              }}><Trash2 />Supprimer</Button>
            </div>
          )}
          <FaurieRecipe key={`${q.data.siteId}:${q.data.updatedAt ?? "absent"}`} siteId={q.data.siteId} />
        </div>
      ) : null}
    </section>
  );
}