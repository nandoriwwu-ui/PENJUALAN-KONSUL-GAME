async function uploadProductImage(file) {
    if (!file) return null;

    if (!file.type.startsWith("image/")) {
        throw new Error("File harus berupa gambar.");
    }

    if (file.size > 3 * 1024 * 1024) {
        throw new Error("Ukuran foto maksimal 3 MB.");
    }

    const extension = file.name.split(".").pop().toLowerCase();
    const filePath =
        `${currentUser.id}/${crypto.randomUUID()}.${extension}`;

    const { error } = await client.storage
        .from("product-images")
        .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false
        });

    if (error) throw error;

    const { data } = client.storage
        .from("product-images")
        .getPublicUrl(filePath);

    return data.publicUrl;
}
