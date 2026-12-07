// All roadmap content is paid: it is loaded from Supabase (premium_content) after purchase.
const DISCLAIMER = "Based on my personal experience sponsoring myself through my startup, MeOH. Not legal, tax or immigration advice. Confirm every step with your DSO, an immigration attorney and a CPA.";

const SUPABASE_ESM = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
const cfg = window.APP_CONFIG || {};
const DEMO = !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY;
const LS_PROGRESS = "ssr-progress-v1";
const PRICE = String(cfg.PRICE_USD || "50").replace(/\.00$/, "");

const state = { sb: null, user: null, access: false, premium: null, done: new Set(), screen: "" };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const P = () => state.premium || {};
const STEPS = () => P().stepList || [];
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg, ms = 3000) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), ms);
}

// ---------- Screens ----------

function show(screen) {
  state.screen = screen;
  for (const s of ["auth", "pay", "app"]) $(`#screen-${s}`).hidden = s !== screen;
  $$("[data-email]").forEach((el) => (el.textContent = state.user?.email || ""));
  if (screen === "pay") renderPayPal();
  if (screen === "app") renderApp();
}

function route() {
  if (DEMO) {
    const v = new URLSearchParams(location.search).get("view"); // ?view=login | ?view=pay to preview
    return show(v === "login" || !state.premium ? "auth" : v === "pay" ? "pay" : "app");
  }
  if (!state.user) return show("auth");
  show(state.access ? "app" : "pay");
}

// ---------- Roadmap ----------

function items() {
  return STEPS().flatMap((s) => state.premium?.steps?.[s.id]?.checklist || []);
}

function renderProgress() {
  const all = items();
  const done = all.filter((i) => state.done.has(i.id)).length;
  const pct = all.length ? Math.round((done / all.length) * 100) : 0;
  const next = all.find((i) => !state.done.has(i.id));
  $("#progress").innerHTML = `
    <div class="row"><strong>${done} of ${all.length} done</strong><span>${pct}%</span></div>
    <div class="track"><span style="width:${pct}%"></span></div>
    ${next ? `<p class="next">Next: ${esc(next.text)}</p>` : ""}`;
  for (const s of STEPS()) {
    const list = state.premium?.steps?.[s.id]?.checklist || [];
    const n = list.filter((i) => state.done.has(i.id)).length;
    const el = document.getElementById(`step-${s.id}`);
    if (!el) continue;
    el.querySelector(".count").textContent = `${n}/${list.length}`;
    el.classList.toggle("done", list.length > 0 && n === list.length);
  }
}

function stepBody(s) {
  const d = state.premium?.steps?.[s.id] || {};
  const list = (d.checklist || []).map((i) => `
    <li><label><input type="checkbox" data-item="${esc(i.id)}" ${state.done.has(i.id) ? "checked" : ""}>
    <span><span class="t">${esc(i.text)}</span>${i.note ? `<span class="n">${esc(i.note)}</span>` : ""}</span></label></li>`).join("");
  const fees = (d.fees || []).map(([a, b, c]) => `<tr><td>${esc(a)}</td><td class="c">${esc(b)}</td><td class="m">${esc(c)}</td></tr>`).join("");
  return `
    <p>${esc(s.summary)}</p>
    ${d.timeline ? `<div class="label">Timeline</div><div class="note-box">${esc(d.timeline)}</div>` : ""}
    ${list ? `<div class="label">Checklist</div><ul class="checklist">${list}</ul>` : ""}
    ${fees ? `<div class="label">Fees (estimates)</div><table>${fees}</table>` : ""}
    ${(d.tips || []).length ? `<div class="label">Tips</div>${d.tips.map((t) => `<p class="tip">${esc(t)}</p>`).join("")}` : ""}
    ${d.authorNote ? `<div class="label">From my experience</div><div class="note-box">${esc(d.authorNote)}</div>` : ""}`;
}

function renderRoadmap() {
  const byId = Object.fromEntries(STEPS().map((s) => [s.id, s]));
  $("#roadmap").innerHTML = (P().phases || []).map((p) => `
    <div class="phase">
      <p class="phase-head">${esc(p.label)}<b>${esc(p.title)}</b></p>
      ${p.steps.map((id) => byId[id]).map((s) => `
        <details class="step" id="step-${s.id}">
          <summary>
            <span class="num">${s.num}</span>
            <span><div class="step-title">${esc(s.title)}</div><div class="step-meta">${esc(s.duration)} · ${esc(s.cost)}</div></span>
            <span class="count"></span>
          </summary>
          <div class="step-body">${stepBody(s)}</div>
        </details>`).join("")}
    </div>`).join("");
  renderProgress();
}

