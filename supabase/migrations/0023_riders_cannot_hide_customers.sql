-- Only the store owner and admin accounts can hide or restore customers.
-- Riders can still see the list, but they cannot remove anyone from it.

drop policy if exists "seller_hidden_customers seller insert own" on public.seller_hidden_customers;
create policy "seller_hidden_customers seller insert own"
  on public.seller_hidden_customers for insert
  with check (
    public.is_store_admin(auth.uid())
    and seller_id = public.seller_business_id(auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.user_id = customer_id
        and p.role = 'customer'
    )
  );

drop policy if exists "seller_hidden_customers seller delete own" on public.seller_hidden_customers;
create policy "seller_hidden_customers seller delete own"
  on public.seller_hidden_customers for delete
  using (
    public.is_store_admin(auth.uid())
    and seller_id = public.seller_business_id(auth.uid())
  );

drop policy if exists "seller_hidden_pos seller insert own" on public.seller_hidden_pos_customers;
create policy "seller_hidden_pos seller insert own"
  on public.seller_hidden_pos_customers for insert
  with check (
    public.is_store_admin(auth.uid())
    and seller_id = public.seller_business_id(auth.uid())
    and char_length(trim(customer_name_key)) > 0
  );

drop policy if exists "seller_hidden_pos seller delete own" on public.seller_hidden_pos_customers;
create policy "seller_hidden_pos seller delete own"
  on public.seller_hidden_pos_customers for delete
  using (
    public.is_store_admin(auth.uid())
    and seller_id = public.seller_business_id(auth.uid())
  );
