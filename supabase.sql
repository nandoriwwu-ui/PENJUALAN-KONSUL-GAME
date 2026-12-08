-- ============================================================
-- GAMESTORE - DATABASE SUPABASE
-- Jalankan sekali pada project Supabase baru melalui SQL Editor.
-- ============================================================

create extension if not exists pgcrypto;

-- 1. TABEL PRODUK
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  category text not null default 'Lainnya',
  price numeric(14,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. TABEL TRANSAKSI
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  customer_name text not null default 'Pelanggan umum',
  payment_method text not null check (payment_method in ('Tunai','Transfer','QRIS')),
  total numeric(14,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now()
);

-- 3. TABEL RINCIAN TRANSAKSI
create table if not exists public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  price numeric(14,2) not null check (price >= 0),
  quantity integer not null check (quantity > 0),
  subtotal numeric(14,2) not null check (subtotal >= 0)
);

create index if not exists products_name_idx on public.products(name);
create index if not exists transactions_user_created_idx on public.transactions(user_id, created_at desc);
create index if not exists transaction_items_transaction_idx on public.transaction_items(transaction_id);

-- 4. ROW LEVEL SECURITY
alter table public.products enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;

drop policy if exists "products_select_authenticated" on public.products;
create policy "products_select_authenticated"
on public.products for select to authenticated using (true);

drop policy if exists "products_insert_authenticated" on public.products;
create policy "products_insert_authenticated"
on public.products for insert to authenticated with check (true);

drop policy if exists "products_update_authenticated" on public.products;
create policy "products_update_authenticated"
on public.products for update to authenticated using (true) with check (true);

drop policy if exists "products_delete_authenticated" on public.products;
create policy "products_delete_authenticated"
on public.products for delete to authenticated using (true);

drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own"
on public.transactions for select to authenticated using (auth.uid() = user_id);

drop policy if exists "transaction_items_select_own" on public.transaction_items;
create policy "transaction_items_select_own"
on public.transaction_items for select to authenticated
using (
  exists (
    select 1 from public.transactions t
    where t.id = transaction_id and t.user_id = auth.uid()
  )
);

-- 5. FUNGSI TRANSAKSI AMAN
-- Memvalidasi stok, mengunci baris produk, mencatat transaksi dan detail,
-- serta mengurangi stok dalam satu transaksi database.
create or replace function public.create_sale(
  p_customer_name text,
  p_payment_method text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_transaction_id uuid;
  v_item record;
  v_product public.products%rowtype;
  v_qty integer;
  v_total numeric(14,2) := 0;
  v_subtotal numeric(14,2);
begin
  if v_user_id is null then
    raise exception 'Anda harus login untuk membuat transaksi.';
  end if;
  if p_payment_method not in ('Tunai','Transfer','QRIS') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang transaksi kosong.';
  end if;

  -- Gabungkan product_id yang sama supaya stok tidak lolos validasi ganda.
  for v_item in
    select (x->>'product_id')::uuid as product_id,
           sum((x->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) x
    group by (x->>'product_id')::uuid
    order by (x->>'product_id')::uuid
  loop
    if v_item.quantity is null or v_item.quantity < 1 then
      raise exception 'Jumlah barang tidak valid.';
    end if;
    select * into v_product
    from public.products
    where id = v_item.product_id
    for update;
    if not found then
      raise exception 'Produk tidak ditemukan.';
    end if;
    if v_product.stock < v_item.quantity then
      raise exception 'Stok % tidak mencukupi. Tersedia: % unit.',
        v_product.name, v_product.stock;
    end if;
    v_total := v_total + (v_product.price * v_item.quantity);
  end loop;

  insert into public.transactions(user_id, customer_name, payment_method, total)
  values (
    v_user_id,
    coalesce(nullif(trim(p_customer_name), ''), 'Pelanggan umum'),
    p_payment_method,
    v_total
  )
  returning id into v_transaction_id;

  for v_item in
    select (x->>'product_id')::uuid as product_id,
           sum((x->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) x
    group by (x->>'product_id')::uuid
    order by (x->>'product_id')::uuid
  loop
    select * into v_product from public.products
    where id = v_item.product_id for update;

    v_qty := v_item.quantity;
    v_subtotal := v_product.price * v_qty;

    insert into public.transaction_items(
      transaction_id, product_id, product_name, price, quantity, subtotal
    ) values (
      v_transaction_id, v_product.id, v_product.name,
      v_product.price, v_qty, v_subtotal
    );

    update public.products
    set stock = stock - v_qty, updated_at = now()
    where id = v_product.id;
  end loop;

  return v_transaction_id;
end;
$$;

revoke all on function public.create_sale(text,text,jsonb) from public;
grant execute on function public.create_sale(text,text,jsonb) to authenticated;

-- 6. CONTOH DATA AWAL (opsional)
-- Hilangkan komentar "--" pada perintah INSERT di bawah jika ingin contoh barang.
-- Jalankan satu kali saja agar tidak membuat data ganda.
-- insert into public.products(name,category,price,stock,description) values
-- ('PlayStation 5 Slim','Konsol',7800000,3,'Konsol game generasi terbaru'),
-- ('DualSense Wireless Controller','Aksesori',950000,8,'Controller wireless'),
-- ('EA Sports FC 26','Game',850000,5,'Game sepak bola');
