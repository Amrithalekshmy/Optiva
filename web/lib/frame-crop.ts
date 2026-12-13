export type Crop = readonly [left: number, top: number, right: number, bottom: number];
export const fullPhoto: Crop = [0, 0, 0, 0];

export async function cropFrame(file: File, crop: Crop) {
  if (crop.every((value) => value === 0)) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const [left, top, right, bottom] = crop;
    const x = Math.round(bitmap.width * left / 100);
    const y = Math.round(bitmap.height * top / 100);
    const width = Math.round(bitmap.width * (100 - left - right) / 100);
    const height = Math.round(bitmap.height * (100 - top - bottom) / 100);
    if (bitmap.width * bitmap.height > 20_000_000 || Math.min(width, height) < 220) {
      throw new Error("Use a front photo under 20 megapixels and leave at least 220 pixels on each cropped side.");
    }
    const scale = Math.min(1, 1100 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo cropping is unavailable in this browser.");
    context.drawImage(bitmap, x, y, width, height, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The cropped photo could not be created.");
    return new File([blob], "cropped-frame.png", { type: "image/png" });
  } finally {
    bitmap.close();
  }
}
