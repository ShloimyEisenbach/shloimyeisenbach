-- The owner's Etsy shop connection. Only the site's server (secret key) can read or write these tables:
-- they hold the keys to the shop, so not even a signed-in admin's browser can see them.
create table if not exists public.etsy_connection (
  id int primary key default 1 check (id = 1), -- one shop
  user_id bigint not null,
  shop_id bigint not null,
  shop_name text not null default '',
  scopes text not null default '',
  access_token text not null,
  access_expires_at timestamptz not null,
  refresh_token text not null,
  refresh_expires_at timestamptz not null,
  needs_reconnect boolean not null default false, -- Etsy refused to renew: the owner has to sign in again
  version bigint not null default 1,              -- goes up with every new pair of tokens
  lease uuid,                                     -- held by the one request that is renewing right now
  lease_until timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.etsy_connection enable row level security;

-- Sign-ins that were started and not finished yet. Each works once, for 10 minutes.
create table if not exists public.etsy_sign_ins (
  state_hash text primary key check (state_hash ~ '^[0-9a-f]{64}$'),
  verifier text not null,
  expires_at timestamptz not null
);
alter table public.etsy_sign_ins enable row level security;

-- No policies on purpose, and no table rights either, so a policy added by mistake still wouldn't open them.
revoke all on public.etsy_connection, public.etsy_sign_ins from public, anon, authenticated;
grant select, insert, update, delete on public.etsy_connection, public.etsy_sign_ins to service_role;
