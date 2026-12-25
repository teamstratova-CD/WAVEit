-- WAVEit Portable PostgreSQL / Supabase Migration
-- Matches Section 20 Database Architecture with indexes, constraints, and RLS policies.

create extension if not exists "pgcrypto";

create table if not exists public.administrators (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique not null,
  full_name text not null,
  role text not null check (role in ('super_admin', 'admin', 'operator')) default 'admin',
  status text not null check (status in ('active', 'disabled')) default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text not null default '',
  default_dimensions text,
  nfc_compatible boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.domains (
  id uuid primary key default gen_random_uuid(),
  hostname text unique not null,
  protocol text not null check (protocol in ('https', 'http')) default 'https',
  verification_status text not null check (verification_status in ('pending', 'verified', 'failed')) default 'pending',
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  batch_code text unique not null,
  batch_name text not null,
  product_type_id uuid references public.product_types(id),
  requested_quantity integer not null check (requested_quantity between 1 and 10000),
  generated_quantity integer not null default 0,
  generation_status text not null check (generation_status in ('generating', 'completed', 'failed')) default 'generating',
  manufacturing_reference text,
  notes text,
  idempotency_key text unique,
  created_by uuid references public.administrators(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  business_name text,
  email text,
  email_verified_at timestamptz,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  card_code text unique not null,
  batch_id uuid not null references public.batches(id),
  product_type_id uuid references public.product_types(id),
  domain_id uuid references public.domains(id),
  permanent_url text unique not null,
  destination_url text,
  card_status text not null check (card_status in ('unactivated', 'active', 'suspended', 'retired')) default 'unactivated',
  customer_id uuid references public.customers(id),
  nfc_status text not null check (nfc_status in ('not_programmed', 'programmed', 'tested', 'locked')) default 'not_programmed',
  qr_configuration jsonb not null default '{}'::jsonb,
  activated_at timestamptz,
  suspended_at timestamptz,
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_destination_update_at timestamptz
);

create index if not exists idx_cards_code on public.cards(card_code);
create index if not exists idx_cards_batch on public.cards(batch_id);
create index if not exists idx_cards_status on public.cards(card_status);

create table if not exists public.activation_keys (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  key_hash text unique not null,
  key_status text not null check (key_status in ('unused', 'consumed', 'revoked')) default 'unused',
  created_at timestamptz not null default now(),
  consumed_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references public.administrators(id)
);

-- Enforce only one unused activation key per card at a time
create unique index if not exists idx_one_unused_key_per_card
  on public.activation_keys(card_id)
  where key_status = 'unused';

create table if not exists public.card_credentials (
  id uuid primary key default gen_random_uuid(),
  card_id uuid unique not null references public.cards(id) on delete cascade,
  password_hash text not null,
  recovery_email text,
  recovery_email_verified_at timestamptz,
  password_updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.scan_events (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  scanned_at timestamptz not null default now(),
  source text not null check (source in ('qr', 'nfc', 'direct')) default 'direct',
  device_category text not null default 'unknown',
  browser_category text not null default 'Other',
  approximate_region text,
  referrer text,
  destination_snapshot text
);

create index if not exists idx_scan_events_card_time on public.scan_events(card_id, scanned_at desc);

create table if not exists public.destination_history (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  previous_destination text,
  new_destination text not null,
  changed_by_type text not null check (changed_by_type in ('owner', 'admin')),
  changed_by_id text not null,
  changed_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_type text not null check (actor_type in ('admin', 'owner', 'system')),
  actor_id text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  safe_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text unique not null,
  setting_value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.administrators(id),
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (default deny; service role handles backend API operations)
alter table public.administrators enable row level security;
alter table public.product_types enable row level security;
alter table public.domains enable row level security;
alter table public.batches enable row level security;
alter table public.customers enable row level security;
alter table public.cards enable row level security;
alter table public.activation_keys enable row level security;
alter table public.card_credentials enable row level security;
alter table public.scan_events enable row level security;
alter table public.destination_history enable row level security;
alter table public.audit_logs enable row level security;
alter table public.platform_settings enable row level security;

-- Public read of active product types only
create policy "public_read_active_product_types"
  on public.product_types for select
  using (is_active = true);
