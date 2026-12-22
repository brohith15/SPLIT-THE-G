import sharp from 'sharp';
import { HttpError } from './http.js';

// Browsers send JPEG because iPhones can't make WebP themselves. Stored as WebP, a photo is about a third of the size.
export async function toWebp(buffer) {
  try {
    return await sharp(buffer, { limitInputPixels: 20_000_000 })
      .resize({ width: 640, withoutEnlargement: true })
      .webp({ quality: 70 })
      .toBuffer();
  } catch {
    throw new HttpError(400, 'bad-photo', 'That photo could not be read.');
  }
}

export const isWebp = (buffer) => buffer.subarray(8, 12).toString('latin1') === 'WEBP';
