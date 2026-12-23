import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import sharp from 'sharp';
import { config } from '../config';
import { AppError } from './errors';

export const LOCAL_UPLOAD_DIR = path.resolve(import.meta.dirname, '../../uploads');
const FOLDER = 'putramarketplace';

// CLOUDINARY_URL looks like cloudinary://key:secret@cloud-name and is read by the library itself.
const cloudName = config.cloudinaryUrl ? new URL(config.cloudinaryUrl).hostname : null;
const cloudPrefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;

/**
 * Checks the photo is really an image, shrinks it, and saves it.
 * Re-encoding also removes hidden data such as the GPS position phones store in photos.
 */
export async function savePhoto(input: Buffer): Promise<string> {
  let photo: Buffer;
  try {
    const image = sharp(input, { limitInputPixels: 60_000_000 });
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error(`unsupported format ${format}`);
    photo = await image
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch {
    throw new AppError(422, 'That file could not be read as a photo. Please use a JPG, PNG or WEBP image.');
  }
  if (cloudName) {
    return new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: FOLDER, resource_type: 'image' }, (error, result) =>
          result ? resolve(result.secure_url) : reject(error),
        )
        .end(photo);
    });
  }
  await mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
  const name = `${randomUUID()}.jpg`;
  await writeFile(path.join(LOCAL_UPLOAD_DIR, name), photo);
  return `/uploads/${name}`;
}

const LOCAL_URL = /^\/uploads\/[0-9a-f-]{36}\.jpg$/;

/** Listings may only use photos uploaded through this site. */
export const isOurPhoto = (url: string) =>
  LOCAL_URL.test(url) || (cloudName !== null && url.startsWith(cloudPrefix) && url.includes(`/${FOLDER}/`));

/** What to send to the AI: the public address, or the photo itself when it is stored locally. */
export async function photoForAi(url: string): Promise<string> {
  if (!LOCAL_URL.test(url)) return url.replace('/image/upload/', '/image/upload/w_1024,c_limit/');
  const file = await readFile(path.join(LOCAL_UPLOAD_DIR, path.basename(url))).catch(() => {
    throw new AppError(422, 'That photo is no longer available. Please upload it again.');
  });
  const small = await sharp(file).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg().toBuffer();
  return `data:image/jpeg;base64,${small.toString('base64')}`;
}
