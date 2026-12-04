-- Phase 1 schema. Run once in Supabase SQL editor.
create table profiles (id uuid primary key references auth.users on delete cascade, full_name text, role text not null default 'user' check (role in ('admin','user')), created_at timestamptz default now());
create table settings (id int primary key default 1 check (id=1), company_name text, address text, phone text, ice text, rc text, if_no text, currency text default 'MAD', vat_rate numeric default 20, logo_url text, stamp_url text);
insert into settings(id) values (1);
create table option_lists (id bigserial primary key, kind text not null check (kind in ('payment_method','expense_category','doc_type')), label text not null, unique(kind,label));
insert into option_lists(kind,label) values ('payment_method','Espèces'),('payment_method','Chèque'),('payment_method','Virement'),('payment_method','Non payé');
create table warehouses (id bigserial primary key, name text not null unique, city text);
create table products (id bigserial primary key, sku text unique, name text not null, unit text default 'pcs', buy_price numeric default 0, sell_price numeric default 0, min_stock numeric default 0, created_at timestamptz default now());
create table customers (id bigserial primary key, name text not null, phone text, email text, address text, ice text, notes text, created_at timestamptz default now());
create or replace function is_admin() returns boolean language sql stable security definer as $$ select exists(select 1 from profiles where id=auth.uid() and role='admin') $$;
alter table profiles enable row level security; alter table settings enable row level security; alter table option_lists enable row level security;
alter table warehouses enable row level security; alter table products enable row level security; alter table customers enable row level security;
create policy p_read on profiles for select to authenticated using (id=auth.uid() or is_admin());
create policy p_admin on profiles for all to authenticated using (is_admin()) with check (is_admin());
create policy s_read on settings for select to authenticated using (true);
create policy s_admin on settings for update to authenticated using (is_admin());
create policy o_read on option_lists for select to authenticated using (true);
create policy o_admin on option_lists for all to authenticated using (is_admin()) with check (is_admin());
create policy w_read on warehouses for select to authenticated using (true);
create policy w_admin on warehouses for all to authenticated using (is_admin()) with check (is_admin());
create policy pr_all on products for all to authenticated using (true) with check (true);
create policy c_all on customers for all to authenticated using (true) with check (true);

-- Explicit grants (work whether or not "auto grant" was ticked at project creation)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function is_admin() to authenticated;
-- Storage: logo and stamp bucket (public read, admin write)
insert into storage.buckets(id,name,public) values ('branding','branding',true) on conflict (id) do nothing;
create policy b_read on storage.objects for select using (bucket_id='branding');
create policy b_admin_ins on storage.objects for insert to authenticated with check (bucket_id='branding' and is_admin());
create policy b_admin_upd on storage.objects for update to authenticated using (bucket_id='branding' and is_admin());
create policy b_admin_del on storage.objects for delete to authenticated using (bucket_id='branding' and is_admin());

-- first admin: after creating your user in Auth > Users, run:
-- insert into profiles(id,full_name,role) select id,'Admin','admin' from auth.users where email='YOUR_EMAIL';
