-- Delete ALL auth users (master admin, staff, riders, customers) but KEEP product catalog rows.
--
-- WHY: products.seller_id references profiles with ON DELETE CASCADE — owners must be
--      unlinked first, or every product is deleted with the owner.
--
-- RUN: Supabase → SQL Editor (service role / postgres). IRREVERSIBLE.
-- AFTER: Register a NEW master admin, then run the block at the bottom of this file.

begin;

-- ── Backup product catalog (safety copy; same DB) ───────────────────────────
drop table if exists public._preserve_products;
create table public._preserve_products as
select * from public.products;

alter table public._preserve_products enable row level security;
revoke all on table public._preserve_products from anon, authenticated;

-- ── Operational data (orders, POS, laundry ops, alerts) ─────────────────────
delete from public.notifications;
delete from public.delivery_jobs;
delete from public.laundry_bookings;
delete from public.orders;

delete from public.pos_sale_items;
delete from public.pos_sales;
delete from public.laundry_sale_items;
delete from public.laundry_sales;

delete from public.loyalty_vouchers;
delete from public.loyalty_balances;
delete from public.order_loyalty_awards;

delete from public.seller_customer_container_balance;
delete from public.seller_container_movements;
delete from public.seller_pos_container_movements;
delete from public.seller_pos_container_balance;

delete from public.seller_hidden_customers;
delete from public.seller_hidden_pos_customers;
delete from public.seller_pos_customers;
delete from public.rider_download_tickets;

delete from public.user_business_roles;
delete from public.push_tokens;

delete from public.business_expenses;
delete from public.laundry_services;

-- ── Detach products so deleting users does not CASCADE-delete products ───────
alter table public.products drop constraint if exists products_seller_id_fkey;

-- ── Remove every login (profiles cascade from auth.users) ──────────────────
delete from auth.users;

commit;

-- Products rows remain with OLD seller_id UUIDs (orphan until you reassign).
-- Backup: select * from public._preserve_products;

-- ═══════════════════════════════════════════════════════════════════════════
-- AFTER you create a NEW store owner (register / wrs-management sign-up):
-- Replace NEW_OWNER_USER_ID with the new profile user_id, then run:
--
-- update public.products
-- set seller_id = 'NEW_OWNER_USER_ID'::uuid;
--
-- alter table public.products
--   add constraint products_seller_id_fkey
--   foreign key (seller_id) references public.profiles(user_id) on delete cascade;
--
-- optional: drop table public._preserve_products;
-- ═══════════════════════════════════════════════════════════════════════════