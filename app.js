
document.addEventListener("DOMContentLoaded", async () => {
  const $ = (id) => document.getElementById(id);

  // ==================================================
  // 1. KONEKSI SUPABASE
  // ==================================================

  const URL = window.GAMESTORE_SUPABASE_URL;
  const KEY = window.GAMESTORE_SUPABASE_ANON_KEY;

  if (!window.supabase || !URL || !KEY) {
    alert("Koneksi Supabase belum tersedia. Periksa config.js dan urutan script di index.html.");
    return;
  }

  const db = window.supabase.createClient(URL, KEY);

  // ==================================================
  // 2. VARIABEL APLIKASI
  // ==================================================

  let currentUser = null;
  let currentProfile = null;
  let currentRole = "";
  let products = [];
  let transactions = [];
  let cart = [];
  let activeCategory = "Semua";

  const BUCKET_NAME = "product-images";

  // ==================================================
  // 3. FORMAT DAN PESAN
  // ==================================================

  const rupiah = (value) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value || 0));
  };

  const showMessage = (id, message, success = false) => {
    const element = $(id);
    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "green" : "red";
  };

  const escapeHTML = (value) => {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  };

  const getProductName = (product) =>
    product.name || product.product_name || "Produk";

  const getProductImage = (product) =>
    product.image_url || product.image || "";

  const getTransactionTotal = (transaction) =>
    Number(
      transaction.total_amount ??
      transaction.total_price ??
      transaction.total ??
      0
    );

  // ==================================================
  // 4. TAMPILAN LOGIN DAN APLIKASI
  // ==================================================

  function showLogin() {
    if ($("loginScreen")) $("loginScreen").style.display = "flex";
    if ($("appScreen")) $("appScreen").style.display = "none";
    if ($("customerStore")) $("customerStore").style.display = "none";
  }

  function showApplication() {
    if ($("loginScreen")) $("loginScreen").style.display = "none";

    if (currentRole === "admin") {
      if ($("appScreen")) $("appScreen").style.display = "block";
      if ($("customerStore")) $("customerStore").style.display = "none";

      if ($("userEmail")) {
        $("userEmail").textContent = currentUser.email;
      }

      if ($("userRole")) {
        $("userRole").textContent = "Administrator";
      }

      openPage("dashboard");
    } else {
      if ($("appScreen")) $("appScreen").style.display = "none";
      if ($("customerStore")) $("customerStore").style.display = "block";

      if ($("userEmail")) {
        $("userEmail").textContent = currentUser.email;
      }

      loadStoreProducts();
    }
  }

  function openPage(pageName) {
    document.querySelectorAll("[id^='page-']").forEach((page) => {
      page.style.display = "none";
    });

    const selectedPage = $("page-" + pageName);

    if (selectedPage) {
      selectedPage.style.display = "block";
    }

    document.querySelectorAll("[data-page]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageName
      );
    });

    if (pageName === "dashboard") refreshDashboard();
    if (pageName === "products") loadProducts();
    if (pageName === "history") loadHistory();
    if (pageName === "reports") loadReports();
  }

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      openPage(button.dataset.page);
    });
  });

  // ==================================================
  // 5. MEMUAT PROFIL PENGGUNA
  // ==================================================

  async function loadUser(user) {
    currentUser = user;

    const { data, error } = await db
      .from("profiles")
      .select("id, email, role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      throw new Error("Gagal membaca profil: " + error.message);
    }

    if (!data) {
      throw new Error(
        "Profil pengguna belum ditemukan. Periksa tabel profiles dan pastikan ID profil sama dengan ID pengguna Auth."
      );
    }

    currentProfile = data;
    currentRole = String(data.role || "").toLowerCase();

    if (currentRole !== "admin" && currentRole !== "customer") {
      throw new Error("Role akun tidak dikenali: " + currentRole);
    }

    showApplication();

    if (currentRole === "admin") {
      await refreshAll();
    } else {
      await loadStoreProducts();
    }
  }

  // ==================================================
  // 6. LOGIN
  // ==================================================

  if ($("loginForm")) {
    $("loginForm").addEventListener("submit", async (event) => {
      event.preventDefault();

      const email = $("email")?.value.trim();
      const password = $("password")?.value;

      if (!email || !password) {
        showMessage("loginMessage", "Masukkan email dan password.");
        return;
      }

      const button = $("loginButton");

      if (button) {
        button.disabled = true;
        button.textContent = "Memeriksa...";
      }

      showMessage("loginMessage", "");

      try {
        const { data, error } = await db.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        await loadUser(data.user);

        showMessage("loginMessage", "Login berhasil.", true);

      } catch (error) {
        console.error("LOGIN ERROR:", error);

        showLogin();

        showMessage(
          "loginMessage",
          "Login gagal: " + error.message
        );

      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = "Masuk";
        }
      }
    });
  }

  // ==================================================
  // 7. LOGOUT
  // ==================================================

  async function logout() {
    const { error } = await db.auth.signOut();

    if (error) {
      alert("Gagal keluar: " + error.message);
      return;
    }

    currentUser = null;
    currentProfile = null;
    currentRole = "";
    products = [];
    transactions = [];
    cart = [];

    showLogin();

    if ($("loginForm")) $("loginForm").reset();
    showMessage("loginMessage", "");
  }

  if ($("logoutButton")) {
    $("logoutButton").addEventListener("click", logout);
  }

  if ($("customerLogoutButton")) {
    $("customerLogoutButton").addEventListener("click", logout);
  }

  // ==================================================
  // 8. MEMUAT DATA PRODUK
  // ==================================================

  async function loadProducts() {
    const { data, error } = await db
      .from("products")
      .select("*");

    if (error) {
      console.error("PRODUCT ERROR:", error);
      showMessage("productMessage", "Gagal memuat produk: " + error.message);
      return;
    }

    products = data || [];

    renderProductsTable();
    updateProductSelect();
    updateDashboardNumbers();
  }

  // ==================================================
  // 9. TABEL DATA BARANG ADMIN
  // ==================================================

  function renderProductsTable() {
    const table = $("productsTable");
    if (!table) return;

    if (products.length === 0) {
      table.innerHTML = `
        <tr>
          <td colspan="7">Belum ada data produk.</td>
        </tr>
      `;
      return;
    }

    table.innerHTML = products.map((product) => {
      const image = getProductImage(product);

      return `
        <tr>
          <td>
            ${image
              ? `<img src="${escapeHTML(image)}" width="55" height="55" style="object-fit:cover;border-radius:8px;">`
              : "Tidak ada foto"}
          </td>
          <td>${escapeHTML(getProductName(product))}</td>
          <td>${escapeHTML(product.category || "-")}</td>
          <td>${rupiah(product.price)}</td>
          <td>${Number(product.stock || 0)}</td>
          <td>
            <button type="button" class="delete-product"
              data-id="${escapeHTML(product.id)}">
              Hapus
            </button>
          </td>
        </tr>
      `;
    }).join("");

    table.querySelectorAll(".delete-product").forEach((button) => {
      button.addEventListener("click", () => {
        deleteProduct(button.dataset.id);
      });
    });
  }

  // ==================================================
  // 10. UPLOAD FOTO PRODUK
  // ==================================================

  async function uploadProductImage(file) {
    if (!file) return "";

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      throw new Error("Foto harus JPG, PNG, atau WEBP.");
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Ukuran foto maksimal 5 MB.");
    }

    const extension = file.name.split(".").pop().toLowerCase();
    const fileName =
      "produk-" + Date.now() + "-" +
      Math.random().toString(36).slice(2) + "." + extension;

    const { error } = await db.storage
      .from(BUCKET_NAME)
      .upload(fileName, file, {
        cacheControl: "3600",
        upsert: false
      });

    if (error) throw error;

    const { data } = db.storage
      .from(BUCKET_NAME)
      .getPublicUrl(fileName);

    return data.publicUrl;
  }

  if ($("productImage") && $("productImagePreview")) {
    $("productImage").addEventListener("change", () => {
      const file = $("productImage").files[0];

      if (!file) {
        $("productImagePreview").src = "";
        return;
      }

      $("productImagePreview").src = URL.createObjectURL(file);
    });
  }

  // ==================================================
  // 11. TAMBAH PRODUK
  // ==================================================

  if ($("productForm")) {
    $("productForm").addEventListener("submit", async (event) => {
      event.preventDefault();

      if (currentRole !== "admin") {
        showMessage("productMessage", "Hanya admin yang dapat menambah produk.");
        return;
      }

      const button = $("saveProductButton");

      try {
        if (button) {
          button.disabled = true;
          button.textContent = "Menyimpan...";
        }

        const name = $("productName")?.value.trim();
        const category = $("productCategory")?.value;
        const price = Number($("productPrice")?.value);
        const stock = Number($("productStock")?.value);
        const file = $("productImage")?.files[0];

        if (!name || !category) {
          throw new Error("Nama dan kategori produk harus diisi.");
        }

        if (!Number.isFinite(price) || price <= 0) {
          throw new Error("Harga produk harus lebih dari 0.");
        }

        if (!Number.isInteger(stock) || stock < 0) {
          throw new Error("Stok produk tidak valid.");
        }

        let imageUrl = "";

        if (file) {
          imageUrl = await uploadProductImage(file);
        }

        const { error } = await db
          .from("products")
          .insert([{
            name,
            category,
            price,
            stock,
            image_url: imageUrl
          }]);

        if (error) throw error;

        $("productForm").reset();

        if ($("productImagePreview")) {
          $("productImagePreview").src = "";
        }

        showMessage("productMessage", "Produk berhasil ditambahkan.", true);

        await loadProducts();

      } catch (error) {
        console.error("ADD PRODUCT ERROR:", error);
        showMessage("productMessage", "Gagal menambah produk: " + error.message);

      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = "Simpan Produk";
        }
      }
    });
  }

  // ==================================================
  // 12. HAPUS PRODUK
  // ==================================================

  async function deleteProduct(id) {
    if (currentRole !== "admin") return;

    const confirmed = confirm("Apakah kamu yakin ingin menghapus produk ini?");
    if (!confirmed) return;

    const { error } = await db
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      alert("Produk gagal dihapus: " + error.message);
      return;
    }

    alert("Produk berhasil dihapus.");
    await refreshAll();
  }

  // ==================================================
  // 13. PILIHAN PRODUK TRANSAKSI ADMIN
  // ==================================================

  function updateProductSelect() {
    const select = $("transactionProduct");
    if (!select) return;

    select.innerHTML = `
      <option value="">Pilih produk</option>
      ${products.map((product) => `
        <option value="${escapeHTML(product.id)}">
          ${escapeHTML(getProductName(product))}
          - ${rupiah(product.price)}
          (Stok: ${Number(product.stock || 0)})
        </option>
      `).join("")}
    `;
  }

  // ==================================================
  // 14. TRANSAKSI ADMIN - UUID
  // ==================================================

  if ($("transactionForm")) {
    $("transactionForm").addEventListener("submit", async (event) => {
      event.preventDefault();

      if (currentRole !== "admin") {
        showMessage("transactionMessage", "Hanya admin yang dapat membuat transaksi.");
        return;
      }

      const button = $("saveTransactionButton");

      try {
        if (button) {
          button.disabled = true;
          button.textContent = "Memproses...";
        }

        const customer = $("customerName")?.value.trim();
        const productId = $("transactionProduct")?.value;
        const quantity = Number($("quantity")?.value);
        const payment = $("paymentMethod")?.value;

        if (!customer || !productId || !payment) {
          throw new Error("Lengkapi semua data transaksi.");
        }

        if (!Number.isInteger(quantity) || quantity < 1) {
          throw new Error("Jumlah pembelian minimal 1.");
        }

        const { data, error } = await db.rpc("create_game_sale", {
          p_customer_name: customer,
          p_payment_method: payment,
          p_product_id: productId,
          p_quantity: quantity
        });

        if (error) throw error;

        showMessage(
          "transactionMessage",
          "Transaksi berhasil. ID: " + data,
          true
        );

        $("transactionForm").reset();

        if ($("quantity")) {
          $("quantity").value = 1;
        }

        await refreshAll();

      } catch (error) {
        console.error("TRANSAKSI ADMIN ERROR:", error);

        showMessage(
          "transactionMessage",
          "Transaksi gagal: " + error.message
        );

      } finally {
        if (button) {
          button.disabled = false;
          button.textContent = "Simpan Transaksi";
        }
      }
    });
  }

  // ==================================================
  // 15. TOKO ONLINE PELANGGAN
  // ==================================================

  async function loadStoreProducts() {
    const { data, error } = await db
      .from("products")
      .select("*");

    if (error) {
      console.error("STORE ERROR:", error);
      showMessage("storeMessage", "Gagal memuat toko: " + error.message);
      return;
    }

    products = data || [];

    renderStoreProducts();
    updateCart();
  }

  function renderStoreProducts() {
    const grid = $("storeProductGrid");
    if (!grid) return;

    let filtered = [...products];

    const keyword = $("storeSearch")?.value.toLowerCase().trim();

    if (keyword) {
      filtered = filtered.filter((product) =>
        getProductName(product).toLowerCase().includes(keyword)
      );
    }

    if (activeCategory !== "Semua") {
      filtered = filtered.filter((product) =>
        String(product.category || "").toLowerCase() ===
        activeCategory.toLowerCase()
      );
    }

    if ($("storeProductCount")) {
      $("storeProductCount").textContent = filtered.length + " Produk";
    }

    if (filtered.length === 0) {
      grid.innerHTML = "<p>Produk tidak ditemukan.</p>";
      return;
    }

    grid.innerHTML = filtered.map((product) => {
      const image = getProductImage(product);
      const stock = Number(product.stock || 0);

      return `
        <div class="store-product-card">
          <img
            src="${image ? escapeHTML(image) : ""}"
            alt="${escapeHTML(getProductName(product))}"
            onerror="this.style.display='none'"
          >

          <h3>${escapeHTML(getProductName(product))}</h3>
          <p>${escapeHTML(product.category || "")}</p>
          <strong>${rupiah(product.price)}</strong>
          <p>Stok: ${stock}</p>

          <button
            type="button"
            class="add-to-cart"
            data-id="${escapeHTML(product.id)}"
            ${stock <= 0 ? "disabled" : ""}
          >
            ${stock <= 0 ? "Stok Habis" : "Tambah ke Keranjang"}
          </button>
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".add-to-cart").forEach((button) => {
      button.addEventListener("click", () => {
        addToCart(button.dataset.id);
      });
    });
  }

  if ($("storeSearch")) {
    $("storeSearch").addEventListener("input", renderStoreProducts);
  }

  if ($("storeSearchButton")) {
    $("storeSearchButton").addEventListener("click", renderStoreProducts);
  }

  document.querySelectorAll("[data-category]").forEach((button) => {
    button.addEventListener("click", () => {
      activeCategory = button.dataset.category || "Semua";
      renderStoreProducts();
    });
  });

  // ==================================================
  // 16. KERANJANG
  // ==================================================

  function addToCart(productId) {
    const product = products.find((item) => item.id === productId);

    if (!product) {
      alert("Produk tidak ditemukan.");
      return;
    }

    const stock = Number(product.stock || 0);

    const existing = cart.find((item) => item.productId === productId);
    const currentQuantity = existing ? existing.quantity : 0;

    if (currentQuantity + 1 > stock) {
      alert("Jumlah melebihi stok produk.");
      return;
    }

    if (existing) {
      existing.quantity += 1;
    } else {
      cart.push({
        productId: product.id,
        quantity: 1
      });
    }

    updateCart();
    showMessage("storeMessage", "Produk ditambahkan ke keranjang.", true);
  }

  function updateCart() {
    const cartItems = $("cartItems");
    const totalElement = $("cartTotal");

    let total = 0;
    let count = 0;

    const cartHTML = cart.map((item) => {
      const product = products.find((p) => p.id === item.productId);

      if (!product) return "";

      const subtotal = Number(product.price || 0) * item.quantity;

      total += subtotal;
      count += item.quantity;

      return `
        <div class="cart-item">
          <div>
            <strong>${escapeHTML(getProductName(product))}</strong>
            <p>${rupiah(product.price)} x ${item.quantity}</p>
            <p>Subtotal: ${rupiah(subtotal)}</p>
          </div>

          <div>
            <button type="button" class="cart-minus"
              data-id="${escapeHTML(product.id)}">-</button>

            <button type="button" class="cart-plus"
              data-id="${escapeHTML(product.id)}">+</button>

            <button type="button" class="cart-remove"
              data-id="${escapeHTML(product.id)}">Hapus</button>
          </div>
        </div>
      `;
    }).join("");

    if (cartItems) {
      cartItems.innerHTML = cartHTML || "<p>Keranjang masih kosong.</p>";
    }

    if (totalElement) {
      totalElement.textContent = rupiah(total);
    }

    if ($("cartCount")) {
      $("cartCount").textContent = count;
    }

    if (cartItems) {
      cartItems.querySelectorAll(".cart-minus").forEach((button) => {
        button.addEventListener("click", () => changeCart(button.dataset.id, -1));
      });

      cartItems.querySelectorAll(".cart-plus").forEach((button) => {
        button.addEventListener("click", () => changeCart(button.dataset.id, 1));
      });

      cartItems.querySelectorAll(".cart-remove").forEach((button) => {
        button.addEventListener("click", () => removeFromCart(button.dataset.id));
      });
    }
  }

  function changeCart(productId, amount) {
    const item = cart.find((entry) => entry.productId === productId);
    const product = products.find((entry) => entry.id === productId);

    if (!item || !product) return;

    const nextQuantity = item.quantity + amount;

    if (nextQuantity <= 0) {
      removeFromCart(productId);
      return;
    }

    if (nextQuantity > Number(product.stock || 0)) {
      alert("Jumlah melebihi stok yang tersedia.");
      return;
    }

    item.quantity = nextQuantity;
    updateCart();
  }

  function removeFromCart(productId) {
    cart = cart.filter((item) => item.productId !== productId);
    updateCart();
  }

  if ($("cartToggle")) {
    $("cartToggle").addEventListener("click", () => {
      if ($("cartPanel")) {
        $("cartPanel").classList.toggle("active");
      }
    });
  }

  if ($("cartClose")) {
    $("cartClose").addEventListener("click", () => {
      if ($("cartPanel")) {
        $("cartPanel").classList.remove("active");
      }
    });
  }

  // ==================================================
  // 17. CHECKOUT PELANGGAN - UUID
  // ==================================================

  if ($("checkoutButton")) {
    $("checkoutButton").addEventListener("click", async () => {
      if (!currentUser) {
        showMessage("checkoutMessage", "Silakan login terlebih dahulu.");
        return;
      }

      if (cart.length === 0) {
        showMessage("checkoutMessage", "Keranjang masih kosong.");
        return;
      }

      const payment = $("cartPayment")?.value;

      if (!payment) {
        showMessage("checkoutMessage", "Pilih metode pembayaran.");
        return;
      }

      const button = $("checkoutButton");

      try {
        button.disabled = true;
        button.textContent = "Memproses Pesanan...";

        for (const item of [...cart]) {
          const { data, error } = await db.rpc("create_game_sale", {
            p_customer_name: currentUser.email,
            p_payment_method: payment,
            p_product_id: item.productId,
            p_quantity: item.quantity
          });

          if (error) throw error;

          console.log("Pesanan berhasil. ID:", data);
        }

        cart = [];

        showMessage(
          "checkoutMessage",
          "Pesanan berhasil dibuat. Terima kasih sudah berbelanja!",
          true
        );

        await loadStoreProducts();

      } catch (error) {
        console.error("CHECKOUT ERROR:", error);

        showMessage(
          "checkoutMessage",
          "Pesanan gagal: " + error.message
        );

      } finally {
        button.disabled = false;
        button.textContent = "Buat Pesanan";
      }
    });
  }

  // ==================================================
  // 18. RIWAYAT TRANSAKSI
  // ==================================================

  async function loadHistory() {
    const { data, error } = await db
      .from("transactions")
      .select("*");

    if (error) {
      console.error("HISTORY ERROR:", error);
      showMessage("reportMessage", "Gagal memuat transaksi: " + error.message);
      return;
    }

    transactions = (data || []).sort((a, b) => {
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

    renderHistory();
  }

  function renderHistory() {
    const table = $("historyTable");
    if (!table) return;

    if (transactions.length === 0) {
      table.innerHTML = `
        <tr>
          <td colspan="6">Belum ada riwayat transaksi.</td>
        </tr>
      `;
      return;
    }

    table.innerHTML = transactions.map((transaction) => `
      <tr>
        <td>${escapeHTML(transaction.id)}</td>
        <td>${escapeHTML(transaction.customer_name || "-")}</td>
        <td>${escapeHTML(transaction.payment_method || "-")}</td>
        <td>${rupiah(getTransactionTotal(transaction))}</td>
        <td>${escapeHTML(
          transaction.created_at
            ? new Date(transaction.created_at).toLocaleString("id-ID")
            : "-"
        )}</td>
      </tr>
    `).join("");
  }

  // ==================================================
  // 19. DASHBOARD ADMIN
  // ==================================================

  function updateDashboardNumbers() {
    const totalStock = products.reduce((sum, product) => {
      return sum + Number(product.stock || 0);
    }, 0);

    if ($("totalProducts")) {
      $("totalProducts").textContent = products.length;
    }

    if ($("totalStock")) {
      $("totalStock").textContent = totalStock;
    }

    if ($("totalTransactions")) {
      $("totalTransactions").textContent = transactions.length;
    }

    const totalSales = transactions.reduce((sum, transaction) => {
      return sum + getTransactionTotal(transaction);
    }, 0);

    if ($("totalSales")) {
      $("totalSales").textContent = rupiah(totalSales);
    }
  }

  async function refreshDashboard() {
    updateDashboardNumbers();
  }

  // ==================================================
  // 20. LAPORAN PENJUALAN
  // ==================================================

  async function loadReports() {
    const { data, error } = await db
      .from("transactions")
      .select("*");

    if (error) {
      console.error("REPORT ERROR:", error);
      showMessage("reportMessage", "Gagal memuat laporan: " + error.message);
      return;
    }

    transactions = (data || []).sort((a, b) => {
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

    const totalIncome = transactions.reduce((sum, transaction) => {
      return sum + getTransactionTotal(transaction);
    }, 0);

    if ($("reportCount")) {
      $("reportCount").textContent = transactions.length;
    }

    if ($("reportIncome")) {
      $("reportIncome").textContent = rupiah(totalIncome);
    }

    const table = $("reportTable");

    if (table) {
      if (transactions.length === 0) {
        table.innerHTML = `
          <tr>
            <td colspan="5">Belum ada data laporan.</td>
          </tr>
        `;
      } else {
        table.innerHTML = transactions.map((transaction) => `
          <tr>
            <td>${escapeHTML(transaction.id)}</td>
            <td>${escapeHTML(transaction.customer_name || "-")}</td>
            <td>${escapeHTML(transaction.payment_method || "-")}</td>
            <td>${rupiah(getTransactionTotal(transaction))}</td>
            <td>${escapeHTML(
              transaction.created_at
                ? new Date(transaction.created_at).toLocaleString("id-ID")
                : "-"
            )}</td>
          </tr>
        `).join("");
      }
    }

    updateDashboardNumbers();
  }

  if ($("refreshDashboard")) {
    $("refreshDashboard").addEventListener("click", refreshAll);
  }

  if ($("refreshReports")) {
    $("refreshReports").addEventListener("click", loadReports);
  }

  // ==================================================
  // 21. DOWNLOAD LAPORAN CSV
  // ==================================================

  if ($("downloadReport")) {
    $("downloadReport").addEventListener("click", async () => {
      if (transactions.length === 0) {
        await loadReports();
      }

      if (transactions.length === 0) {
        alert("Belum ada transaksi untuk diunduh.");
        return;
      }

      const rows = [
        ["ID Transaksi", "Pelanggan", "Pembayaran", "Total", "Tanggal"]
      ];

      transactions.forEach((transaction) => {
        rows.push([
          transaction.id,
          transaction.customer_name || "",
          transaction.payment_method || "",
          getTransactionTotal(transaction),
          transaction.created_at || ""
        ]);
      });

      const csv = rows.map((row) =>
        row.map((value) =>
          '"' + String(value ?? "").replace(/"/g, '""') + '"'
        ).join(",")
      ).join("\n");

      const blob = new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;"
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "laporan-penjualan-gamestore.csv";
      link.click();

      URL.revokeObjectURL(url);
    });
  }

  // ==================================================
  // 22. CETAK LAPORAN
  // ==================================================

  if ($("printReport")) {
    $("printReport").addEventListener("click", () => {
      window.print();
    });
  }

  // ==================================================
  // 23. REFRESH SEMUA DATA
  // ==================================================

  async function refreshAll() {
    await loadProducts();
    await loadHistory();
    await loadReports();
    updateDashboardNumbers();
  }

  // ==================================================
  // 24. PERIKSA SESSION LOGIN
  // ==================================================

  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data.session) {
      await loadUser(data.session.user);
    } else {
      showLogin();
    }

  } catch (error) {
    console.error("SESSION ERROR:", error);
    showLogin();
    showMessage(
      "loginMessage",
      "Gagal memuat akun: " + error.message
    );
  }
});
