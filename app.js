
document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);

  // =====================================
  // FORMAT DAN PESAN
  // =====================================

  const rupiah = (value) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(Number(value || 0));

  function showMessage(id, message, success = false) {
    const element = $(id);
    if (!element) return;

    element.textContent = message;
    element.style.color = success ? "#16803c" : "#b42318";
  }

  function showLogin() {
    $("loginScreen").hidden = false;
    $("appScreen").hidden = true;
  }

  // =====================================
  // HUBUNGAN SUPABASE
  // =====================================

  if (
    !window.supabase ||
    !window.GAMESTORE_SUPABASE_URL ||
    !window.GAMESTORE_SUPABASE_ANON_KEY
  ) {
    showLogin();
    showMessage(
      "loginMessage",
      "Supabase belum terhubung. Periksa config.js."
    );
    return;
  }

  const db = window.supabase.createClient(
    window.GAMESTORE_SUPABASE_URL,
    window.GAMESTORE_SUPABASE_ANON_KEY
  );

  let currentUser = null;
  let currentRole = "customer";
  let products = [];
  let cart = [];
  let activeCategory = "Semua";

  // =====================================
  // TAMPILAN ADMIN DAN PELANGGAN
  // =====================================

  function showApplication(user, role) {
    $("loginScreen").hidden = true;
    $("appScreen").hidden = false;

    $("userEmail").textContent = user.email || "";
    $("userRole").textContent =
      role === "admin" ? "Administrator" : "Pelanggan";

    const isAdmin = role === "admin";

    const sidebar = document.querySelector(".sidebar");
    const mainContent = document.querySelector(".main-content");
    const customerStore = $("customerStore");

    if (sidebar) sidebar.hidden = !isAdmin;
    if (mainContent) mainContent.hidden = !isAdmin;
    if (customerStore) customerStore.hidden = isAdmin;

    document.querySelectorAll("[data-page]").forEach((button) => {
      button.hidden = !isAdmin;
    });

    if (isAdmin) {
      openPage("dashboard");
    }
  }

  // =====================================
  // PROFIL AKUN
  // =====================================

  async function getProfile(user) {
    const { data, error } = await db
      .from("profiles")
      .select("id, email, role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      throw new Error(
        "Profil akun belum ada. Periksa tabel profiles di Supabase."
      );
    }

    return data;
  }

  // =====================================
  // MEMUAT AKUN
  // =====================================

  async function loadUser(user) {
    const profile = await getProfile(user);

    currentUser = user;
    currentRole = profile.role;

    showApplication(user, currentRole);

    if (currentRole === "admin") {
      await refreshAll();
    } else {
      await loadProducts();
      renderStoreProducts();
      renderCart();
    }
  }

  // =====================================
  // LOGIN
  // =====================================

  $("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;
    const button = $("loginButton");

    button.disabled = true;
    button.textContent = "Memeriksa...";

    showMessage(
      "loginMessage",
      "Menghubungkan ke Supabase..."
    );

    try {
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      if (!data.user) {
        throw new Error("Akun tidak ditemukan.");
      }

      await loadUser(data.user);

      showMessage("loginMessage", "", true);

    } catch (error) {
      console.error("Login gagal:", error);

      showMessage(
        "loginMessage",
        "Login gagal: " + error.message
      );

      await db.auth.signOut();
      showLogin();

    } finally {
      button.disabled = false;
      button.textContent = "Masuk";
    }
  });

  // =====================================
  // NAVIGASI ADMIN
  // =====================================

  function openPage(pageName) {
    if (currentRole !== "admin") return;

    document.querySelectorAll(".page").forEach((page) => {
      page.hidden = true;
    });

    const selected = $("page-" + pageName);
    if (selected) selected.hidden = false;

    document.querySelectorAll("[data-page]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageName
      );
    });
  }

  document.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", async () => {
      const page = button.dataset.page;

      openPage(page);

      try {
        if (page === "products") await loadProducts();
        if (page === "transactions") await loadProducts();
        if (page === "history") await loadHistory();
        if (page === "reports") await loadReports();

      } catch (error) {
        console.error(error);
        alert("Gagal memuat halaman: " + error.message);
      }
    });
  });

  // =====================================
  // PREVIEW FOTO PRODUK
  // =====================================

  $("productImage").addEventListener("change", () => {
    const file = $("productImage").files[0];
    const preview = $("productImagePreview");

    if (!file) {
      preview.hidden = true;
      preview.removeAttribute("src");
      return;
    }

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowed.includes(file.type)) {
      showMessage(
        "productMessage",
        "Foto harus JPG, PNG, atau WEBP."
      );

      $("productImage").value = "";
      preview.hidden = true;
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showMessage(
        "productMessage",
        "Ukuran foto maksimal 5 MB."
      );

      $("productImage").value = "";
      preview.hidden = true;
      return;
    }

    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  });

  // =====================================
  // UPLOAD FOTO KE SUPABASE STORAGE
  // =====================================

  async function uploadProductImage(file) {
    if (!file) return null;

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowed.includes(file.type)) {
      throw new Error("Gunakan foto JPG, PNG, atau WEBP.");
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Ukuran foto maksimal 5 MB.");
    }

    const extension =
      file.type === "image/jpeg" ? "jpg" :
      file.type === "image/png" ? "png" : "webp";

    const filePath = `${crypto.randomUUID()}.${extension}`;

    const { error } = await db.storage
      .from("product-images")
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false
      });

    if (error) throw error;

    const { data } = db.storage
      .from("product-images")
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  // =====================================
  // MEMUAT PRODUK DARI DATABASE
  // =====================================

  async function loadProducts() {
    const { data, error } = await db
      .from("products")
      .select("id, name, category, price, stock, image_url")
      .order("id");

    if (error) throw error;

    products = data || [];

    renderProducts();
    fillProductOptions();
  }

  // =====================================
  // TAMPILAN DATA BARANG ADMIN
  // =====================================

  function renderProducts() {
    const table = $("productsTable");
    if (!table) return;

    table.innerHTML = "";

    products.forEach((product) => {
      const row = document.createElement("tr");

      const photoCell = document.createElement("td");

      if (product.image_url) {
        const image = document.createElement("img");

        image.src = product.image_url;
        image.alt = product.name;
        image.className = "product-photo";
        image.loading = "lazy";

        image.onerror = () => {
          photoCell.textContent = "Foto gagal dimuat";
          photoCell.className = "no-image";
        };

        photoCell.appendChild(image);
      } else {
        photoCell.textContent = "Belum ada foto";
        photoCell.className = "no-image";
      }

      row.appendChild(photoCell);

      [
        product.name,
        product.category || "-",
        rupiah(product.price),
        product.stock
      ].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const actionCell = document.createElement("td");

      if (currentRole === "admin") {
        const group = document.createElement("div");
        group.className = "action-buttons";

        const uploadButton = document.createElement("button");
        uploadButton.textContent = "Upload Foto";
        uploadButton.className = "small-button";

        uploadButton.addEventListener("click", () => {
          chooseProductPhoto(product);
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Hapus";
        deleteButton.className = "small-button delete-button";

        deleteButton.addEventListener("click", () => {
          deleteProduct(product);
        });

        group.append(uploadButton, deleteButton);
        actionCell.appendChild(group);
      } else {
        actionCell.textContent = "Pelanggan";
      }

      row.appendChild(actionCell);
      table.appendChild(row);
    });
  }

  // =====================================
  // PILIH PRODUK UNTUK TRANSAKSI ADMIN
  // =====================================

  function fillProductOptions() {
    const select = $("transactionProduct");
    if (!select) return;

    const previous = select.value;

    select.innerHTML =
      '<option value="">Pilih produk</option>';

    products.forEach((product) => {
      const option = document.createElement("option");

      option.value = String(product.id);
      option.textContent =
        `${product.name} - ${rupiah(product.price)} (Stok: ${product.stock})`;

      option.disabled = Number(product.stock) <= 0;

      select.appendChild(option);
    });

    if (previous) select.value = previous;
  }

  // =====================================
  // UPLOAD FOTO PRODUK YANG SUDAH ADA
  // =====================================

  function chooseProductPhoto(product) {
    const input = document.createElement("input");

    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp";

    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;

      try {
        const imageUrl = await uploadProductImage(file);

        const { error } = await db
          .from("products")
          .update({ image_url: imageUrl })
          .eq("id", product.id);

        if (error) throw error;

        alert("Foto produk berhasil disimpan.");
        await refreshAll();

      } catch (error) {
        console.error(error);
        alert("Upload foto gagal: " + error.message);
      }
    });

    input.click();
  }

  // =====================================
  // TAMBAH PRODUK
  // =====================================

  $("productForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    if (currentRole !== "admin") {
      showMessage(
        "productMessage",
        "Hanya admin yang dapat menambah produk."
      );
      return;
    }

    const name = $("productName").value.trim();
    const category = $("productCategory").value.trim();
    const price = Number($("productPrice").value);
    const stock = Number($("productStock").value);
    const file = $("productImage").files[0];

    if (
      !name ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      showMessage(
        "productMessage",
        "Periksa nama, harga, dan stok produk."
      );
      return;
    }

    const button = $("saveProductButton");
    button.disabled = true;
    button.textContent = "Menyimpan...";

    try {
      let imageUrl = null;

      if (file) {
        imageUrl = await uploadProductImage(file);
      }

      const { error } = await db
        .from("products")
        .insert({
          name,
          category,
          price,
          stock,
          image_url: imageUrl
        });

      if (error) throw error;

      $("productForm").reset();
      $("productCategory").value = "Game Konsol";
      $("productImagePreview").hidden = true;
      $("productImagePreview").removeAttribute("src");

      showMessage(
        "productMessage",
        "Produk berhasil disimpan.",
        true
      );

      await refreshAll();

    } catch (error) {
      console.error(error);

      showMessage(
        "productMessage",
        "Gagal menyimpan produk: " + error.message
      );

    } finally {
      button.disabled = false;
      button.textContent = "Simpan Produk";
    }
  });

  // =====================================
  // HAPUS PRODUK
  // =====================================

  async function deleteProduct(product) {
    if (!confirm(`Hapus produk ${product.name}?`)) return;

    try {
      const { error } = await db
        .from("products")
        .delete()
        .eq("id", product.id);

      if (error) throw error;

      alert("Produk berhasil dihapus.");
      await refreshAll();

    } catch (error) {
      console.error(error);

      alert(
        "Gagal menghapus produk: " + error.message +
        "\nProduk mungkin sudah digunakan dalam transaksi."
      );
    }
  }

 // =====================================