function renderToolkit() {
  const p = state.premium || {};
  $("#toolkit").innerHTML = `
    <div class="block"><h2>Deadlines</h2><div class="rows">${(p.calendar || []).map(([w, t]) => `<div><b>${esc(w)}</b><span>${esc(t)}</span></div>`).join("")}</div></div>
    <div class="block"><h2>Mistakes to avoid</h2><div class="rows">${(p.pitfalls || []).map(([t, d]) => `<div><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join("")}</div></div>
    <div class="block"><h2>Templates</h2>${(p.templates || []).map((t, i) => `
      <details class="tpl"><summary>${esc(t.title)}<button class="link" type="button" data-copy="${i}">Copy</button></summary><pre>${esc(t.body)}</pre></details>`).join("")}</div>`;
}

function renderGlossary() {
  const q = $("#glossary-search").value.trim().toLowerCase();
  const list = (P().glossary || []).filter((g) => !q || (g.term + " " + g.def).toLowerCase().includes(q));
  $("#glossary").innerHTML = list.map((g) => `<div class="term"><b>${esc(g.term)}</b><p>${esc(g.def)}</p></div>`).join("") || `<p class="sub">No matches.</p>`;
}

function renderRules() {
  const q = (x) => `<p class="q">“${esc(x.text)}”</p><a class="src" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.source)}</a>`;
  $("#rules").innerHTML = `
    <div class="block rule"><h2>OPT (12 months): self-employment allowed</h2>
      <ul><li>Your own company can be your OPT employer. The business must relate to your degree.</li><li>Max 90 days unemployment.</li></ul>
      ${(P().quotes?.opt || []).map(q).join("")}</div>
    <div class="block rule"><h2>STEM OPT (24 months): needs a real employer</h2>
      <ul><li>A startup can employ you, but not self-employment or a sole proprietorship.</li><li>Bona fide employer-employee relationship, E-Verify, EIN, 20+ hrs/week.</li><li>Someone else signs your I-983 employer attestations.</li></ul>
      ${(P().quotes?.stem || []).map(q).join("")}</div>`;
}

function renderApp() {
  $("#demo-flag").hidden = !DEMO;
  $("#signout").hidden = DEMO;
  renderRoadmap();
  renderToolkit();
  renderGlossary();
  renderRules();
}

// ---------- Data ----------

async function loadAccess() {
  if (!state.user) { state.access = false; state.premium = null; state.done = new Set(); return; }
  const { data, error } = await state.sb.from("premium_content").select("body").eq("id", "v1").maybeSingle();
  if (error) console.error(error);
  state.access = !!data;
  state.premium = data?.body ?? null;
  if (state.access) {
    const { data: rows } = await state.sb.from("progress").select("item_id");
    state.done = new Set((rows || []).map((r) => r.item_id));
  }
}

async function setItem(id, checked) {
  checked ? state.done.add(id) : state.done.delete(id);
  renderProgress();
  if (DEMO) { try { localStorage.setItem(LS_PROGRESS, JSON.stringify([...state.done])); } catch { /* ignore */ } return; }
  const { error } = checked
    ? await state.sb.from("progress").upsert({ item_id: id }, { onConflict: "user_id,item_id" })
    : await state.sb.from("progress").delete().eq("item_id", id);
  if (error) {
    checked ? state.done.delete(id) : state.done.add(id);
    const box = document.querySelector(`[data-item="${CSS.escape(id)}"]`);
    if (box) box.checked = !checked;
    renderProgress();
    toast("Couldn't save. Try again.");
  }
}

// ---------- Auth (email one-time code; same flow for sign up and log in) ----------

function setupAuth() {
  let email = "";
  const msg = (t, err = false) => { const m = $("#auth-msg"); m.textContent = t; m.classList.toggle("err", err); };
  const step = (code) => { $("#step-email").hidden = code; $("#step-code").hidden = !code; msg(""); };

  $("#auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!$("#step-email").hidden) {
      email = $("#auth-email").value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return msg("Enter a valid email.", true);
      if (DEMO) return msg("Demo mode: add Supabase keys in config.js to enable login.", true);
      $("#auth-send").disabled = true;
      const { error } = await state.sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      $("#auth-send").disabled = false;
      if (error) return msg(error.message, true);
      $("#auth-sent-to").textContent = email;
      step(true);
      $("#auth-code").focus();
    } else {
      const token = $("#auth-code").value.replace(/\D/g, "");
      if (token.length < 6) return msg("Enter the code from the email.", true);
      $("#auth-verify").disabled = true;
      const { error } = await state.sb.auth.verifyOtp({ email, token, type: "email" });
      $("#auth-verify").disabled = false;
      if (error) return msg(error.message, true);
      $("#auth-code").value = "";
      step(false);
    }
  });
  $("#auth-back").addEventListener("click", () => step(false));
}

// ---------- Payment (PayPal Business, verified server-side) ----------

async function callPayPalFn(body) {
  const { data, error } = await state.sb.functions.invoke("paypal", { body });
  if (error) {
    let detail = "";
    try { detail = (await error.context?.json())?.error || ""; } catch { /* no body */ }
    throw new Error(detail || error.message);
  }
  return data;
}

let paypalRendered = false;
async function renderPayPal() {
  const msg = (t, err = false) => { const m = $("#pay-msg"); m.textContent = t; m.classList.toggle("err", err); };
  if (paypalRendered) return;
  if (DEMO || !cfg.PAYPAL_CLIENT_ID) return msg("PayPal isn't configured yet (PAYPAL_CLIENT_ID in config.js).", true);
  paypalRendered = true;
  try {
    if (!window.paypal) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(cfg.PAYPAL_CLIENT_ID)}&currency=USD&intent=capture`;
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    await window.paypal.Buttons({
      style: { layout: "vertical", shape: "rect", label: "pay", height: 45 },
      createOrder: async () => (await callPayPalFn({ action: "create" })).id,
      onApprove: async ({ orderID }) => {
        msg("Confirming payment…");
        try {
          await callPayPalFn({ action: "capture", orderID });
          await loadAccess();
          route();
        } catch (e) {
          msg(`Couldn't confirm payment: ${e.message}`, true);
        }
      },
      onError: () => msg("PayPal had a problem. Please try again.", true),
    }).render("#paypal-buttons");
  } catch (e) {
    paypalRendered = false;
    msg("Couldn't load PayPal. Check your connection or ad blocker.", true);
  }
}

