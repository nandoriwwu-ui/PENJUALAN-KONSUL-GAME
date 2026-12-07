
// =============================================
// GAMESTORE - SISTEM INFORMASI PENJUALAN
// =============================================

const db = window.db;

let products = [];
let sales = [];
let saleItems = [];

// UTILITAS
const rupiah = value =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0
    }).format(Number(value || 0));

const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);

function notify(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => toast.classList.remove("show"), 3000);
}

function formatDate(date) {
    return new Date(date).toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function imagePath(path) {
    return path || "https://placehold.co/300x200?text=GameStore";
}

// =============================================
// LOGIN DAN SESSION
// =============================================

async function checkSession() {
    const { data, error } = await db.auth.getSession();

    if (error) {
        console.error(error);
        return;
    }

    if (data.session) {
        showApplication(data.session.user);
    } else {
        showLogin();
    }
}

function showLogin() {
    document.getElementById("loginPage").classList.remove("hidden");
    document.getElementById("appPage").classList.add("hidden");
}

async function showApplication(user) {
    document.getElementById("loginPage").classList.add("hidden");
    document.getElementById("appPage").classList.remove("hidden");

    document.getElementById("adminEmail").textContent = user.email || "";

    document.getElementById("currentDate").textContent =
        new Date().toLocaleDateString("id-ID", {
            weekday: "long",
            day: "2-digit",
            month: "long",
            year: "numeric"
        });

    await loadAllData();
}

document.getElementById("loginForm").addEventListener("submit", async e => {
    e.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const errorElement = document.getElementById("loginError");

    errorElement.textContent = "Sedang masuk...";

    const { data, error } = await db.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        errorElement.textContent = error.message;
        return;
    }

    errorElement.textContent = "";
    await showApplication(data.user);
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
    const { error } = await db.auth.signOut();

    if (error) {
        notify(error.message);
        return;
    }

    showLogin();
    notify("Anda berhasil keluar.");
});

// =============================================
// NAVIGASI
// =============================================

function navigate(page) {
    document.querySelectorAll(".page").forEach(section => {
        section.classList.add("hidden");
    });

    const target = document.getElementById(page);

    if (!target) return;

    target.classList.remove("hidden");

    document.querySelectorAll(".nav-link").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === page
        );
    });

    const titles = {
        dashboard: "Dashboard",
        products: "Data Barang",
        transaction: "Transaksi Baru",
        history: "Riwayat Transaksi",
        reports: "Laporan Penjualan"
    };

    document.getElementById("pageTitle").textContent = titles[page];

    if (page === "transaction") {
        if (!saleItems.length) addSaleRow();
        renderSaleRows();
    }

    if (page === "reports") renderReports();
}

document.querySelectorAll(".nav-link").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.page));
});

document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.go));
});

// =============================================
// MEMUAT DATA DARI SUPABASE
// =============================================

async function loadAllData() {
    try {
        const [productResult, salesResult] = await Promise.all([
            db.from("products")
                .select("*")
                .order("name"),

            db.from("sales")
                .select("*")
                .order("created_at", { ascending: false })
        ]);

        if (productResult.error) throw productResult.error;
        if (salesResult.error) throw salesResult.error;

        products = productResult.data || [];
        sales = salesResult.data || [];

        renderDashboard();
        renderProducts();
        renderHistory();
        renderReports();

    } catch (error) {
        console.error(error);
        notify("Gagal mengambil data: " + error.message);
    }
}

// =============================================
// DASHBOARD
// =============================================

