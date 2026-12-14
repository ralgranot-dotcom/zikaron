// mem-join: יצירת חשבון לבן משפחה שקיבל קישור הזמנה תקף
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return j({ error: "method" }, 405);
  let body: any;
  try { body = await req.json(); } catch { return j({ error: "bad_json" }, 400); }
  const token = String(body.token || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!token || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return j({ error: "invalid_input" }, 400);
  if (password.length < 8) return j({ error: "weak_password" }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false } });
  const { data: inv } = await admin.from("mem_invites").select("id,revoked,used_at,expires_at").eq("token", token).maybeSingle();
  if (!inv || inv.revoked || inv.used_at || new Date(inv.expires_at) < new Date()) return j({ error: "invite_invalid" }, 400);

  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) {
    const msg = (error.message || "").toLowerCase();
    if (msg.includes("already") || msg.includes("exists") || (error as any).status === 422) return j({ error: "exists" }, 409);
    return j({ error: "create_failed", detail: error.message }, 500);
  }
  return j({ ok: true });
});
