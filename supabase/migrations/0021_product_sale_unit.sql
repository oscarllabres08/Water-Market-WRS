-- Bottled water can be sold per piece or per case.
-- Run this file by itself in the Supabase SQL Editor.

alter table public.products
  add column if not exists sale_unit text not null default 'pc';

alter table public.products
  drop constraint if exists products_sale_unit_check;

alter table public.products
  add constraint products_sale_unit_check check (sale_unit in ('pc', 'case'));
