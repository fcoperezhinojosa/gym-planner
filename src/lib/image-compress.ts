/**
 * Comprime una imagen en el navegador antes de enviarla a Gemini:
 * máx. 1024 px en el lado mayor y JPEG 0.8 (~100–220 KB).
 * No se guarda en ningún servidor: solo viaja en memoria para extraer macros.
 */
export async function compressMealImage(file: File, maxSide = 1024, quality = 0.8): Promise<{
  base64: string;
  mediaType: "image/jpeg";
  dataUrl: string;
}> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("No se pudo procesar la imagen");
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  const prefix = "data:image/jpeg;base64,";
  const base64 = dataUrl.startsWith(prefix) ? dataUrl.slice(prefix.length) : dataUrl.split(",")[1] ?? "";
  if (!base64) throw new Error("Imagen vacía");

  return { base64, mediaType: "image/jpeg", dataUrl };
}
