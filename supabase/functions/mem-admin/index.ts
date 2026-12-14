// mem-admin: פעולות ניהול רגישות (איפוס סיסמה, איפוס אימות דו שלבי) - למנהלים עם אימות דו שלבי בלבד
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const j = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || ""; } catch { return ""; }
}
function jwtPayload(t: string): any {
  try { const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))); } catch { return {}; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return j({ error: "method" }, 405);
  const jwt = (req.headers.get("x-user-token") || req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false } });
  const { data: u, error: ue } = await admin.auth.getUser(jwt);
  if (ue || !u?.user) return j({ error: "unauthorized" }, 401);
  if (jwtPayload(jwt).aal !== "aal2") return j({ error: "mfa_required" }, 403);
  const { data: me } = await admin.from("mem_members").select("role,status,display_name").eq("user_id", u.user.id).maybeSingle();
  if (!me || me.status !== "approved" || !["owner", "admin"].includes(me.role)) return j({ error: "forbidden" }, 403);

  let body: any;
  try { body = await req.json(); } catch { return j({ error: "bad_json" }, 400); }
  const target = String(body.user_id || "");
  const { data: t } = await admin.from("mem_members").select("user_id,role,display_name").eq("user_id", target).maybeSingle();
  if (!t) return j({ error: "not_member" }, 404);

  const log = (action: string) => admin.from("mem_audit").insert({ actor: u.user.id, actor_name: me.display_name, action, table_name: "auth", row_id: target });

  if (body.action === "reset_password") {
    const pw = String(body.new_password || "");
    if (pw.length < 8) return j({ error: "weak_password" }, 400);
    const { error } = await admin.auth.admin.updateUserById(target, { password: pw });
    if (error) return j({ error: "failed", detail: error.message }, 500);
    await log("reset_password");
    return j({ ok: true });
  }
  if (body.action === "reset_mfa") {
    if (target === u.user.id) return j({ error: "self" }, 400);
    const { data: f, error } = await admin.auth.admin.mfa.listFactors({ userId: target });
    if (error) return j({ error: "failed", detail: error.message }, 500);
    for (const x of f?.factors || []) await admin.auth.admin.mfa.deleteFactor({ userId: target, id: x.id });
    await log("reset_mfa");
    return j({ ok: true, removed: (f?.factors || []).length });
  }
  return j({ error: "unknown_action" }, 400);
});
