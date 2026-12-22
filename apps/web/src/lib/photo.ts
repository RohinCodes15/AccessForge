/** Matches the longest edge the API stores (photo_processing.py), so nothing larger is sent. */
export const MAX_PHOTO_EDGE = 1280;
const JPEG_QUALITY = 0.85;

/**
 * Redraws a photo as a small upright JPEG. Only pixels are copied, so location, camera and every
 * other piece of metadata in the original file stays on the device.
 */
export async function cleanPhoto(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot prepare photos.");
    // JPEG has no transparency; without this, clear areas turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const cleaned = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    if (!cleaned) throw new Error("This browser cannot prepare photos.");
    return cleaned;
  } finally {
    URL.revokeObjectURL(url);
  }
}
