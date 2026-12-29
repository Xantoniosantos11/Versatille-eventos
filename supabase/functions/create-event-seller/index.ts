import { createClient } from "npm:@supabase/supabase-js@2";
type SellerBody = {
  event_id?: string;
  full_name?: string;
  username?: string;
  password?: string;
  // "VENDEDOR" (padrão) cria garçom vinculado em event_sellers.
  // "ORGANIZACAO" cria acesso de organização vinculado em event_access.
  access_type?: string;
};
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function getKey(mapName: string): string {
  const raw = Deno.env.get(mapName);
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    // Formato mapa JSON: {"default":"sb_..."}.
    if (parsed && typeof parsed === "object") return String(parsed.default ?? "").trim();
    // String JSON simples, ex.: "\"sb_publishable_...\"".
    if (typeof parsed === "string") return parsed.trim();
    return "";
  } catch {
    // Fallback: variável configurada como string plana (sb_publishable_... / sb_secret_...).
    return raw.trim();
  }
}
export default {
  async fetch(req: Request) {
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
    try {
      const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
      const publishableKey = getKey("SUPABASE_PUBLISHABLE_KEYS");
      const secretKey = getKey("SUPABASE_SECRET_KEYS");
      if (!supabaseUrl || !publishableKey || !secretKey) {
        console.error("Supabase environment variables are missing.");
        return json({ error: "Configuração interna do servidor incompleta." }, 500);
      }
      const authHeader = req.headers.get("Authorization") ?? "";
      if (!authHeader.toLowerCase().startsWith("bearer ")) {
        return json({ error: "Sessão inválida. Faça login novamente como ADM." }, 401);
      }
      const token = authHeader.slice(7).trim();
      if (!token) return json({ error: "Sessão inválida. Faça login novamente como ADM." }, 401);
      // Validate the caller directly against Supabase Auth.
      // This supports the project's current asymmetric ES256 access tokens.
      const userClient = createClient(supabaseUrl, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData, error: userError } = await userClient.auth.getUser(token);
      if (userError || !userData.user) {
        console.error("auth.getUser:", userError);
        return json({ error: "Sessão inválida. Faça login novamente como ADM." }, 401);
      }
      const requesterId = userData.user.id;
      // Server-only client. The secret key must never be exposed to the browser.
      const admin = createClient(supabaseUrl, secretKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: requesterProfile, error: profileError } = await admin
        .from("profiles")
        .select("id, role, active")
        .eq("id", requesterId)
        .maybeSingle();
      if (profileError) {
        console.error("profile lookup:", profileError);
        return json({ error: "Erro ao consultar perfil ADM." }, 500);
      }
      if (!requesterProfile || requesterProfile.role !== "ADM" || requesterProfile.active !== true) {
        return json({ error: "Apenas ADM pode criar vendedores." }, 403);
      }
      let body: SellerBody;
      try {
        body = await req.json();
      } catch {
        return json({ error: "Dados inválidos." }, 400);
      }
      const eventId = String(body.event_id ?? "").trim();
      const fullName = String(body.full_name ?? "").trim();
      const username = String(body.username ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const accessTypeRaw = String(body.access_type ?? "VENDEDOR").trim().toUpperCase();
      if (!eventId || !fullName || !username || !password) {
        return json({ error: "Preencha todos os campos." }, 400);
      }
      if (accessTypeRaw !== "VENDEDOR" && accessTypeRaw !== "ORGANIZACAO") {
        return json({ error: "Tipo de acesso inválido. Use VENDEDOR ou ORGANIZACAO." }, 400);
      }
      const accessType = accessTypeRaw;
      if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
        return json({ error: "Usuário inválido. Use 3 a 40 caracteres: letras, números, ponto, hífen ou sublinhado." }, 400);
      }
      if (password.length < 6) {
        return json({ error: "A senha precisa ter pelo menos 6 caracteres." }, 400);
      }
      const { data: event, error: eventError } = await admin
        .from("events")
        .select("id, name, status")
        .eq("id", eventId)
        .maybeSingle();
      if (eventError) {
        console.error("event lookup:", eventError);
        return json({ error: "Erro ao consultar o evento." }, 500);
      }
      if (!event) return json({ error: "Evento não encontrado." }, 404);
      if (event.status !== "ABERTO") {
        return json({ error: "O acesso só pode ser criado em evento ABERTO." }, 400);
      }
      const email = `${username}@login.versatille-eventos.local`;
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role: accessType,
          login_type: accessType === "ORGANIZACAO" ? "event_organization" : "event_seller",
        },
      });
      if (createError || !created.user) {
        console.error("create auth user:", createError);
        const msg = createError?.message ?? "";
        if (/already registered|already exists|duplicate/i.test(msg)) {
          return json({ error: "Esse usuário já existe. Escolha outro." }, 409);
        }
        return json({ error: createError?.message || "Não foi possível criar o usuário." }, 400);
      }
      const sellerId = created.user.id;
      const { error: profileUpsertError } = await admin.from("profiles").upsert(
        {
          id: sellerId,
          full_name: fullName,
          role: accessType,
          active: true,
        },
        { onConflict: "id" },
      );
      if (profileUpsertError) {
        console.error("profile upsert:", profileUpsertError);
        await admin.auth.admin.deleteUser(sellerId);
        return json({ error: "Não foi possível criar o perfil do usuário." }, 500);
      }
      // Vínculo por tipo: garçom -> event_sellers; organização -> event_access.
      const linkTable = accessType === "ORGANIZACAO" ? "event_access" : "event_sellers";
      const { error: linkError } = await admin.from(linkTable).insert({
        event_id: eventId,
        user_id: sellerId,
        active: true,
      });
      if (linkError) {
        console.error("event link insert:", linkError);
        await admin.auth.admin.deleteUser(sellerId);
        if (linkError.code === "23505") {
          return json({ error: "Esse usuário já está vinculado a este evento." }, 409);
        }
        return json({ error: "Não foi possível vincular o usuário ao evento." }, 500);
      }
      const { error: auditError } = await admin.from("audit_logs").insert({
        user_id: requesterId,
        event_id: eventId,
        action: accessType === "ORGANIZACAO" ? "CREATE_EVENT_ACCESS" : "CREATE_EVENT_SELLER",
        details: { seller_id: sellerId, username, full_name: fullName, access_type: accessType },
      });
      if (auditError) console.error("audit log:", auditError);
      return json({ success: true, seller_id: sellerId, username, event_id: eventId, access_type: accessType });
    } catch (error) {
      console.error("create-event-seller fatal:", error);
      return json({ error: "Erro interno ao criar o acesso." }, 500);
    }
  },
};