// ---------- Events & boot ----------

function setupEvents() {
  $$("[data-price]").forEach((el) => (el.textContent = PRICE));
  const a = cfg.AUTHOR || {};
  const footer = `${esc(DISCLAIMER)} Built by ${esc(a.name)} · <a href="${esc(a.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>`;
  $$("[data-foot]").forEach((el) => (el.innerHTML = footer));

  $("#tabs").addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]")?.dataset.tab;
    if (!tab) return;
    $$("#tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    $$("[data-view]").forEach((v) => (v.hidden = v.dataset.view !== tab));
    window.scrollTo(0, 0);
  });
  $("#roadmap").addEventListener("change", (e) => { const id = e.target.dataset?.item; if (id) setItem(id, e.target.checked); });
  $("#glossary-search").addEventListener("input", renderGlossary);
  $("#toolkit").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b) return;
    e.preventDefault();
    try { await navigator.clipboard.writeText(state.premium.templates[+b.dataset.copy].body); toast("Copied."); }
    catch { toast("Couldn't copy."); }
  });
  document.addEventListener("click", async (e) => {
    if (e.target.closest("[data-signout]") && state.sb) await state.sb.auth.signOut();
  });
}

async function init() {
  setupEvents();
  setupAuth();

  if (DEMO) {
    state.access = true;
    try { state.done = new Set(JSON.parse(localStorage.getItem(LS_PROGRESS) || "[]")); } catch { /* ignore */ }
    try { const r = await fetch("private/premium-content.json", { cache: "no-store" }); if (r.ok) state.premium = await r.json(); } catch { /* ignore */ }
    return route();
  }

  const { createClient } = await import(SUPABASE_ESM);
  state.sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const { data: { session } } = await state.sb.auth.getSession();
  state.user = session?.user ?? null;
  await loadAccess();
  route();
  state.sb.auth.onAuthStateChange((_e, session) => {
    const next = session?.user ?? null;
    if (next?.id === state.user?.id) return;
    state.user = next;
    // Defer: calling Supabase inside this callback can deadlock the auth lock.
    setTimeout(async () => { await loadAccess(); route(); }, 0);
  });
}

init().catch((e) => { console.error(e); toast("Something went wrong. Please refresh."); });
