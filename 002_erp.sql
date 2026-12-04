-- ORASCI ERP migration 002. Safe to run more than once. Run AFTER schema.sql (phase 1).
-- Paste into Supabase > SQL Editor > New query > Run.

-- ============ USERS / ACCESS ============
alter table profiles add column if not exists active boolean not null default true;
alter table profiles add column if not exists email text;
update profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;

create or replace function is_member() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and active) $$;
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and role = 'admin' and active) $$;

-- A new sign-up gets an INACTIVE profile: it can see nothing until the admin activates it.
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, full_name, role, active, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), 'user', false, new.email)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ============ SETTINGS ============
alter table settings add column if not exists city text;
alter table settings add column if not exists email text;
alter table settings add column if not exists website text;
alter table settings add column if not exists tp_no text;
alter table settings add column if not exists cnss text;
alter table settings add column if not exists tribunal text;
alter table settings add column if not exists bank_name text;
alter table settings add column if not exists rib text;
alter table settings add column if not exists footer_note text;
alter table settings add column if not exists terms text;
alter table settings add column if not exists payment_days int default 60;
alter table settings add column if not exists allow_negative_stock boolean default false;
alter table settings add column if not exists prefixes jsonb default '{}'::jsonb;

alter table option_lists drop constraint if exists option_lists_kind_check;
alter table option_lists add constraint option_lists_kind_check
  check (kind in ('payment_method','expense_category','income_category','unit','doc_type'));
insert into option_lists(kind,label) values
 ('payment_method','Effet'),('payment_method','Carte bancaire'),
 ('unit','pcs'),('unit','machine'),('unit','m'),('unit','kg'),('unit','jeu'),
 ('expense_category','Loyer'),('expense_category','Salaires'),('expense_category','Transport'),
 ('expense_category','Douane / Transit'),('expense_category','Électricité / Eau'),('expense_category','Téléphone / Internet'),
 ('expense_category','Fournitures'),('expense_category','Maintenance'),('expense_category','Publicité'),('expense_category','Autre'),
 ('income_category','Vente comptant'),('income_category','Prestation / Service'),('income_category','Autre')
on conflict (kind,label) do nothing;

-- ============ MASTER DATA ============
alter table warehouses add column if not exists address text;
alter table products add column if not exists category text;
alter table products add column if not exists brand text;
alter table products add column if not exists barcode text;
alter table products add column if not exists description text;
alter table products add column if not exists vat_rate numeric;
alter table products add column if not exists active boolean not null default true;
alter table customers add column if not exists city text;
alter table customers add column if not exists rc text;
alter table customers add column if not exists if_no text;
alter table customers add column if not exists credit_limit numeric default 0;
alter table customers add column if not exists payment_days int;

create table if not exists suppliers (
  id bigserial primary key, name text not null, phone text, email text, address text, city text, country text,
  ice text, if_no text, rc text, currency text default 'MAD', notes text, created_at timestamptz default now());

-- ============ STOCK ============
create table if not exists stock_moves (
  id bigserial primary key,
  product_id bigint not null references products(id),
  warehouse_id bigint not null references warehouses(id),
  qty numeric not null,
  kind text not null,
  doc_id bigint,
  note text,
  moved_at timestamptz not null default now(),
  created_by uuid default auth.uid());
create index if not exists stock_moves_pw on stock_moves(product_id, warehouse_id);
create index if not exists stock_moves_doc on stock_moves(doc_id);

create or replace view stock_levels with (security_invoker = on) as
  select product_id, warehouse_id, sum(qty) as qty from stock_moves group by product_id, warehouse_id;

-- ============ DOCUMENTS ============
create table if not exists doc_counters (type text, year int, last int not null default 0, primary key (type, year));
create table if not exists documents (
  id bigserial primary key,
  type text not null check (type in ('devis','bc','bl','facture','avoir','transfert','achat')),
  number text not null unique,
  status text not null default 'valide' check (status in ('valide','annule')),
  doc_date date not null default current_date,
  due_date date,
  customer_id bigint references customers(id),
  supplier_id bigint references suppliers(id),
  warehouse_id bigint references warehouses(id),
  to_warehouse_id bigint references warehouses(id),
  ref_doc_id bigint references documents(id),
  currency text default 'MAD',
  subtotal numeric not null default 0,
  vat_total numeric not null default 0,
  total numeric not null default 0,
  with_stamp boolean not null default false,
  payment_method text,
  affect_stock boolean not null default false,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now());