function renderDashboard() {
    const totalStock = products.reduce(
        (sum, product) => sum + Number(product.stock), 0
    );

    const revenue = sales.reduce(
        (sum, sale) => sum + Number(sale.total), 0
    );

    document.getElementById("totalProducts").textContent = products.length;
    document.getElementById("totalStock").textContent = totalStock;
    document.getElementById("totalTransactions").textContent = sales.length;
    document.getElementById("totalRevenue").textContent = rupiah(revenue);

    const recent = sales.slice(0, 5);

    document.getElementById("recentTransactions").innerHTML =
        recent.length ? recent.map(sale => `
            <tr>
                <td><strong>${escapeHTML(sale.invoice)}</strong></td>
                <td>${escapeHTML(sale.customer)}</td>
                <td>${formatDate(sale.created_at)}</td>
                <td><strong>${rupiah(sale.total)}</strong></td>
            </tr>
        `).join("") : `
            <tr><td colspan="4">Belum ada transaksi.</td></tr>
        `;

    const lowStock = products.filter(p => Number(p.stock) <= 5);

    document.getElementById("lowStockList").innerHTML =
        lowStock.length ? lowStock.map(p => `
            <div class="low-stock-item">
                <div>
                    <strong>${escapeHTML(p.name)}</strong><br>
                    <small>${escapeHTML(p.category)}</small>
                </div>
                <span class="stock-warning">${p.stock} unit</span>
            </div>
        `).join("") : `
            <p style="text-align:center;padding:35px;color:#8994ac">
                Tidak ada stok menipis.
            </p>
        `;

    document.getElementById("dashboardProducts").innerHTML =
        products.slice(0, 6).map(p => `
            <div class="product-card">
                <img src="${escapeHTML(imagePath(p.image_url))}"
                    alt="${escapeHTML(p.name)}"
                    onerror="this.src='https://placehold.co/300x200?text=GameStore'">

                <div class="product-card-body">
                    <h4>${escapeHTML(p.name)}</h4>
                    <p>${escapeHTML(p.category)}</p>
                    <div class="product-price">${rupiah(p.price)}</div>
                    <p>Stok: ${p.stock} unit</p>
                </div>
            </div>
        `).join("");
}

// =============================================
// DATA BARANG
// =============================================

function renderProducts(keyword = "") {
    const filtered = products.filter(product =>
        product.name.toLowerCase().includes(keyword.toLowerCase())
    );

    document.getElementById("productTable").innerHTML =
        filtered.length ? filtered.map(p => `
            <tr>
                <td>
                    <img class="product-thumb"
                        src="${escapeHTML(imagePath(p.image_url))}"
                        onerror="this.src='https://placehold.co/100x80?text=Game'">
                </td>
                <td><strong>${escapeHTML(p.name)}</strong></td>
                <td>${escapeHTML(p.category)}</td>
                <td>${rupiah(p.price)}</td>
                <td><span class="badge-stock">${p.stock}</span></td>
                <td>
                    <button class="action-btn edit-btn"
                        onclick="editProduct('${p.id}')">Edit</button>

                    <button class="action-btn delete-btn"
                        onclick="deleteProduct('${p.id}')">Hapus</button>
                </td>
            </tr>
        `).join("") : `
            <tr><td colspan="6">Produk tidak ditemukan.</td></tr>
        `;
}

document.getElementById("productSearch").addEventListener("input", e => {
    renderProducts(e.target.value);
});

const productModal = document.getElementById("productModal");

document.getElementById("addProductBtn").addEventListener("click", () => {
    document.getElementById("productForm").reset();
    document.getElementById("editProductId").value = "";
    document.getElementById("modalTitle").textContent = "Tambah Produk";
    productModal.classList.remove("hidden");
});

document.getElementById("closeModal").addEventListener("click", () => {
    productModal.classList.add("hidden");
});

document.getElementById("productForm").addEventListener("submit", async e => {
    e.preventDefault();

    const id = document.getElementById("editProductId").value;

    const product = {
        name: document.getElementById("productName").value.trim(),
        category: document.getElementById("productCategory").value.trim(),
        price: Number(document.getElementById("productPrice").value),
        stock: Number(document.getElementById("productStock").value),
        image_url: document.getElementById("productImage").value.trim(),
        description: document.getElementById("productDescription").value.trim()
    };

    let result;

    if (id) {
        result = await db.from("products").update(product).eq("id", id);
    } else {
        result = await db.from("products").insert(product);
    }

    if (result.error) {
        notify("Gagal menyimpan: " + result.error.message);
        return;
    }

    productModal.classList.add("hidden");
    notify("Produk berhasil disimpan.");
    await loadAllData();
});

