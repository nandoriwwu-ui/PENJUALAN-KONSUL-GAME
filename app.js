
const client = window.supabase.createClient(
    window.SUPABASE_URL,
    window.SUPABASE_ANON_KEY
);

const $ = id => document.getElementById(id);

let currentUser = null;
let products = [];
let transactions = [];

const money = value =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0
    }).format(value || 0);

function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function showMessage(id, message) {
    $(id).textContent = message;
}

async function login(email, password) {
    const { data, error } = await client.auth.signInWithPassword({
        email,
        password
    });

    if (error) throw error;

    currentUser = data.user;
    $("loginPage").classList.add("hidden");
    $("appPage").classList.remove("hidden");
    $("adminEmail").textContent = currentUser.email;

    await loadAll();
}

async function logout() {
    await client.auth.signOut();
    location.reload();
}

function navigate(page) {
    document.querySelectorAll(".page").forEach(section => {
        section.classList.add("hidden");
    });

    $(page).classList.remove("hidden");

    document.querySelectorAll("[data-page]").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === page
        );
    });
}

async function loadAll() {
    await Promise.all([
        loadProducts(),
        loadTransactions()
    ]);

    renderDashboard();
}

async function loadProducts() {
    const { data, error } = await client
        .from("products")
        .select("*")
        .order("name");

    if (error) throw error;

    products = data || [];
    renderProducts();
    renderProductCards();
    fillProductOptions();
}

async function loadTransactions() {
    const { data, error } = await client
        .from("transactions")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) throw error;

    transactions = data || [];
    renderHistory();
    renderReports();
}

function localProductImage(name) {
    const images = {
        "ps1": "images/ps1.jpg",
        "ps2": "images/ps2.jpg",
        "ps3": "images/ps3.jpg",
        "ps4": "images/ps4.jpg",
        "ps5": "images/ps5.jpg",
        "nintendo switch": "images/nintendo-switch.jpg"
    };

    return images[String(name).toLowerCase()] || "";
}

function productImage(product) {
    return product.image_url || localProductImage(product.name);
}

function renderProducts() {
    $("productsTable").innerHTML = products.map(p => `
        <tr>
            <td>
                <img class="table-image"
                     src="${safe(productImage(p))}"
                     alt="${safe(p.name)}"
                     onerror="this.style.display='none'">
            </td>
            <td>${safe(p.name)}</td>
            <td>${money(p.price)}</td>
            <td>${p.stock}</td>
            <td>
                <button onclick="editProduct('${p.id}')">Edit</button>
                <button class="danger"
                    onclick="deleteProduct('${p.id}')">Hapus</button>
            </td>
        </tr>
    `).join("");
}

function renderProductCards() {
    $("dashboardProducts").innerHTML = products.map(p => `
        <article class="product-card">
            <img src="${safe(productImage(p))}"
                 alt="${safe(p.name)}"
                 onerror="this.style.display='none'">
            <div class="product-info">
                <h3>${safe(p.name)}</h3>
                <p>${money(p.price)}</p>
                <p>Stok: ${p.stock} unit</p>
            </div>
        </article>
    `).join("");
}

function renderDashboard() {
    $("totalProducts").textContent = products.length;

    $("totalStock").textContent = products.reduce(
        (sum, p) => sum + Number(p.stock), 0
    );

    $("totalTransactions").textContent = transactions.length;

    $("totalRevenue").textContent = money(
        transactions.reduce((sum, t) => sum + Number(t.total), 0)
    );

    $("recentTransactions").innerHTML =
        transactions.slice(0, 5).map(t => `
            <tr>
                <td>${safe(t.customer_name)}</td>
                <td>${new Date(t.created_at).toLocaleDateString("id-ID")}</td>
                <td>${money(t.total)}</td>
            </tr>
        `).join("") || `<tr><td colspan="3">Belum ada transaksi.</td></tr>`;
}

async function uploadProductImage(file) {
    if (!file) return null;

    if (!file.type.startsWith("image/") || file.size > 3 * 1024 * 1024) {
        throw new Error("Pilih gambar maksimal 3 MB.");
    }

    const extension = file.name.split(".").pop().toLowerCase();
    const path = `${currentUser.id}/${crypto.randomUUID()}.${extension}`;

    const { error } = await client.storage
        .from("product-images")
        .upload(path, file);

    if (error) throw error;

    return client.storage
        .from("product-images")
        .getPublicUrl(path).data.publicUrl;
}

$("productImage").addEventListener("change", event => {
    const file = event.target.files[0];

    if (!file) return;

    $("imagePreview").src = URL.createObjectURL(file);
    $("imagePreview").classList.remove("hidden");
});