create index if not exists documents_type_date on documents(type, doc_date);
create index if not exists documents_customer on documents(customer_id);
create index if not exists documents_supplier on documents(supplier_id);

create table if not exists document_lines (
  id bigserial primary key,
  doc_id bigint not null references documents(id) on delete cascade,
  position int not null default 0,
  product_id bigint references products(id),
  description text not null,
  unit text,
  qty numeric not null,
  unit_price numeric not null default 0,
  discount_pct numeric not null default 0,
  vat_rate numeric not null default 20,
  line_ht numeric not null default 0,
  line_vat numeric not null default 0,
  line_total numeric not null default 0);
create index if not exists document_lines_doc on document_lines(doc_id);

-- ============ MONEY ============
create table if not exists bank_accounts (
  id bigserial primary key, name text not null, bank text, rib text, opening_balance numeric default 0, currency text default 'MAD');
create table if not exists payments (
  id bigserial primary key,
  pay_date date not null default current_date,
  direction text not null check (direction in ('in','out')),
  doc_id bigint references documents(id),
  customer_id bigint references customers(id),
  supplier_id bigint references suppliers(id),
  amount numeric not null check (amount > 0),
  method text,
  reference text,
  due_date date,
  cleared boolean not null default true,
  bank_account_id bigint references bank_accounts(id),
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz default now());
create index if not exists payments_doc on payments(doc_id);
create table if not exists expenses (
  id bigserial primary key, exp_date date not null default current_date, category text, label text not null,
  amount numeric not null, vat_amount numeric default 0, method text, supplier_id bigint references suppliers(id),
  warehouse_id bigint references warehouses(id), reference text, note text,
  created_by uuid default auth.uid(), created_at timestamptz default now());
create table if not exists incomes (
  id bigserial primary key, inc_date date not null default current_date, category text, label text not null,
  amount numeric not null, method text, note text,
  created_by uuid default auth.uid(), created_at timestamptz default now());
create table if not exists bank_moves (
  id bigserial primary key, account_id bigint not null references bank_accounts(id) on delete cascade,
  move_date date not null default current_date, label text not null, amount numeric not null,
  kind text, reference text, payment_id bigint references payments(id), note text,
  created_at timestamptz default now());
create table if not exists customs_files (
  id bigserial primary key, ref text not null, file_date date default current_date, supplier_id bigint references suppliers(id),
  dum_no text, incoterm text, currency text default 'USD', fx_rate numeric default 1,
  goods_value numeric default 0, freight numeric default 0, insurance numeric default 0,
  duty numeric default 0, import_vat numeric default 0, other_fees numeric default 0,
  status text default 'ouvert' check (status in ('ouvert','dedouane','clos')),
  warehouse_id bigint references warehouses(id), note text,
  created_by uuid default auth.uid(), created_at timestamptz default now());
create table if not exists attachments (
  id bigserial primary key, ref_table text not null, ref_id bigint not null, path text not null, name text,
  created_by uuid default auth.uid(), created_at timestamptz default now());

-- ============ VIEWS ============
create or replace view v_documents with (security_invoker = on) as
  select d.*,
    coalesce((select sum(p.amount) from payments p where p.doc_id = d.id), 0) as paid,
    case when d.type in ('facture','achat') and d.status = 'valide'
      then d.total - coalesce((select sum(p.amount) from payments p where p.doc_id = d.id), 0) else 0 end as due
  from documents d;

create or replace view v_customer_balances with (security_invoker = on) as
  select c.id as customer_id, c.name,
    coalesce((select sum(total) from documents where customer_id = c.id and type = 'facture' and status = 'valide'), 0) as invoiced,
    coalesce((select sum(total) from documents where customer_id = c.id and type = 'avoir' and status = 'valide'), 0) as credited,
    coalesce((select sum(amount) from payments where customer_id = c.id and direction = 'in'), 0) as paid
  from customers c;

create or replace view v_supplier_balances with (security_invoker = on) as
  select s.id as supplier_id, s.name,
    coalesce((select sum(total) from documents where supplier_id = s.id and type = 'achat' and status = 'valide'), 0) as invoiced,
    coalesce((select sum(amount) from payments where supplier_id = s.id and direction = 'out'), 0) as paid
  from suppliers s;