async function editProduct(id) {
    const product = products.find(p => p.id === id);
    if (!product) return;

    document.getElementById("editProductId").value = product.id;
    document.getElementById("productName").value = product.name;
    document.getElementById("productCategory").value = product.category;
    document.getElementById("productPrice").value = product.price;
    document.getElementById("productStock").value = product.stock;
    document.getElementById("productImage").value = product.image_url || "";
    document.getElementById("productDescription").value =
        product.description || "";

    document.getElementById("modalTitle").textContent = "Edit Produk";
    productModal.classList.remove("hidden");
}

async function deleteProduct(id) {
    const product = products.find(p => p.id === id);
    if (!product) return;

    if (!confirm(`Hapus produk ${product.name}?`)) return;

    const { error } = await db.from("products").delete().eq("id", id);

    if (error) {
        notify("Gagal menghapus: " + error.message);
        return;
    }

    notify("Produk berhasil dihapus.");
    await loadAllData();
}

window.editProduct = editProduct;
window.deleteProduct = deleteProduct;

// =============================================
// TRANSAKSI BARU
// =============================================

function addSaleRow() {
    saleItems.push({
        product_id: "",
        quantity: 1
    });

    renderSaleRows();
}

function renderSaleRows() {
    const container = document.getElementById("saleItems");

    container.innerHTML = saleItems.map((item, index) => `
        <div class="sale-row">
            <select class="sale-product" data-index="${index}">
                <option value="">Pilih produk</option>

                ${products.map(p => `
                    <option value="${p.id}"
                        ${item.product_id === p.id ? "selected" : ""}
                        ${Number(p.stock) <= 0 ? "disabled" : ""}>
                        ${escapeHTML(p.name)} (Stok: ${p.stock})
                    </option>
                `).join("")}
            </select>

            <input type="number" class="sale-quantity"
                data-index="${index}" min="1"
                value="${item.quantity}" placeholder="Jumlah">

            <div class="sale-price" id="salePrice${index}">
                ${getRowPrice(item)}
            </div>

            <button type="button" class="remove-item"
                data-index="${index}">×</button>
        </div>
    `).join("");

    container.querySelectorAll(".sale-product").forEach(select => {
        select.addEventListener("change", e => {
            const i = Number(e.target.dataset.index);
            saleItems[i].product_id = e.target.value;
            updateSaleTotal();
            renderSaleRows();
        });
    });

    container.querySelectorAll(".sale-quantity").forEach(input => {
        input.addEventListener("input", e => {
            const i = Number(e.target.dataset.index);
            saleItems[i].quantity = Math.max(1, Number(e.target.value) || 1);
            updateSaleTotal();
            document.getElementById("salePrice" + i).textContent =
                getRowPrice(saleItems[i]);
        });
    });

    container.querySelectorAll(".remove-item").forEach(button => {
        button.addEventListener("click", e => {
            saleItems.splice(Number(e.target.dataset.index), 1);
            renderSaleRows();
        });
    });

    updateSaleTotal();
}

function getRowPrice(item) {
    const product = products.find(p => p.id === item.product_id);

    if (!product) return rupiah(0);

    return rupiah(product.price * item.quantity);
}

function updateSaleTotal() {
    const total = saleItems.reduce((sum, item) => {
        const product = products.find(p => p.id === item.product_id);

        return sum + (
            product ? Number(product.price) * Number(item.quantity) : 0
        );
    }, 0);

    document.getElementById("saleTotal").textContent = rupiah(total);
}

document.getElementById("addSaleItem").addEventListener("click", () => {
    addSaleRow();
});

document.getElementById("transactionForm").addEventListener("submit", async e => {
    e.preventDefault();

    const customer = document.getElementById("customerName").value.trim();
    const message = document.getElementById("transactionMessage");

    if (!saleItems.length || saleItems.some(i => !i.product_id)) {
        message.textContent = "Pilih produk terlebih dahulu.";
        return;
    }

    const merged = {};

    for (const item of saleItems) {
        merged[item.product_id] =
            (merged[item.product_id] || 0) + Number(item.quantity);
    }

    const items = Object.entries(merged).map(([id, quantity]) => {
        const product = products.find(p => p.id === id);

        return {
            product_id: id,
            quantity,
            price: Number(product.price)
        };
    });

    for (const item of items) {
        const product = products.find(p => p.id === item.product_id);

        if (item.quantity > Number(product.stock)) {
            message.textContent =
                `Stok ${product.name} tidak mencukupi.`;
            return;
        }
    }

    message.textContent = "Menyimpan transaksi...";

    const { data, error } = await db.rpc("create_sale", {
        p_customer: customer,
        p_items: items
    });

    if (error) {
        message.textContent = error.message;
        return;
    }

    document.getElementById("transactionForm").reset();
    saleItems = [];
    renderSaleRows();

    message.textContent = "Transaksi berhasil disimpan.";

    notify("Transaksi berhasil. Stok sudah diperbarui.");

    await loadAllData();
});

