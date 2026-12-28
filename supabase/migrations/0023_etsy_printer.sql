-- Emails to the printing company for personalized Etsy orders. Needs 0017 and 0018.
-- Switched off until the owner turns it on, and only for orders placed after that moment. The owner sends each email by hand,
-- because the shipping label has to be added to it.
-- What the buyer asked to have printed, and the shipping label, are never stored: the server reads the text from Etsy
-- when an email is shown or sent, and passes the label straight on.
-- Only the site's server writes these tables (functions/_etsy-printer.ts), and only the owner can read them.
create table if not exists public.etsy_printer_settings (
  id boolean primary key default true check (id), -- one row only
  enabled boolean not null default false,
  enabled_at timestamptz,                         -- older orders are never listed
  printer_email text not null default '',
  reply_to text not null default '',
  note text not null default ''                   -- added to every email
);
insert into public.etsy_printer_settings (id) values (true) on conflict do nothing;

-- One row per personalized order. The primary key and etsy_printer_claim keep an order from being emailed twice by accident.
create table if not exists public.etsy_printer_emails (
  receipt_id bigint primary key,
  -- waiting: for the owner. unclear: it may or may not have been sent. skipped: canceled, or the owner chose not to send it.
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed', 'unclear', 'skipped')),
  ordered_at timestamptz not null,
  problem text,
  sent_to text,
  sent_at timestamptz,
  with_label boolean,
  times_sent int not null default 0,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
-- True once a try ended without a clear answer. Kept through later tries and skips, so sending again always asks first.
alter table public.etsy_printer_emails add column if not exists maybe_sent boolean not null default false;
create index if not exists etsy_printer_emails_ordered on public.etsy_printer_emails (ordered_at desc);

alter table public.etsy_printer_settings enable row level security;
alter table public.etsy_printer_emails enable row level security;
revoke all on public.etsy_printer_settings, public.etsy_printer_emails from public, anon, authenticated;
grant select on public.etsy_printer_settings, public.etsy_printer_emails to authenticated;
grant select, insert, update, delete on public.etsy_printer_settings, public.etsy_printer_emails to service_role;
drop policy if exists "admin reads etsy printer settings" on public.etsy_printer_settings;
create policy "admin reads etsy printer settings" on public.etsy_printer_settings for select to authenticated using (public.is_admin());
drop policy if exists "admin reads etsy printer emails" on public.etsy_printer_emails;
create policy "admin reads etsy printer emails" on public.etsy_printer_emails for select to authenticated using (public.is_admin());

-- Lists new personalized orders. Runs after every sync and when the owner opens the list.
-- Shipped ones count too: buying a label on Etsy marks an order as shipped before the printing company has it.
create or replace function public.etsy_printer_find() returns void
language plpgsql security definer set search_path = public as $$
begin
  update etsy_printer_emails set status = 'unclear', maybe_sent = true, problem = 'The server stopped before it could confirm this email. Check with the printing company before sending it again.'
    where status = 'sending' and claimed_at < now() - interval '10 minutes';
  delete from etsy_printer_emails where ordered_at < now() - interval '180 days';
  insert into etsy_printer_emails (receipt_id, ordered_at)
    select o.receipt_id, o.ordered_at from etsy_orders o join etsy_printer_settings s on s.enabled
    where o.ordered_at >= s.enabled_at and o.ordered_at > now() - interval '180 days' and o.is_paid
      and o.status not in ('canceled', 'fully refunded') and o.items @> '[{"personalized": true}]'
    on conflict (receipt_id) do nothing;
  -- Canceled before it was sent: nothing left to do
  update etsy_printer_emails e set status = 'skipped', problem = 'This order was canceled or refunded.'
    from etsy_orders o where o.receipt_id = e.receipt_id and e.status in ('waiting', 'failed') and o.status in ('canceled', 'fully refunded');
end $$;

-- The owner pressed Send. p_seen and p_times are what their screen showed: false means that changed meanwhile, or it is being sent right now.
create or replace function public.etsy_printer_claim(p_receipt bigint, p_seen text, p_times int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update etsy_printer_emails set status = 'sending', claimed_at = now(), problem = null
    where receipt_id = p_receipt and status = p_seen and status <> 'sending' and times_sent = p_times
      and exists (select 1 from etsy_printer_settings where enabled);
  return found;
end $$;

-- Records how it went.
create or replace function public.etsy_printer_done(p_receipt bigint, p_status text, p_problem text, p_to text, p_label boolean) returns void
language sql security definer set search_path = public as $$
  update etsy_printer_emails set status = p_status, problem = left(p_problem, 300),
    sent_to = case when p_status = 'sent' then p_to else sent_to end,
    sent_at = case when p_status = 'sent' then now() else sent_at end,
    with_label = case when p_status = 'sent' then p_label else with_label end,
    maybe_sent = maybe_sent or p_status = 'unclear',
    times_sent = times_sent + (p_status = 'sent')::int
    where receipt_id = p_receipt and status = 'sending';
$$;

revoke all on function public.etsy_printer_find() from public, anon, authenticated;
revoke all on function public.etsy_printer_claim(bigint, text, int) from public, anon, authenticated;
revoke all on function public.etsy_printer_done(bigint, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.etsy_printer_find() to service_role;
grant execute on function public.etsy_printer_claim(bigint, text, int) to service_role;
grant execute on function public.etsy_printer_done(bigint, text, text, text, boolean) to service_role;

-- Disconnecting Etsy switches the emails off and removes the order numbers, like the rest of the copied data.
create or replace function public.etsy_printer_forget() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update etsy_printer_settings set enabled = false, enabled_at = null where true;
  delete from etsy_printer_emails where true;
  return null;
end $$;
revoke all on function public.etsy_printer_forget() from public, anon, authenticated;
drop trigger if exists etsy_printer_forget on public.etsy_connection;
create trigger etsy_printer_forget after delete on public.etsy_connection for each statement execute function public.etsy_printer_forget();
