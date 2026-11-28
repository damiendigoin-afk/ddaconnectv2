import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeFaurieReference, validFaurieReference } from "./faurie-recipe";

const siteSchema = z.object({ siteId: z.string().uuid() }).strict();
const credentialsSchema = siteSchema.extend({
  username: z.string().trim().min(1).max(120),
  password: z.string().min(1).max(200).refine((s) => s.trim().length > 0, "Mot de passe requis"),
});

export const getFaurieSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { authorizeFaurie } = await import("./faurie-access.server");
    const siteId = await authorizeFaurie(context);
    const { readFaurieStatus } = await import("./faurie-store.server");
    return { siteId, ...await readFaurieStatus(siteId) };
  });

export const saveFaurieSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => credentialsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { authorizeFaurie } = await import("./faurie-access.server");
    const siteId = await authorizeFaurie(context, data.siteId);
    const { storeFaurieCredentials } = await import("./faurie-store.server");
    await storeFaurieCredentials(siteId, data.username, data.password, context.userId);
    return { ok: true };
  });

export const deleteFaurieSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => siteSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { authorizeFaurie } = await import("./faurie-access.server");
    const siteId = await authorizeFaurie(context, data.siteId);
    const { removeFaurieCredentials } = await import("./faurie-store.server");
    await removeFaurieCredentials(siteId);
    return { ok: true };
  });

export const testFaurieCatalogue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => siteSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { runFaurieRecipe } = await import("./faurie-recipe.server");
    return runFaurieRecipe(context, { siteId: data.siteId, action: "connection", reference: null, kind: null });
  });

export const searchFaurieReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => siteSchema.extend({
    kind: z.enum(["piece", "pneu"]),
    reference: z.string().max(120).transform(normalizeFaurieReference).refine(validFaurieReference, "Référence invalide"),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { runFaurieRecipe } = await import("./faurie-recipe.server");
    return runFaurieRecipe(context, { ...data, action: "search" });
  });
export const fetchFaurieTyreRows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => siteSchema.extend({
    width: z.string().regex(/^\d{3}$/), height: z.string().regex(/^\d{2}$/), diameter: z.string().regex(/^\d{2}$/),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { faurieTyreSearchForSite } = await import("./faurie-tyres.server");
    return faurieTyreSearchForSite(context, data);
  });