// =============================================
// RIWAYAT TRANSAKSI
// =============================================

function renderHistory() {
    document.getElementById("historyTable").innerHTML =
        sales.length ? sales.map(sale => `
            <tr>
                <td><strong>${escapeHTML(sale.invoice)}</strong></td>
                <td>${escapeHTML(sale.customer)}</td>
                <td>${formatDate(sale.created_at)}</td>
                <td>${rupiah(sale.total)}</td>
                <td>
                    <button class="outline-btn"
                        onclick="showSaleDetail('${sale.id}')">
                        Detail
                    </button>
                </td>
            </tr>
        `).join("") : `
            <tr><td colspan="5">Belum ada transaksi.</td></tr>
        `;
}

async function showSaleDetail(id) {
    const sale = sales.find(s => s.id === id);
    if (!sale) return;

    const { data, error } = await db.from("sale_items")
        .select("*")
        .eq("sale_id", id);

    if (error) {
        notify(error.message);
        return;
    }

    document.getElementById("transactionDetails").innerHTML = `
        <p><strong>No. Transaksi:</strong> ${escapeHTML(sale.invoice)}</p>
        <p><strong>Pelanggan:</strong> ${escapeHTML(sale.customer)}</p>
        <p><strong>Tanggal:</strong> ${formatDate(sale.created_at)}</p>

        <div class="table-wrapper" style="margin-top:20px">
            <table>
                <thead>
                    <tr>
                        <th>Produk</th>
                        <th>Jumlah</th>
                        <th>Harga</th>
                        <th>Subtotal</th>
                    </tr>
                </thead>
                <tbody>
                    ${data.map(item => `
                        <tr>
                            <td>${escapeHTML(item.product_name)}</td>
                            <td>${item.quantity}</td>
                            <td>${rupiah(item.price)}</td>
                            <td>${rupiah(item.subtotal)}</td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>

        <h3 style="margin-top:20px">
            Total: ${rupiah(sale.total)}
        </h3>
    `;

    document.getElementById("detailModal").classList.remove("hidden");
}

window.showSaleDetail = showSaleDetail;

document.getElementById("closeDetail").addEventListener("click", () => {
    document.getElementById("detailModal").classList.add("hidden");
});

// =============================================
// LAPORAN PENJUALAN
// =============================================

async function renderReports() {
    document.getElementById("reportTransactions").textContent = sales.length;

    const revenue = sales.reduce(
        (sum, sale) => sum + Number(sale.total), 0
    );

    document.getElementById("reportRevenue").textContent = rupiah(revenue);

    const { data, error } = await db.from("sale_items")
        .select("product_id, product_name, quantity, subtotal");

    if (error) {
        console.error(error);
        return;
    }

    const report = {};

    (data || []).forEach(item => {
        const id = item.product_id || item.product_name;

        if (!report[id]) {
            report[id] = {
                name: item.product_name,
                quantity: 0,
                revenue: 0
            };
        }

        report[id].quantity += Number(item.quantity);
        report[id].revenue += Number(item.subtotal);
    });

    document.getElementById("reportTable").innerHTML =
        Object.values(report).length ?
        Object.values(report).map(item => `
            <tr>
                <td>${escapeHTML(item.name)}</td>
                <td>${item.quantity} unit</td>
                <td>${rupiah(item.revenue)}</td>
            </tr>
        `).join("") : `
            <tr><td colspan="3">Belum ada data penjualan.</td></tr>
        `;
}

document.getElementById("printReport").addEventListener("click", () => {
    window.print();
});

// =============================================
// INISIALISASI APLIKASI
// =============================================

document.addEventListener("DOMContentLoaded", () => {
    checkSession();
});
