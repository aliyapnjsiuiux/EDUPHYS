import { randomUUID } from 'node:crypto';
import { open, mkdir, unlink } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

export const materialMediaDirectory = fileURLToPath(new URL('../../private-media/', import.meta.url));

const FILE_TYPES = {
  'image/jpeg': { type: 'image', extension: '.jpg', acceptedExtensions: ['.jpg', '.jpeg'] },
  'image/png': { type: 'image', extension: '.png', acceptedExtensions: ['.png'] },
  'audio/mpeg': { type: 'audio', extension: '.mp3', acceptedExtensions: ['.mp3'] },
  'video/mp4': { type: 'video', extension: '.mp4', acceptedExtensions: ['.mp4'] },
};

const storage = multer.diskStorage({
  destination(_req, _file, callback) {
    mkdir(materialMediaDirectory, { recursive: true })
      .then(() => callback(null, materialMediaDirectory))
      .catch(callback);
  },
  filename(_req, file, callback) {
    const type = FILE_TYPES[file.mimetype];
    callback(null, `${randomUUID()}${type?.extension || '.upload'}`);
  },
});

export const materialUpload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    const type = FILE_TYPES[file.mimetype];
    const extension = extname(file.originalname).toLowerCase();
    if (!type || !type.acceptedExtensions.includes(extension)) {
      callback(new Error('Unggah hanya JPG, PNG, MP3, atau MP4 dengan tipe file yang sesuai.'));
      return;
    }
    callback(null, true);
  },
});

export function receiveMaterialUpload(req, res, next) {
  materialUpload.single('file')(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
    const status = tooLarge ? 413 : error instanceof multer.MulterError ? 400 : 415;
    res.status(status).json({
      message: tooLarge
        ? 'Ukuran file maksimal 50 MB.'
        : error.message || 'File tidak dapat diproses.',
    });
  });
}

export async function hasValidMediaSignature(filePath, mimeType) {
  const file = await open(filePath, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    if (mimeType === 'image/jpeg') {
      return bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    if (mimeType === 'audio/mpeg') {
      return bytesRead >= 3 && (
        header.toString('ascii', 0, 3) === 'ID3'
        || (header[0] === 0xff && (header[1] & 0xe0) === 0xe0)
      );
    }
    if (mimeType === 'video/mp4') {
      return bytesRead >= 8 && header.toString('ascii', 4, 8) === 'ftyp';
    }
    return false;
  } finally {
    await file.close();
  }
}

export function parseMaterialMedia(value) {
  if (!value) return [];
  const media = typeof value === 'string' ? JSON.parse(value) : value;
  if (!Array.isArray(media)) {
    throw new Error('Metadata media materi tidak valid.');
  }
  return media;
}

export function publicMaterialMedia(media) {
  return media.map(({ id, type, mimeType, displayName, size, altText, caption }) => ({
    id,
    type,
    mimeType,
    displayName,
    size,
    altText,
    caption,
  }));
}

export async function removeStoredMedia(media) {
  if (!/^[\da-f-]{36}\.(jpg|png|mp3|mp4)$/i.test(media.storageName || '')) {
    throw new Error('Nama file media tersimpan tidak valid.');
  }
  try {
    await unlink(fileURLToPath(new URL(`../../private-media/${media.storageName}`, import.meta.url)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export function validateMediaDescription(file, body) {
  const altText = typeof body.altText === 'string' ? body.altText.trim() : '';
  const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
  const type = FILE_TYPES[file.mimetype]?.type;
  if (type === 'image' && (!altText || altText.length > 255)) {
    return { error: 'Gambar wajib memiliki teks alternatif maksimal 255 karakter.' };
  }
  if (type === 'video' && (!caption || caption.length > 2000)) {
    return { error: 'Video wajib memiliki takarir maksimal 2.000 karakter.' };
  }
  return {
    value: {
      id: randomUUID(),
      type,
      mimeType: file.mimetype,
      displayName: file.originalname.replace(/\\/g, '/').split('/').pop().replace(/[\u0000-\u001f<>]/g, '').slice(0, 180),
      size: file.size,
      altText,
      caption,
      storageName: file.filename,
    },
  };
}
