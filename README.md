# Self-Sponsor Roadmap

A milestone roadmap + checklist web app for international students who want to sponsor their own
OPT (12 months) and STEM OPT (24 months) through their own Delaware C-Corp startup.
Based on my experience with MeOH. **Not legal advice.**

- Sign up / log in with an emailed code → pay $50 once with PayPal → full roadmap access for life.
- All content (roadmap, checklists, glossary, rules, templates) lives in Supabase and is served only to paying accounts.

## How it's built (and why it's secure on GitHub Pages)

| Piece | Where | Secret? |
|---|---|---|
| Static site (`index.html`, `assets/`, `config.js`) | GitHub Pages | No, public by design |
| Email one-time-code login | Supabase Auth | — |
| All content | Supabase table `premium_content`, readable only if `purchases` has a COMPLETED row for you (Postgres RLS) | Never in the repo (`private/` is gitignored) |
| Payment | PayPal Business, order created **and captured server-side** in `supabase/functions/paypal` | PayPal secret lives only in Supabase secrets |
| Checklist progress | Supabase table `progress` (RLS: own rows only) | — |

GitHub Pages only hosts public files, so nothing paid or secret goes there. The browser can't unlock
content by faking a payment: only the edge function (holding the PayPal secret + Supabase service key)
can write to `purchases`, and it verifies amount, currency, status and that the order belongs to the
signed-in user. Honest caveat: a paying user can still copy what they see. That's true of any content site.

## Run locally (demo mode)

```powershell
node scripts/serve.mjs
```

Open http://localhost:5173. With empty keys in `config.js` it runs in demo mode: content read from your local
`private/premium-content.json`, progress saved in the browser. Preview the other screens with `?view=login` or `?view=pay`.
## Go live

### 1. Personalize
- `config.js`: your name, LinkedIn URL, optional photo.
- `private/premium-content.json`: each step has an empty `"authorNote"`. Add your real experience
  (what Harvard Business Services and Dentons cost you, how long things took). It shows as "From my experience".
- Re-check every fee and rule before launch. They change.

### 2. Supabase (free tier is fine)
1. Create a project at supabase.com.
2. SQL Editor → run `supabase/schema.sql`.
3. `node scripts/make-premium-seed.mjs` → paste `private/premium-seed.sql` into the SQL Editor and run it.
   Repeat whenever you edit the premium content.
4. **Authentication → Email templates:** edit **Magic Link** *and* **Confirm signup** so they send a code, e.g.
   `<h2>Your sign-in code</h2><p>{{ .Token }}</p>`.
5. **Authentication → URL configuration:** set Site URL to your GitHub Pages URL.
6. **Authentication → SMTP:** set up custom SMTP (Resend, Postmark, SES…). Supabase's built-in email
   is heavily rate limited and only meant for testing.
7. Copy the project URL and **anon/publishable** key into `config.js`.

### 3. PayPal Business
1. developer.paypal.com → Apps & Credentials → create a REST app (Sandbox first, then Live).
2. Put the **Client ID** in `config.js` (`PAYPAL_CLIENT_ID`).
3. Deploy the function and set secrets (needs the Supabase CLI):

```powershell
supabase login
```
```powershell
supabase link --project-ref YOUR_PROJECT_REF
```
```powershell
supabase secrets set PAYPAL_CLIENT_ID=xxx PAYPAL_CLIENT_SECRET=yyy PAYPAL_ENV=sandbox ALLOWED_ORIGINS=https://YOUR_USER.github.io
```
```powershell
supabase functions deploy paypal
```

4. Test with a PayPal sandbox buyer account. When it works, swap to Live credentials and `PAYPAL_ENV=live`.
   The real price is the `PRICE` constant in `supabase/functions/paypal/index.ts`; `PRICE_USD` in
   `config.js` is display only. Keep them in sync.

### 4. GitHub Pages
Push the repo (the `private/` folder stays local thanks to `.gitignore`), then
Settings → Pages → Deploy from branch → `main` / root. A custom domain works too.

### Admin
`supabase/schema.sql` ends with SQL snippets to comp a free account, revoke after a refund,
and count sales. Refunds themselves are issued in your PayPal Business dashboard.

## Sources for the quoted rules
- DHS Study in the States, *International Students and Entrepreneurship*
- 8 CFR 214.2(f)(10)(ii)(C) and (E) (via Cornell LII)
- STEM OPT Final Rule, 81 Fed. Reg. 13040 (Mar. 11, 2016)