// TRANSAKSI ADMIN - UUID
// =====================================

$("transactionForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const customer = $("customerName").value.trim();
  const productId = $("transactionProduct").value;
  const quantity = Number($("quantity").value);
  const payment = $("paymentMethod").value;

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (
    !customer ||
    !uuidPattern.test(productId) ||
    !Number.isInteger(quantity) ||
    quantity <= 0
  ) {
    showMessage(
      "transactionMessage",
      "Data transaksi tidak valid. Periksa produk dan jumlah."
    );
    return;
  }

  const button = $("saveTransactionButton");
  button.disabled = true;
  button.textContent = "Menyimpan...";

  try {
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
    $("quantity").value = 1;

    await refreshAll();

  } catch (error) {
    console.error("Transaksi gagal:", error);

    showMessage(
      "transactionMessage",
      "Transaksi gagal: " + error.message
    );

  } finally {
    button.disabled = false;
    button.textContent = "Simpan Transaksi";
  }
});
      if (error) throw error;

      showMessage(
        "transactionMessage",
        "Transaksi berhasil. ID: " + data,
        true
      );

      $("transactionForm").reset();
      $("quantity").value = 1;

      await refreshAll();

    } catch (error) {
      console.error("Transaksi gagal:", error);

      showMessage(
        "transactionMessage",
        "Transaksi gagal: " + error.message
      );

    } finally {
      button.disabled = false;
      button.textContent = "Simpan Transaksi";
    }
  });

  // =====================================
  // TOKO ONLINE PELANGGAN
  // =====================================

  function renderStoreProducts() {
    const grid = $("storeProductGrid");
    if (!grid) return;

    grid.innerHTML = "";

    const search = ($("storeSearch")?.value || "")
      .trim()
      .toLowerCase();

    const shown = products.filter((product) => {
      const category = String(product.category || "").toLowerCase();

      const matchesCategory =
        activeCategory === "Semua" ||
        (activeCategory === "Sony PlayStation" &&
          category.includes("playstation")) ||
        (activeCategory === "Nintendo" &&
          category.includes("nintendo")) ||
        (activeCategory === "Aksesoris" &&
          category.includes("aksesoris"));

      const matchesSearch =
        `${product.name} ${product.category || ""}`
          .toLowerCase()
          .includes(search);

      return matchesCategory && matchesSearch;
    });

    $("storeProductCount").textContent =
      `${shown.length} produk`;

    if (!shown.length) {
      grid.innerHTML =
        "<p>Produk tidak ditemukan. Coba pencarian lain.</p>";
      return;
    }

    shown.forEach((product) => {
      const card = document.createElement("article");
      card.className = "store-product-card";

      const imageWrap = document.createElement("div");
      imageWrap.className = "store-product-image";

      if (product.image_url) {
        const image = document.createElement("img");

        image.src = product.image_url;
        image.alt = product.name;
        image.loading = "lazy";

        image.onerror = () => {
          imageWrap.innerHTML =
            '<span class="store-image-placeholder">🎮</span>';
        };

        imageWrap.appendChild(image);
      } else {
        const placeholder = document.createElement("span");
        placeholder.className = "store-image-placeholder";
        placeholder.textContent = "🎮";
        imageWrap.appendChild(placeholder);
      }

      const info = document.createElement("div");
      info.className = "store-product-info";

      const category = document.createElement("small");
      category.className = "product-category";
      category.textContent = product.category || "Game Konsol";

      const name = document.createElement("h3");
      name.textContent = product.name;

      const price = document.createElement("strong");
      price.className = "store-product-price";
      price.textContent = rupiah(product.price);

      const stock = document.createElement("small");
      stock.className = "store-product-stock";
      stock.textContent =
        Number(product.stock) > 0
          ? `Stok tersedia: ${product.stock}`
          : "Stok habis";

      const add = document.createElement("button");
      add.className = "add-cart-button";
      add.type = "button";
      add.textContent =
        Number(product.stock) > 0
          ? "Tambah ke Keranjang"
          : "Stok Habis";
      add.disabled = Number(product.stock) <= 0;

      add.addEventListener("click", () => addToCart(product));

      info.append(category, name, price, stock, add);
      card.append(imageWrap, info);
      grid.appendChild(card);
    });
  }

  // =====================================
  // TAMBAH KE KERANJANG
  // =====================================

  function addToCart(product) {
    const existing = cart.find(
      (item) => String(item.id) === String(product.id)
    );

    if (existing) {
      if (existing.quantity >= Number(product.stock)) {
        $("storeMessage").textContent =
          "Jumlah keranjang sudah mencapai stok tersedia.";
        return;
      }

      existing.quantity += 1;

    } else {
      cart.push({
        ...product,
        quantity: 1
      });
    }

    $("storeMessage").textContent =
      `${product.name} ditambahkan ke keranjang.`;

    renderCart();
  }

  // =====================================
  // TAMPILAN KERANJANG
  // =====================================

  function renderCart() {
    const container = $("cartItems");
    if (!container) return;

    container.innerHTML = "";

    const count = cart.reduce(
      (sum, item) => sum + item.quantity,
      0
    );

    $("cartCount").textContent = count;

    if (!cart.length) {
      container.innerHTML = "<p>Keranjang masih kosong.</p>";
    } else {
      cart.forEach((item) => {
        const row = document.createElement("div");
        row.className = "cart-item";

        const details = document.createElement("div");

        const name = document.createElement("strong");
        name.textContent = item.name;

        const price = document.createElement("small");
        price.textContent =
          `${rupiah(item.price)} × ${item.quantity}`;

        details.append(name, price);

        const controls = document.createElement("div");
        controls.className = "cart-quantity";

        const minus = document.createElement("button");
        minus.type = "button";
        minus.textContent = "−";
        minus.addEventListener("click", () => {
          changeCartQuantity(item.id, -1);
        });

        const quantity = document.createElement("span");
        quantity.textContent = item.quantity;

        const plus = document.createElement("button");
        plus.type = "button";
        plus.textContent = "+";
        plus.disabled =
          item.quantity >= Number(item.stock);

        plus.addEventListener("click", () => {
          changeCartQuantity(item.id, 1);
        });

        controls.append(minus, quantity, plus);
        row.append(details, controls);
        container.appendChild(row);
      });
    }

    const total = cart.reduce(
      (sum, item) =>
        sum + Number(item.price) * item.quantity,
      0
    );

    $("cartTotal").textContent = rupiah(total);
    $("checkoutButton").disabled = !cart.length;
  }

  function changeCartQuantity(productId, change) {
    const item = cart.find(
      (entry) => String(entry.id) === String(productId)
    );

    if (!item) return;

    item.quantity += change;

    if (item.quantity <= 0) {
      cart = cart.filter(
        (entry) => String(entry.id) !== String(productId)
      );
    }

    if (item && item.quantity > Number(item.stock)) {
      item.quantity = Number(item.stock);
    }

    renderCart();
  }

  // =====================================
  // FILTER KATEGORI DAN PENCARIAN
  // =====================================

  document.querySelectorAll(".category-button").forEach((button) => {
    button.addEventListener("click", () => {
      activeCategory = button.dataset.category;

      document.querySelectorAll(".category-button").forEach((item) => {
        item.classList.toggle("active", item === button);
      });

      renderStoreProducts();
    });
  });

  $("storeSearch")?.addEventListener(
    "input",
    renderStoreProducts
  );

  $("storeSearchButton")?.addEventListener(
    "click",
    renderStoreProducts
  );

  $("cartToggle")?.addEventListener("click", () => {
    $("cartPanel").hidden = false;
  });

  $("cartClose")?.addEventListener("click", () => {
    $("cartPanel").hidden = true;
  });

  // =====================================
