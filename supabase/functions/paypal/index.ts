// Supabase Edge Function: PayPal Business checkout for lifetime access.
//
//   POST { action: "create" }               -> { id }    creates a $PRICE order tied to the signed-in user
//   POST { action: "capture", orderID }      -> { ok }    captures it server-side, verifies, grants access
//
// The browser never decides the price or whether a payment succeeded: this function does,
// using the PayPal client SECRET that only lives in Supabase secrets.
//
// Secrets to set (supabase secrets set ...):
//   PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV=sandbox|live, ALLOWED_ORIGINS=https://you.github.io
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const PRICE = "50.00";
const CURRENCY = "USD";
const PRODUCT = "Self-Sponsor Roadmap: lifetime access";
const PAYPAL_API = Deno.env.get("PAYPAL_ENV") === "live"
  ? "https://api-m.paypal.com"
  : "https://api-m.sandbox.paypal.com";
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",").map((s) => s.trim()).filter(Boolean);

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const allow = ALLOWED_ORIGINS.length === 0 ? "*" : ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

async function paypalAccessToken(): Promise<string> {
  const id = Deno.env.get("PAYPAL_CLIENT_ID");
  const secret = Deno.env.get("PAYPAL_CLIENT_SECRET");
  if (!id || !secret) throw new Error("PayPal credentials are not configured");
  const r = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${id}:${secret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error(`PayPal auth failed (${r.status})`);
  return (await r.json()).access_token;
}

Deno.serve(async (req) => {
  const headers = { ...corsHeaders(req), "Content-Type": "application/json" };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Please sign in first." }, 401);

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { action, orderID } = await req.json().catch(() => ({}));

    const token = await paypalAccessToken();
    const paypal = (path: string, init: RequestInit = {}) =>
      fetch(`${PAYPAL_API}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
      });

    if (action === "create") {
      const { data: existing } = await admin.from("purchases")
        .select("order_id").eq("user_id", user.id).eq("status", "COMPLETED").limit(1);
      if (existing?.length) return json({ error: "You already have lifetime access." }, 409);

      const r = await paypal("/v2/checkout/orders", {
        method: "POST",
        headers: { "PayPal-Request-Id": crypto.randomUUID() },
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [{
            amount: { currency_code: CURRENCY, value: PRICE },
            custom_id: user.id,
            description: PRODUCT,
          }],
          application_context: { shipping_preference: "NO_SHIPPING", brand_name: "Self-Sponsor Roadmap" },
        }),
      });
      const order = await r.json();
      if (!r.ok) {
        console.error("create failed", order);
        return json({ error: "Could not start the PayPal checkout." }, 502);
      }
      return json({ id: order.id });
    }

    if (action === "capture") {
      if (typeof orderID !== "string" || !/^[A-Z0-9]{8,40}$/.test(orderID)) return json({ error: "Invalid order." }, 400);

      let r = await paypal(`/v2/checkout/orders/${orderID}/capture`, {
        method: "POST",
        headers: { "PayPal-Request-Id": `capture-${orderID}` }, // idempotent retries
      });
      let order = await r.json();
      if (!r.ok) {
        if (order?.details?.[0]?.issue === "ORDER_ALREADY_CAPTURED") {
          r = await paypal(`/v2/checkout/orders/${orderID}`);
          order = await r.json();
        } else {
          console.error("capture failed", order);
          return json({ error: order?.details?.[0]?.description ?? "PayPal could not complete the payment." }, 402);
        }
      }

      const unit = order.purchase_units?.[0];
      const capture = unit?.payments?.captures?.[0];
      const customId = capture?.custom_id ?? unit?.custom_id;

      if (customId !== user.id) return json({ error: "This payment belongs to a different account." }, 403);
      if (capture?.status === "PENDING") {
        return json({ error: "PayPal marked the payment as pending. Access will be granted once it clears." }, 402);
      }
      const ok = order.status === "COMPLETED" && capture?.status === "COMPLETED" &&
        capture?.amount?.value === PRICE && capture?.amount?.currency_code === CURRENCY;
      if (!ok) return json({ error: "Payment not completed." }, 402);

      const { error } = await admin.from("purchases").upsert({
        order_id: orderID,
        capture_id: capture.id,
        user_id: user.id,
        email: user.email,
        payer_email: order.payer?.email_address ?? null,
        amount: Number(PRICE),
        currency: CURRENCY,
        status: "COMPLETED",
      }, { onConflict: "order_id" });
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Server error. Please try again." }, 500);
  }
});
