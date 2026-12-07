// Public configuration. Everything in this file is safe to commit and ship to the browser.
// NEVER put the Supabase service-role key or the PayPal client SECRET here.
//
// Leave SUPABASE_URL empty to run in local "demo mode" (everything unlocked, progress saved
// in this browser only, premium content loaded from private/premium-content.json if present).

window.APP_CONFIG = {
  SUPABASE_URL: "",          // e.g. "https://abcdefgh.supabase.co"
  SUPABASE_ANON_KEY: "",     // the "anon" / "publishable" key (public by design; RLS protects data)
  PAYPAL_CLIENT_ID: "",      // PayPal REST app Client ID (public). Sandbox ID for testing, Live ID for launch.
  PRICE_USD: "50.00",        // display only — the real price is enforced in supabase/functions/paypal

  AUTHOR: {
    name: "Your Name",                                   // TODO: your name
    title: "Founder of MeOH · sponsored my own STEM OPT",
    linkedin: "https://www.linkedin.com/in/your-handle/", // TODO: your LinkedIn URL
    photo: "",                                           // optional: URL to a headshot
  },
};
