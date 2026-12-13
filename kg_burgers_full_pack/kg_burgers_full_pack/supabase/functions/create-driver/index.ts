import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const respond = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return respond({ error: "Server configuration missing" }, 500);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return respond({ error: "Login required" }, 401);
  const token = authHeader.replace("Bearer ", "");
  const authClient = createClient(supabaseUrl, anonKey);
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Invalid login" }, 401);

  const adminClient = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: adminProfile, error: adminError } = await adminClient.from("profiles")
    .select("role,is_active").eq("id", authData.user.id).maybeSingle();
  if (adminError || !adminProfile || adminProfile.role !== "admin" || !adminProfile.is_active)
    return respond({ error: "Admin permission required" }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return respond({ error: "Invalid JSON" }, 400); }
  const full_name = String(body.full_name ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const preferred_language = body.preferred_language === "si" ? "si" : "en";
  const vehicle_id = body.vehicle_id ? String(body.vehicle_id) : null;
  if (!full_name || !email || !password) return respond({ error: "Name, email and password are required" }, 400);
  if (password.length < 8) return respond({ error: "Password must contain at least 8 characters" }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond({ error: "Invalid email address" }, 400);
  if (vehicle_id) {
    const { data: vehicle, error } = await adminClient.from("vehicles").select("id").eq("id", vehicle_id).eq("is_active", true).maybeSingle();
    if (error || !vehicle) return respond({ error: "Vehicle not found or inactive" }, 400);
  }

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({ email, password, email_confirm: true });
  if (createError || !created.user) return respond({ error: createError?.message ?? "Could not create account" }, 400);
  const userId = created.user.id;
  const { error: profileError } = await adminClient.from("profiles").insert({
    id: userId, full_name, phone: phone || null, role: "driver", preferred_language, is_active: true,
  });
  if (profileError) {
    await adminClient.auth.admin.deleteUser(userId);
    return respond({ error: "Profile creation failed: " + profileError.message }, 500);
  }
  const { data: driver, error: driverError } = await adminClient.from("drivers").insert({
    profile_id: userId, vehicle_id, is_active: true, archived_at: null,
  }).select("id").single();
  if (driverError) {
    await adminClient.from("profiles").delete().eq("id", userId);
    await adminClient.auth.admin.deleteUser(userId);
    return respond({ error: "Driver creation failed: " + driverError.message }, 500);
  }
  return respond({ success: true, message: "Driver account created successfully", driver_id: driver.id, profile_id: userId, email });
});
