import sharp from 'sharp';

const MAX_BYTES = 200 * 1024;

/**
 * Yuz rasmini terminal talabiga keltiradi: 480×640, JPEG, ≤ 200 KB
 * (eski tizimdagi `UplodeImage.imgSize` bilan bir xil).
 */
export async function normalizeFacePhoto(input: Buffer): Promise<Buffer> {
  const image = sharp(input).rotate().resize(480, 640, { fit: 'cover', position: 'centre' }).toColourspace('srgb');
  let quality = 85;
  let output = await image.jpeg({ quality }).toBuffer();
  while (output.length > MAX_BYTES && quality > 25) {
    quality -= 10;
    output = await image.jpeg({ quality }).toBuffer();
  }
  if (output.length > MAX_BYTES) {
    output = await image.jpeg({ quality: 15, chromaSubsampling: '4:2:0' }).toBuffer();
  }
  return output;
}

/** Terminaldan kelgan hodisa rasmini kichraytirib saqlash uchun. */
export async function compressSnapshot(input: Buffer): Promise<Buffer> {
  try {
    return await sharp(input).rotate().resize(640, 640, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
  } catch {
    return input;
  }
}
