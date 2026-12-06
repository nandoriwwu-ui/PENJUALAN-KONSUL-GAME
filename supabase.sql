-- ============================================
-- DATA AWAL GAMESTORE
-- 6 PRODUK, TOTAL STOK AKHIR 399 UNIT
-- 3 TRANSAKSI, RIWAYAT DAN LAPORAN PENJUALAN
-- ============================================

DO $$
DECLARE
    v_user_id UUID;
    v_t1 UUID;
    v_t2 UUID;
    v_t3 UUID;
BEGIN

    SELECT id INTO v_user_id
    FROM auth.users
    WHERE lower(email) = lower('marioriwu4@gmail.com')
    LIMIT 1;

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Akun administrator belum ditemukan di Supabase Auth';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.products
        WHERE name IN ('PS1','PS2','PS3','PS4','PS5','Nintendo Switch')
    ) THEN
        RAISE EXCEPTION 'Data GameStore sudah ada. Hindari memasukkan data dua kali.';
    END IF;

    -- ============================================
    -- 1. DATA BARANG
    -- Stok awal 420 unit
    -- ============================================

    INSERT INTO public.products
    (name, category, price, stock, description)
    VALUES
    ('PS1', 'Konsol Game', 3500000, 84, 'PlayStation 1'),
    ('PS2', 'Konsol Game', 4200000, 84, 'PlayStation 2'),
    ('PS3', 'Konsol Game', 5000000, 84, 'PlayStation 3'),
    ('PS4', 'Konsol Game', 6200000, 84, 'PlayStation 4'),
    ('PS5', 'Konsol Game', 7500000, 84, 'PlayStation 5'),
    ('Nintendo Switch', 'Konsol Game', 4500000, 0, 'Nintendo Switch');

    -- ============================================
    -- 2. TRANSAKSI PERTAMA
    -- Pelanggan: Andi Pratama
    -- ============================================

    INSERT INTO public.transactions
    (user_id, customer_name, payment_method, total, created_at)
    VALUES
    (v_user_id, 'Andi Pratama', 'Transfer', 32600000,
     NOW() - INTERVAL '3 days')
    RETURNING id INTO v_t1;

    INSERT INTO public.transaction_items
    (transaction_id, product_id, product_name, price, quantity, subtotal)
    SELECT v_t1, id, name, price, 4, price * 4
    FROM public.products WHERE name = 'PS1';

    INSERT INTO public.transaction_items
    (transaction_id, product_id, product_name, price, quantity, subtotal)
    SELECT v_t1, id, name, price, 3, price * 3
    FROM public.products WHERE name = 'PS4';

    -- ============================================
    -- 3. TRANSAKSI KEDUA
    -- Pelanggan: Budi Santoso
    -- ============================================

    INSERT INTO public.transactions
    (user_id, customer_name, payment_method, total, created_at)
    VALUES
    (v_user_id, 'Budi Santoso', 'Tunai', 46800000,
     NOW() - INTERVAL '2 days')
    RETURNING id INTO v_t2;

    INSERT INTO public.transaction_items
    (transaction_id, product_id, product_name, price, quantity, subtotal)
    SELECT v_t2, id, name, price, 4, price * 4
    FROM public.products WHERE name = 'PS2';

    INSERT INTO public.transaction_items
    (transaction_id, product_id, product_name, price, quantity, subtotal)
    SELECT v_t2, id, name, price, 4, price * 4
    FROM public.products WHERE name = 'PS5';

    -- ============================================
    -- 4. TRANSAKSI KETIGA
    -- Pelanggan: Citra Lestari
    -- ============================================

    INSERT INTO public.transactions
    (user_id, customer_name, payment_method, total, created_at)
    VALUES
    (v_user_id, 'Citra Lestari', 'QRIS', 30900000,
     NOW() - INTERVAL '1 day')
    RETURNING id INTO v_t3;

    INSERT INTO public.transaction_items
    (transaction_id, product_id, product_name, price, quantity, subtotal)
    SELECT v_t3, id, name, price, 3, price * 3
    FROM public.products WHERE name = 'PS3';

    INSERT INTO public.transaction_items
    (transaction_id, product_id, product_name, price, quantity, subtotal)
    SELECT v_t3, id, name, price, 1, price
    FROM public.products WHERE name = 'PS1';

    INSERT INTO public.transaction_items
    (transaction_id, product_id, product_name, price, quantity, subtotal)
    SELECT v_t3, id, name, price, 2, price * 2
    FROM public.products WHERE name = 'PS4';

    -- ============================================
    -- 5. PENGURANGAN STOK OTOMATIS
    -- Total barang terjual: 21 unit
    -- ============================================

    UPDATE public.products SET stock = stock - 5
    WHERE name = 'PS1';

    UPDATE public.products SET stock = stock - 4
    WHERE name = 'PS2';

    UPDATE public.products SET stock = stock - 3
    WHERE name = 'PS3';

    UPDATE public.products SET stock = stock - 5
    WHERE name = 'PS4';

    UPDATE public.products SET stock = stock - 4
    WHERE name = 'PS5';

END $$;

-- ============================================
-- 6. CEK DATA BARANG
-- ============================================

SELECT
    name AS nama_barang,
    category AS kategori,
    price AS harga,
    stock AS stok
FROM public.products
ORDER BY name;

-- ============================================
-- 7. CEK TOTAL STOK
-- ============================================

SELECT
    COUNT(*) AS total_produk,
    SUM(stock) AS total_stok
FROM public.products;

-- ============================================
-- 8. CEK RIWAYAT TRANSAKSI
-- ============================================

SELECT
    id,
    customer_name AS pelanggan,
    payment_method AS pembayaran,
    total AS total_transaksi,
    created_at AS tanggal
FROM public.transactions
WHERE user_id = (
    SELECT id FROM auth.users
    WHERE lower(email) = lower('marioriwu4@gmail.com')
    LIMIT 1
)
ORDER BY created_at DESC;

-- ============================================
-- 9. LAPORAN PENJUALAN
-- ============================================

SELECT
    COUNT(*) AS jumlah_transaksi,
    COALESCE(SUM(total), 0) AS total_omzet,
    COALESCE(AVG(total), 0) AS rata_rata_transaksi
FROM public.transactions
WHERE user_id = (
    SELECT id FROM auth.users
    WHERE lower(email) = lower('marioriwu4@gmail.com')
    LIMIT 1
);