$("productForm").addEventListener("submit", async event => {
    event.preventDefault();

    try {
        const id = $("productId").value;
        const old = products.find(p => p.id === id);

        let imageUrl = old?.image_url || null;
        const file = $("productImage").files[0];

        if (file) imageUrl = await uploadProductImage(file);

        const payload = {
            name: $("productName").value.trim(),
            category: $("productCategory").value.trim(),
            price: Number($("productPrice").value),
            stock: Number($("productStock").value),
            description: $("productDescription").value,
            image_url: imageUrl
        };

        const query = id
            ? client.from("products").update(payload).eq("id", id)
            : client.from("products").insert(payload);

        const { error } = await query;

        if (error) throw error;

        $("productForm").reset();
        $("productId").value = "";
        $("imagePreview").classList.add("hidden");

        await loadProducts();
        renderDashboard();

        alert("Barang berhasil disimpan.");
    } catch (error) {
        alert(error.message);
    }
});

function editProduct(id) {
    const p = products.find(item => item.id === id);
    if (!p) return;

    $("productId").value = p.id;
    $("productName").value = p.name;
    $("productCategory").value = p.category;
    $("productPrice").value = p.price;
    $("productStock").value = p.stock;
    $("productDescription").value = p.description || "";

    if (productImage(p)) {
        $("imagePreview").src = productImage(p);
        $("imagePreview").classList.remove("hidden");
    }

    navigate("products");
}

async function deleteProduct(id) {
    if (!confirm("Hapus barang ini?")) return;

    const { error } = await client
        .from("products")
        .delete()
        .eq("id", id);

    if (error) {
        alert(error.message);
        return;
    }

    await loadProducts();
    renderDashboard();
}

function fillProductOptions() {
    $("transactionProduct").innerHTML = products
        .filter(p => Number(p.stock) > 0)
        .map(p => `
            <option value="${p.id}">
                ${safe(p.name)} - ${money(p.price)} (Stok ${p.stock})
            </option>
        `).join("");
}

$("transactionForm").addEventListener("submit", async event => {
    event.preventDefault();

    const product = products.find(
        p => p.id === $("transactionProduct").value
    );

    const quantity = Number($("transactionQuantity").value);

    if (!product || quantity < 1 || quantity > product.stock) {
        alert("Barang tidak tersedia atau stok tidak mencukupi.");
        return;
    }

    try {
        const total = Number(product.price) * quantity;

        const { data: transaction, error: transactionError } =
            await client.from("transactions").insert({
                user_id: currentUser.id,
                customer_name: $("customerName").value.trim(),
                payment_method: $("paymentMethod").value,
                total
            }).select().single();

        if (transactionError) throw transactionError;

        const { error: itemError } =
            await client.from("transaction_items").insert({
                transaction_id: transaction.id,
                product_id: product.id,
                product_name: product.name,
                price: product.price,
                quantity,
                subtotal: total
            });

        if (itemError) throw itemError;

        const { error: stockError } = await client
            .from("products")
            .update({ stock: product.stock - quantity })
            .eq("id", product.id);

        if (stockError) throw stockError;

        $("transactionForm").reset();

        await loadAll();

        alert("Transaksi berhasil disimpan.");
    } catch (error) {
        alert(error.message);
    }
});

function renderHistory() {
    $("historyTable").innerHTML = transactions.map((t, i) => `
        <tr>
            <td>${i + 1}</td>
            <td>${safe(t.customer_name)}</td>
            <td>${safe(t.payment_method)}</td>
            <td>${new Date(t.created_at).toLocaleString("id-ID")}</td>
            <td>${money(t.total)}</td>
        </tr>
    `).join("");
}

function renderReports() {
    const revenue = transactions.reduce(
        (sum, t) => sum + Number(t.total), 0
    );

    $("reportTransactions").textContent = transactions.length;
    $("reportRevenue").textContent = money(revenue);

    $("reportTable").innerHTML = transactions.map(t => `
        <tr>
            <td>${safe(t.customer_name)}</td>
            <td>${new Date(t.created_at).toLocaleDateString("id-ID")}</td>
            <td>${safe(t.payment_method)}</td>
            <td>${money(t.total)}</td>
        </tr>
    `).join("");
}

$("loginForm").addEventListener("submit", async event => {
    event.preventDefault();

    try {
        await login($("email").value, $("password").value);
    } catch (error) {
        showMessage("loginMessage", error.message);
    }
});

$("logoutButton").addEventListener("click", logout);

document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.page));
});

document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.go));
});

$("printReport").addEventListener("click", () => window.print());

// Pulihkan sesi login jika masih aktif.
(async function restoreSession() {
    const { data } = await client.auth.getSession();

    if (data.session) {
        currentUser = data.session.user;

        $("loginPage").classList.add("hidden");
        $("appPage").classList.remove("hidden");
        $("adminEmail").textContent = currentUser.email;

        try {
            await loadAll();
        } catch (error) {
            alert(error.message);
        }
    }
})();