// CHECKOUT PELANGGAN - UUID
// =====================================

$("checkoutButton")?.addEventListener("click", async () => {
  if (!cart.length || !currentUser) return;

  const button = $("checkoutButton");
  button.disabled = true;
  button.textContent = "Memproses...";

  showMessage(
    "checkoutMessage",
    "Sedang menyimpan pesanan..."
  );

  const customerName =
    currentUser.user_metadata?.full_name ||
    currentUser.email?.split("@")[0] ||
    "Pelanggan";

  const payment = $("cartPayment").value;

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  try {
    for (const item of cart) {
      if (!uuidPattern.test(String(item.id))) {
        throw new Error(
          "ID produk tidak valid: " + item.name
        );
      }

      const { error } = await db.rpc("create_game_sale", {
        p_customer_name: customerName,
        p_payment_method: payment,
        p_product_id: String(item.id),
        p_quantity: Number(item.quantity)
      });

      if (error) throw error;
    }

    cart = [];
    renderCart();

    await loadProducts();
    renderStoreProducts();

    showMessage(
      "checkoutMessage",
      "Pesanan berhasil dibuat. Terima kasih sudah berbelanja!",
      true
    );

  } catch (error) {
    console.error("Checkout gagal:", error);

    showMessage(
      "checkoutMessage",
      "Pesanan gagal: " + error.message
    );

  } finally {
    button.disabled = cart.length === 0;
    button.textContent = "Buat Pesanan";
  }
});

  // =====================================
  // RIWAYAT TRANSAKSI
  // =====================================

  async function loadHistory() {
    let query = db
      .from("transactions")
      .select(
        "id, user_id, customer_name, payment_method, total, created_at"
      )
      .order("created_at", { ascending: false });

    if (currentRole !== "admin") {
      query = query.eq("user_id", currentUser.id);
    }

    const { data, error } = await query;

    if (error) throw error;

    const table = $("historyTable");
    if (!table) return;

    table.innerHTML = "";

    (data || []).forEach((transaction) => {
      const row = document.createElement("tr");

      const values = [
        transaction.id,
        transaction.customer_name,
        transaction.payment_method,
        rupiah(transaction.total),
        new Date(transaction.created_at).toLocaleString("id-ID")
      ];

      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      table.appendChild(row);
    });
  }

  // =====================================
  // LAPORAN PENJUALAN - 80 TRANSAKSI
  // =====================================

  async function loadReports() {
    if (currentRole !== "admin") return;

    const table = $("reportTable");
    const message = $("reportMessage");

    if (!table) {
      console.error("Elemen reportTable tidak ditemukan.");
      return;
    }

    table.innerHTML = "";

    if (message) {
      message.textContent = "Memuat laporan penjualan...";
      message.style.color = "#555";
    }

    try {
      const { data, error } = await db
        .from("transactions")
        .select(
          "id, customer_name, payment_method, total, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(80);

      if (error) throw error;

      const rows = data || [];

      const income = rows.reduce(
        (sum, item) => sum + Number(item.total || 0),
        0
      );

      if ($("reportCount")) {
        $("reportCount").textContent = rows.length;
      }

      if ($("reportIncome")) {
        $("reportIncome").textContent = rupiah(income);
      }

      if (rows.length === 0) {
        table.innerHTML = `
          <tr>
            <td colspan="5" style="text-align:center;">
              Belum ada transaksi penjualan.
            </td>
          </tr>
        `;

        if (message) {
          message.textContent =
            "Belum ada data transaksi di database.";
        }

        return;
      }

      rows.forEach((transaction) => {
        const row = document.createElement("tr");

        const values = [
          transaction.id,
          transaction.customer_name || "-",
          transaction.payment_method || "-",
          rupiah(transaction.total),
          transaction.created_at
            ? new Date(transaction.created_at).toLocaleString("id-ID")
            : "-"
        ];

        values.forEach((value) => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        table.appendChild(row);
      });

      if (message) {
        message.textContent =
          `Berhasil memuat ${rows.length} transaksi terbaru.`;
        message.style.color = "#16803c";
      }

    } catch (error) {
      console.error("Gagal memuat laporan:", error);

      if (message) {
        message.textContent =
          "Gagal memuat laporan: " + error.message;
        message.style.color = "#b42318";
      }

      throw error;
    }
  }

  // =====================================
  // DASHBOARD ADMIN
  // =====================================

  async function refreshAll() {
    await loadProducts();
    await loadHistory();

    const { data, error } = await db
      .from("transactions")
      .select("total");

    if (error) throw error;

    const rows = data || [];

    $("totalProducts").textContent = products.length;

    $("totalStock").textContent = products.reduce(
      (sum, product) =>
        sum + Number(product.stock || 0),
      0
    );

    $("totalTransactions").textContent = rows.length;

    const totalSales = rows.reduce(
      (sum, item) =>
        sum + Number(item.total || 0),
      0
    );

    $("totalSales").textContent = rupiah(totalSales);

    if ($("reportCount")) {
      $("reportCount").textContent = rows.length;
    }

    if ($("reportIncome")) {
      $("reportIncome").textContent = rupiah(totalSales);
    }
  }

  $("refreshDashboard").addEventListener("click", async () => {
    try {
      await refreshAll();
      alert("Data dashboard berhasil diperbarui.");
    } catch (error) {
      alert("Gagal memperbarui data: " + error.message);
    }
  });

  $("refreshReports")?.addEventListener("click", async () => {
    try {
      await loadReports();
    } catch (error) {
      alert("Gagal memuat laporan: " + error.message);
    }
  });

  // =====================================
  // DOWNLOAD LAPORAN CSV
  // =====================================

  $("downloadReport")?.addEventListener("click", () => {
    const table = $("reportPrintArea");

    if (!table || !$("reportTable")?.children.length) {
      alert("Belum ada laporan untuk diunduh.");
      return;
    }

    const rows = Array.from(table.querySelectorAll("tr"));

    const csv = rows.map((row) => {
      return Array.from(row.querySelectorAll("th, td"))
        .map((cell) => {
          const value = cell.innerText.replace(/"/g, '""');
          return `"${value}"`;
        })
        .join(",");
    }).join("\n");

    const blob = new Blob(
      ["\uFEFF" + csv],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "Laporan_Penjualan_GameStore.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  });

  // =====================================
  // CETAK / SIMPAN LAPORAN PDF
  // =====================================

  $("printReport")?.addEventListener("click", () => {
    const report = $("reportPrintArea");

    if (!report || !$("reportTable")?.children.length) {
      alert("Belum ada laporan untuk dicetak.");
      return;
    }

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      alert("Izinkan pop-up browser untuk mencetak laporan.");
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>Laporan Penjualan GameStore</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 20px;
          }

          h2 {
            text-align: center;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
          }

          th, td {
            border: 1px solid #ccc;
            padding: 8px;
            text-align: left;
            font-size: 12px;
          }

          th {
            background: #eee;
          }
        </style>
      </head>
      <body>
        <h2>Laporan Penjualan GameStore</h2>
        ${report.outerHTML}
      </body>
      </html>
    `);

    printWindow.document.close();

    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
  });

  // =====================================
  // LOGOUT ADMIN
  // =====================================

  $("logoutButton").addEventListener("click", async () => {
    const { error } = await db.auth.signOut();

    if (error) {
      alert("Gagal logout: " + error.message);
      return;
    }

    currentUser = null;
    currentRole = "customer";
    products = [];
    cart = [];

    $("loginForm").reset();
    showLogin();

    showMessage(
      "loginMessage",
      "Kamu sudah keluar dari aplikasi.",
      true
    );
  });

  // =====================================
  // LOGOUT PELANGGAN
  // =====================================

  $("customerLogoutButton")?.addEventListener("click", async () => {
    const { error } = await db.auth.signOut();

    if (error) {
      alert("Gagal keluar: " + error.message);
      return;
    }

    currentUser = null;
    currentRole = "customer";
    products = [];
    cart = [];

    $("loginForm").reset();
    showLogin();
  });

  // =====================================
  // PULIHKAN SESSION LOGIN
  // =====================================

  async function initializeApp() {
    try {
      const { data, error } = await db.auth.getSession();

      if (error) throw error;

      if (data.session && data.session.user) {
        await loadUser(data.session.user);
      } else {
        showLogin();
      }

    } catch (error) {
      console.error("Gagal memeriksa sesi:", error);

      showLogin();

      showMessage(
        "loginMessage",
        "Gagal membuka aplikasi: " + error.message
      );
    }
  }

  initializeApp();
});
