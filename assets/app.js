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
// Content shape (premium_content.body):
//   reference: [{ id, title, body: [paragraph], points?: [string], quotes?: [{ text, source, url }] }]
//   steps:     [{ id, num, title, summary, timeline, fees: [[item, cost, note]], checklist: [{ id, text, note }], tips: [], authorNote }]

const STEPS = () => P().steps || [];
const stepDone = (s) => (s.checklist || []).every((i) => state.done.has(i.id));
// A step unlocks only when every step before it is fully checked off.
const unlockedCount = () => { const st = STEPS(); let n = 1; while (n < st.length && stepDone(st[n - 1])) n++; return n; };

function renderReference() {
  $("#reference").innerHTML = (P().reference || []).map((r, i) => `
    <details class="ref">
      <summary><span class="ref-n">${i + 1}</span>${esc(r.title)}</summary>
      <div class="ref-body">
        ${(r.body || []).map((p) => `<p>${esc(p)}</p>`).join("")}
        ${(r.points || []).length ? `<ul>${r.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
        ${(r.quotes || []).map((q) => `<blockquote>“${esc(q.text)}”<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.source)}</a></blockquote>`).join("")}
      </div>
    </details>`).join("");
}

function renderProgress() {
  const st = STEPS();
  const all = st.flatMap((s) => s.checklist || []);
  const done = all.filter((i) => state.done.has(i.id)).length;
  const pct = all.length ? Math.round((done / all.length) * 100) : 0;
  const stepsDone = st.filter(stepDone).length;
  $("#progress").innerHTML = `
    <div class="row"><strong>${stepsDone} of ${st.length} steps complete</strong><span>${pct}%</span></div>
    <div class="track"><span style="width:${pct}%"></span></div>`;
  for (const s of st) {
    const el = document.getElementById(`step-${s.id}`);
    if (!el) continue;
    const n = (s.checklist || []).filter((i) => state.done.has(i.id)).length;
    el.querySelector(".count").textContent = el.classList.contains("locked") ? "Locked" : `${n}/${(s.checklist || []).length}`;
    el.classList.toggle("done", stepDone(s));
  }
}

function stepBody(s) {
  const list = (s.checklist || []).map((i) => `
    <li><label><input type="checkbox" data-item="${esc(i.id)}" ${state.done.has(i.id) ? "checked" : ""}>
    <span><span class="t">${esc(i.text)}</span>${i.note ? `<span class="n">${esc(i.note)}</span>` : ""}</span></label></li>`).join("");
  const fees = (s.fees || []).map(([a, b, c]) => `<tr><td>${esc(a)}</td><td class="c">${esc(b)}</td><td class="m">${esc(c || "")}</td></tr>`).join("");
  const terms = (s.terms || []).map((t) => `<div class="term"><b>${esc(t.term)}</b><p>${esc(t.def)}</p></div>`).join("");
  return `
    ${s.summary ? `<p>${esc(s.summary)}</p>` : ""}
    ${terms ? `<div class="label">Know these</div>${terms}` : ""}
    ${s.timeline ? `<div class="label">Timeline</div><div class="note-box">${esc(s.timeline)}</div>` : ""}
    ${fees ? `<div class="label">Fees</div><table>${fees}</table>` : ""}
    ${list ? `<div class="label">Checklist</div><ul class="checklist">${list}</ul>` : ""}
    ${(s.tips || []).length ? `<div class="label">Watch out</div>${s.tips.map((t) => `<p class="tip">${esc(t)}</p>`).join("")}` : ""}
    ${s.authorNote ? `<div class="label">From my experience</div><div class="note-box">${esc(s.authorNote)}</div>` : ""}`;
}

let lastUnlocked = 0;
function renderRoadmap(openId) {
  const open = new Set($$(".step[open]").map((d) => d.dataset.id));
  if (openId) open.add(openId);
  const unlocked = unlockedCount();
  lastUnlocked = unlocked;
  $("#roadmap").innerHTML = STEPS().map((s, i) => {
    const locked = i >= unlocked;
    return locked
      ? `<div class="step locked" id="step-${s.id}" data-id="${s.id}">
          <div class="step-head"><span class="num">${esc(s.num)}</span><span><div class="step-title">${esc(s.title)}</div>
          <div class="step-meta">Finish Step ${esc(STEPS()[i - 1].num)} to unlock</div></span><span class="count"></span></div></div>`
      : `<details class="step" id="step-${s.id}" data-id="${s.id}" ${open.has(s.id) ? "open" : ""}>
          <summary class="step-head"><span class="num">${esc(s.num)}</span><span><div class="step-title">${esc(s.title)}</div>
          <div class="step-meta">${esc(s.duration || "")}</div></span><span class="count"></span></summary>
          <div class="step-body">${stepBody(s)}</div></details>`;
  }).join("");
  renderProgress();
}

function renderApp() {
  $("#demo-flag").hidden = !DEMO;
  $("#signout").hidden = DEMO;
  renderReference();
  const first = STEPS()[unlockedCount() - 1];
  renderRoadmap(first?.id);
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

// Re-render only when a step locks/unlocks; otherwise just update counts.
function relock() {
  const u = unlockedCount();
  if (u === lastUnlocked) return renderProgress();
  const opened = u > lastUnlocked ? STEPS()[u - 1]?.id : null;
  renderRoadmap(opened);
  if (opened) { toast(`Step ${STEPS()[u - 1].num} unlocked`); document.getElementById(`step-${opened}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }
}

async function setItem(id, checked) {
  checked ? state.done.add(id) : state.done.delete(id);
  relock();
  if (DEMO) { try { localStorage.setItem(LS_PROGRESS, JSON.stringify([...state.done])); } catch { /* ignore */ } return; }
  const { error } = checked
    ? await state.sb.from("progress").upsert({ item_id: id }, { onConflict: "user_id,item_id" })
    : await state.sb.from("progress").delete().eq("item_id", id);
  if (error) {
    checked ? state.done.delete(id) : state.done.add(id);
    const box = document.querySelector(`[data-item="${CSS.escape(id)}"]`);
    if (box) box.checked = !checked;
    relock();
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

  $("#roadmap").addEventListener("change", (e) => { const id = e.target.dataset?.item; if (id) setItem(id, e.target.checked); });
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
