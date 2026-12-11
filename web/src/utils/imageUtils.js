const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

/**
 * Compresses and resizes a browser File into a compact JPEG data URI
 * safe for Firestore documents (<= 280,000 chars per firestore.rules isSafeMedia).
 */
export async function compressImageFileToDataUri(
  file,
  { maxDimension = 720, maxBytes = 185000, maxInputBytes = 10 * 1024 * 1024 } = {}
) {
  if (!file) throw new Error("No image file selected.");
  if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    throw new Error("Unsupported image format. Please choose JPG, PNG, WebP, or GIF.");
  }
  if (file.size > maxInputBytes) {
    throw new Error("Image exceeds 10 MB limit. Choose a smaller image.");
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode the selected image."));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 1) * scale));
    const height = Math.max(1, Math.round((img.height || 1) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.85;
    let dataUri = canvas.toDataURL("image/jpeg", quality);
    while (dataUri.length > maxBytes && quality > 0.25) {
      quality -= 0.12;
      dataUri = canvas.toDataURL("image/jpeg", quality);
    }

    if (dataUri.length > 275000) {
      throw new Error("Image is still too large after compression. Choose a smaller photo.");
    }
    return dataUri;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
