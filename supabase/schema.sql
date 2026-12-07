-- Run this once in Supabase → SQL Editor.
-- Security model:
--   * purchases: written ONLY by the `paypal` edge function (service role). Users can read their own rows.
--   * premium_content: readable only by signed-in users who have a COMPLETED purchase.
--   * progress: each user reads/writes only their own checklist rows.

create table if not exists public.purchases (
  order_id     text primary key,               -- PayPal order id
  capture_id   text unique,
  user_id      uuid not null references auth.users (id) on delete cascade,
  email        text,
  payer_email  text,
  amount       numeric(10, 2) not null,
  currency     text not null,
  status       text not null,                  -- 'COMPLETED' grants access; set to 'REFUNDED' to revoke
  created_at   timestamptz not null default now()
);
create index if not exists purchases_user_idx on public.purchases (user_id);
alter table public.purchases enable row level security;

drop policy if exists "read own purchases" on public.purchases;
create policy "read own purchases" on public.purchases
  for select to authenticated using ((select auth.uid()) = user_id);
-- No insert/update/delete policies: only the service role (edge function) can write.

create or replace function public.has_access()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.purchases
    where user_id = auth.uid() and status = 'COMPLETED'
  );
$$;
revoke all on function public.has_access() from public, anon;
grant execute on function public.has_access() to authenticated;

create table if not exists public.premium_content (
  id          text primary key,
  body        jsonb not null,
  updated_at  timestamptz not null default now()
);
alter table public.premium_content enable row level security;

drop policy if exists "paid users read premium" on public.premium_content;
create policy "paid users read premium" on public.premium_content
  for select to authenticated using (public.has_access());

create table if not exists public.progress (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id     text not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.progress enable row level security;

drop policy if exists "own progress select" on public.progress;
drop policy if exists "own progress insert" on public.progress;
drop policy if exists "own progress update" on public.progress;
drop policy if exists "own progress delete" on public.progress;
create policy "own progress select" on public.progress for select to authenticated using ((select auth.uid()) = user_id);
create policy "own progress insert" on public.progress for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own progress update" on public.progress for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own progress delete" on public.progress for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Admin snippets (run manually in the SQL editor when needed)
--
-- Give someone free access (e.g. a friend or a board member):
--   insert into public.purchases (order_id, user_id, email, amount, currency, status)
--   select 'COMP-' || gen_random_uuid(), id, email, 0, 'USD', 'COMPLETED'
--   from auth.users where email = 'friend@example.com';
--
-- Revoke after a refund:
--   update public.purchases set status = 'REFUNDED' where order_id = 'PAYPAL_ORDER_ID';
--
-- Sales so far:
--   select count(*), sum(amount) from public.purchases where status = 'COMPLETED';