-- ============ FUNCTIONS ============
create or replace function check_negative_stock(p_doc bigint) returns void language plpgsql security definer set search_path = public as $$
declare r record; allow boolean;
begin
  select coalesce(allow_negative_stock, false) into allow from settings where id = 1;
  if allow then return; end if;
  select pr.name as pname, w.name as wname, sl.qty into r
  from stock_levels sl
  join (select distinct product_id, warehouse_id from stock_moves where doc_id = p_doc and qty < 0) t
    on t.product_id = sl.product_id and t.warehouse_id = sl.warehouse_id
  join products pr on pr.id = sl.product_id
  join warehouses w on w.id = sl.warehouse_id
  where sl.qty < 0 limit 1;
  if found then
    raise exception 'Stock insuffisant: % (dépôt %, solde après opération %)', r.pname, r.wname, r.qty;
  end if;
end $$;

create or replace function create_document(p jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare
  t text := p->>'type'; d_id bigint; yr int; n int; pref text; num text; ln jsonb; pos int := 0;
  q numeric; up numeric; dc numeric; vr numeric; l_ht numeric; l_vat numeric; s_ht numeric := 0; s_vat numeric := 0;
  wh bigint := nullif(p->>'warehouse_id','')::bigint; wh2 bigint := nullif(p->>'to_warehouse_id','')::bigint;
  cust bigint := nullif(p->>'customer_id','')::bigint; supp bigint := nullif(p->>'supplier_id','')::bigint;
  dd date := coalesce(nullif(p->>'doc_date','')::date, current_date);
  due date := nullif(p->>'due_date','')::date;
  aff boolean; pid bigint; defp jsonb; pdays int; defvat numeric;
begin
  if not is_member() then raise exception 'Accès refusé'; end if;
  if t is null or t not in ('devis','bc','bl','facture','avoir','transfert','achat') then raise exception 'Type de document invalide'; end if;
  if jsonb_typeof(p->'lines') <> 'array' or jsonb_array_length(p->'lines') = 0 then raise exception 'Ajoutez au moins une ligne'; end if;
  if t in ('devis','bc','bl','facture','avoir') and cust is null then raise exception 'Client requis'; end if;
  if t = 'achat' and supp is null then raise exception 'Fournisseur requis'; end if;
  aff := coalesce((p->>'affect_stock')::boolean, t in ('bl','transfert','achat','facture'));
  if t in ('devis','bc') then aff := false; end if;
  if t = 'transfert' then aff := true; end if;
  if aff and wh is null then raise exception 'Dépôt requis'; end if;
  if t = 'transfert' and (wh2 is null or wh2 = wh) then raise exception 'Choisissez deux dépôts différents'; end if;
  select coalesce(prefixes, '{}'::jsonb), coalesce(payment_days, 60), coalesce(vat_rate, 20) into defp, pdays, defvat from settings where id = 1;
  if due is null and t in ('facture','achat') then due := dd + pdays; end if;
  yr := extract(year from dd)::int;
  insert into doc_counters(type, year, last) values (t, yr, 1)
    on conflict (type, year) do update set last = doc_counters.last + 1 returning last into n;
  pref := coalesce(nullif(defp->>t, ''), case t when 'devis' then 'DV' when 'bc' then 'BC' when 'bl' then 'BL'
    when 'facture' then 'FA' when 'avoir' then 'AV' when 'transfert' then 'BT' else 'BA' end);
  num := pref || '-' || yr || '-' || lpad(n::text, 4, '0');
  insert into documents(type, number, doc_date, due_date, customer_id, supplier_id, warehouse_id, to_warehouse_id, ref_doc_id,
      currency, with_stamp, payment_method, affect_stock, notes)
  values (t, num, dd, due, cust, supp, wh, wh2, nullif(p->>'ref_doc_id','')::bigint,
      coalesce(nullif(p->>'currency',''), 'MAD'), coalesce((p->>'with_stamp')::boolean, false),
      nullif(p->>'payment_method',''), aff, nullif(p->>'notes',''))
  returning id into d_id;
  for ln in select * from jsonb_array_elements(p->'lines') loop
    pos := pos + 1;
    q := coalesce((ln->>'qty')::numeric, 0);
    if q <= 0 then raise exception 'Quantité invalide ligne %', pos; end if;
    up := coalesce((ln->>'unit_price')::numeric, 0);
    dc := coalesce((ln->>'discount_pct')::numeric, 0);
    vr := coalesce((ln->>'vat_rate')::numeric, defvat);
    pid := nullif(ln->>'product_id','')::bigint;
    l_ht := round(q * up * (1 - dc / 100), 2);
    l_vat := round(l_ht * vr / 100, 2);
    s_ht := s_ht + l_ht; s_vat := s_vat + l_vat;
    insert into document_lines(doc_id, position, product_id, description, unit, qty, unit_price, discount_pct, vat_rate, line_ht, line_vat, line_total)
    values (d_id, pos, pid, coalesce(nullif(ln->>'description',''), 'Article'), nullif(ln->>'unit',''), q, up, dc, vr, l_ht, l_vat, l_ht + l_vat);
    if aff and pid is not null then
      if t = 'transfert' then
        insert into stock_moves(product_id, warehouse_id, qty, kind, doc_id) values (pid, wh, -q, 'transfert_sortie', d_id);
        insert into stock_moves(product_id, warehouse_id, qty, kind, doc_id) values (pid, wh2, q, 'transfert_entree', d_id);
      elsif t in ('bl','facture') then
        insert into stock_moves(product_id, warehouse_id, qty, kind, doc_id) values (pid, wh, -q, 'vente', d_id);
      elsif t = 'achat' then
        insert into stock_moves(product_id, warehouse_id, qty, kind, doc_id) values (pid, wh, q, 'achat', d_id);
      elsif t = 'avoir' then
        insert into stock_moves(product_id, warehouse_id, qty, kind, doc_id) values (pid, wh, q, 'retour_client', d_id);
      end if;
    end if;
  end loop;
  update documents set subtotal = s_ht, vat_total = s_vat, total = s_ht + s_vat where id = d_id;
  perform check_negative_stock(d_id);
  return d_id;
end $$;

create or replace function cancel_document(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare d documents%rowtype;
begin
  if not is_member() then raise exception 'Accès refusé'; end if;
  select * into d from documents where id = p_id for update;
  if not found then raise exception 'Document introuvable'; end if;
  if d.status = 'annule' then raise exception 'Déjà annulé'; end if;
  if d.type in ('facture','avoir') and not is_admin() then raise exception 'Seul l''admin peut annuler une facture ou un avoir'; end if;
  if exists(select 1 from payments where doc_id = p_id) then raise exception 'Supprimez d''abord les paiements liés à ce document'; end if;
  insert into stock_moves(product_id, warehouse_id, qty, kind, doc_id, note)
    select product_id, warehouse_id, -qty, 'annulation', p_id, 'Annulation ' || d.number from stock_moves where doc_id = p_id and kind <> 'annulation';
  update documents set status = 'annule' where id = p_id;
  perform check_negative_stock(p_id);
end $$;

create or replace function convert_document(p_src bigint, p_type text, p_opts jsonb default '{}'::jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare d documents%rowtype; payload jsonb; lines jsonb;
begin
  if not is_member() then raise exception 'Accès refusé'; end if;
  select * into d from documents where id = p_src;
  if not found then raise exception 'Document introuvable'; end if;
  if d.status = 'annule' then raise exception 'Document annulé'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('product_id', product_id, 'description', description, 'unit', unit, 'qty', qty,
      'unit_price', unit_price, 'discount_pct', discount_pct, 'vat_rate', vat_rate) order by position), '[]'::jsonb)
    into lines from document_lines where doc_id = p_src;
  payload := jsonb_build_object('type', p_type, 'customer_id', d.customer_id, 'supplier_id', d.supplier_id,
      'warehouse_id', d.warehouse_id, 'ref_doc_id', d.id, 'with_stamp', d.with_stamp, 'payment_method', d.payment_method,
      'notes', d.notes, 'lines', lines,
      -- an invoice made from a delivery note must not take the goods out of stock twice
      'affect_stock', case when p_type = 'facture' and d.type = 'bl' then false
                           when p_type in ('bl','facture') then true else false end);
  payload := payload || coalesce(p_opts, '{}'::jsonb);
  return create_document(payload);
end $$;

create or replace function adjust_stock(p_product bigint, p_wh bigint, p_delta numeric, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r record; allow boolean;
begin
  if not is_member() then raise exception 'Accès refusé'; end if;
  if p_delta = 0 then raise exception 'Quantité nulle'; end if;
  select coalesce(allow_negative_stock, false) into allow from settings where id = 1;
  if not allow and p_delta < 0 and coalesce((select qty from stock_levels where product_id = p_product and warehouse_id = p_wh), 0) + p_delta < 0 then
    raise exception 'Stock insuffisant';
  end if;
  insert into stock_moves(product_id, warehouse_id, qty, kind, note) values (p_product, p_wh, p_delta, 'ajustement', p_note);
end $$;

create or replace function dashboard_stats(p_from date, p_to date) returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare res jsonb;
begin
  select jsonb_build_object(
    'sales_ht', coalesce((select sum(subtotal) from documents where type='facture' and status='valide' and doc_date between p_from and p_to),0)
              - coalesce((select sum(subtotal) from documents where type='avoir' and status='valide' and doc_date between p_from and p_to),0),
    'sales_ttc', coalesce((select sum(total) from documents where type='facture' and status='valide' and doc_date between p_from and p_to),0)
              - coalesce((select sum(total) from documents where type='avoir' and status='valide' and doc_date between p_from and p_to),0),
    'purchases_ht', coalesce((select sum(subtotal) from documents where type='achat' and status='valide' and doc_date between p_from and p_to),0),
    'expenses', coalesce((select sum(amount) from expenses where exp_date between p_from and p_to),0),
    'other_income', coalesce((select sum(amount) from incomes where inc_date between p_from and p_to),0),
    'cash_in', coalesce((select sum(amount) from payments where direction='in' and pay_date between p_from and p_to),0),
    'cash_out', coalesce((select sum(amount) from payments where direction='out' and pay_date between p_from and p_to),0),
    'receivables', coalesce((select sum(invoiced - credited - paid) from v_customer_balances),0),
    'payables', coalesce((select sum(invoiced - paid) from v_supplier_balances),0),
    'stock_value', coalesce((select sum(sl.qty * pr.buy_price) from stock_levels sl join products pr on pr.id = sl.product_id),0),
    'low_stock', coalesce((select count(*) from (select pr.id from products pr left join stock_levels sl on sl.product_id = pr.id
                  where pr.active and pr.min_stock > 0 group by pr.id, pr.min_stock having coalesce(sum(sl.qty),0) <= pr.min_stock) x),0),
    'overdue', coalesce((select sum(due) from v_documents where type='facture' and due > 0 and due_date < current_date),0),
    'months', coalesce((select jsonb_agg(m order by m->>'month') from (
        select jsonb_build_object('month', to_char(g, 'YYYY-MM'),
          'sales', coalesce((select sum(subtotal) from documents where type='facture' and status='valide' and date_trunc('month', doc_date) = g),0)
                 - coalesce((select sum(subtotal) from documents where type='avoir' and status='valide' and date_trunc('month', doc_date) = g),0),
          'purchases', coalesce((select sum(subtotal) from documents where type='achat' and status='valide' and date_trunc('month', doc_date) = g),0),
          'expenses', coalesce((select sum(amount) from expenses where date_trunc('month', exp_date) = g),0)) as m
        from generate_series(date_trunc('month', p_to) - interval '11 months', date_trunc('month', p_to), interval '1 month') g) s),'[]'::jsonb),
    'top_customers', coalesce((select jsonb_agg(x) from (select c.name, sum(d.subtotal) as total from documents d join customers c on c.id = d.customer_id
        where d.type='facture' and d.status='valide' and d.doc_date between p_from and p_to group by c.name order by 2 desc limit 5) x),'[]'::jsonb),
    'top_products', coalesce((select jsonb_agg(x) from (select l.description as name, sum(l.qty) as qty, sum(l.line_ht) as total from document_lines l
        join documents d on d.id = l.doc_id where d.type='facture' and d.status='valide' and d.doc_date between p_from and p_to
        group by l.description order by 3 desc limit 5) x),'[]'::jsonb)
  ) into res;
  return res;
end $$;

-- ============ SECURITY (RLS) ============
alter table suppliers enable row level security; alter table stock_moves enable row level security;
alter table doc_counters enable row level security; alter table documents enable row level security;
alter table document_lines enable row level security; alter table bank_accounts enable row level security;
alter table payments enable row level security; alter table expenses enable row level security;
alter table incomes enable row level security; alter table bank_moves enable row level security;
alter table customs_files enable row level security; alter table attachments enable row level security;

-- replace phase-1 policies (they allowed any logged-in user)
drop policy if exists s_read on settings;      create policy s_read on settings for select to authenticated using (is_member());
drop policy if exists o_read on option_lists;  create policy o_read on option_lists for select to authenticated using (is_member());
drop policy if exists w_read on warehouses;    create policy w_read on warehouses for select to authenticated using (is_member());
drop policy if exists pr_all on products;      drop policy if exists pr_rw on products;
create policy pr_rw on products for select to authenticated using (is_member());
drop policy if exists pr_ins on products;      create policy pr_ins on products for insert to authenticated with check (is_member());
drop policy if exists pr_upd on products;      create policy pr_upd on products for update to authenticated using (is_member()) with check (is_member());
drop policy if exists pr_del on products;      create policy pr_del on products for delete to authenticated using (is_admin());
drop policy if exists c_all on customers;      drop policy if exists c_rw on customers;
create policy c_rw on customers for select to authenticated using (is_member());
drop policy if exists c_ins on customers;      create policy c_ins on customers for insert to authenticated with check (is_member());
drop policy if exists c_upd on customers;      create policy c_upd on customers for update to authenticated using (is_member()) with check (is_member());
drop policy if exists c_del on customers;      create policy c_del on customers for delete to authenticated using (is_admin());

do $$ declare t text; begin
  foreach t in array array['suppliers','bank_accounts','payments','expenses','incomes','bank_moves','customs_files','attachments'] loop
    execute format('drop policy if exists %I on %I', t || '_sel', t);
    execute format('drop policy if exists %I on %I', t || '_ins', t);
    execute format('drop policy if exists %I on %I', t || '_upd', t);
    execute format('drop policy if exists %I on %I', t || '_del', t);
    execute format('create policy %I on %I for select to authenticated using (is_member())', t || '_sel', t);
    execute format('create policy %I on %I for insert to authenticated with check (is_member())', t || '_ins', t);
    execute format('create policy %I on %I for update to authenticated using (is_member()) with check (is_member())', t || '_upd', t);
    execute format('create policy %I on %I for delete to authenticated using (is_admin())', t || '_del', t);
  end loop;
end $$;
drop policy if exists documents_sel on documents;       create policy documents_sel on documents for select to authenticated using (is_member());
drop policy if exists document_lines_sel on document_lines; create policy document_lines_sel on document_lines for select to authenticated using (is_member());
drop policy if exists stock_moves_sel on stock_moves;   create policy stock_moves_sel on stock_moves for select to authenticated using (is_member());
-- doc_counters: no policy on purpose (only the functions touch it)

-- profiles: admin manages, everyone reads own
drop policy if exists p_read on profiles; create policy p_read on profiles for select to authenticated using (id = auth.uid() or is_admin());

-- ============ GRANTS ============
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- documents and stock can only change through the functions (numbering and stock stay consistent)
revoke insert, update, delete on documents, document_lines, stock_moves, doc_counters from authenticated;
revoke all on doc_counters from authenticated;
grant execute on function is_member(), is_admin(), create_document(jsonb), cancel_document(bigint),
  convert_document(bigint, text, jsonb), adjust_stock(bigint, bigint, numeric, text), dashboard_stats(date, date) to authenticated;
revoke execute on function check_negative_stock(bigint) from public, authenticated;

-- ============ STORAGE: private bucket for attachments ============
insert into storage.buckets(id, name, public) values ('files', 'files', false) on conflict (id) do nothing;
drop policy if exists f_sel on storage.objects; create policy f_sel on storage.objects for select to authenticated using (bucket_id = 'files' and is_member());
drop policy if exists f_ins on storage.objects; create policy f_ins on storage.objects for insert to authenticated with check (bucket_id = 'files' and is_member());
drop policy if exists f_del on storage.objects; create policy f_del on storage.objects for delete to authenticated using (bucket_id = 'files' and is_admin());
-- branding bucket: only active members can write
drop policy if exists b_admin_ins on storage.objects; create policy b_admin_ins on storage.objects for insert to authenticated with check (bucket_id = 'branding' and is_admin());
