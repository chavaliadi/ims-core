import crypto from 'node:crypto';
import path from 'node:path';
import multer from 'multer';
import { fileTypeFromBuffer } from 'file-type';
import type { RequestHandler } from 'express';
import type { AllowedMimeType } from '@ims/shared';
import { AppError } from '../lib/errors.js';

export interface ValidatedUploadFile {
  storageKey: string;
  originalName: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
  sha256: string;
  buffer: Buffer;
}

declare module 'express-serve-static-core' {
  interface Request {
    validatedFile?: ValidatedUploadFile;
  }
}

const EXTENSION_TO_MIME: Record<string, AllowedMimeType> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const MIME_TO_EXTENSION: Record<AllowedMimeType, string> = {
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
};

function sanitizeOriginalFilename(rawName: string, expectedExt: string): string {
  const base = path.basename(rawName.replaceAll('\\', '/'));
  const cleaned = Array.from(base)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f && ch !== '"' && ch !== ';';
    })
    .join('')
    .trim();
  if (cleaned.length === 0) {
    return `document${expectedExt}`;
  }
  if (cleaned.length <= 180) {
    return cleaned;
  }
  const stemMax = 180 - expectedExt.length;
  const stem = cleaned.slice(0, Math.max(1, stemMax)).replace(/\.+$/, '');
  return `${stem}${expectedExt}`;
}

function buildStorageKey(ext: string): string {
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}/${month}/${crypto.randomUUID()}${ext}`;
}

async function inspectAndAttachFile(file: Express.Multer.File): Promise<ValidatedUploadFile> {
  if (file.size === 0 || file.buffer.length === 0) {
    throw new AppError(400, 'INVALID_FILE', 'Uploaded file is empty.');
  }

  const rawExt = path.extname(file.originalname).toLowerCase();
  const expectedMime = EXTENSION_TO_MIME[rawExt];
  if (!expectedMime) {
    throw new AppError(
      415,
      'UNSUPPORTED_FILE_TYPE',
      'Only PDF, DOCX, and XLSX files are allowed.',
    );
  }

  const detected = await fileTypeFromBuffer(file.buffer);
  if (!detected || detected.mime !== expectedMime) {
    throw new AppError(
      415,
      'UNSUPPORTED_FILE_TYPE',
      'The file content does not match an allowed PDF, DOCX, or XLSX document.',
    );
  }

  const mimeType = detected.mime as AllowedMimeType;
  const canonicalExt = MIME_TO_EXTENSION[mimeType];
  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

  return {
    storageKey: buildStorageKey(canonicalExt),
    originalName: sanitizeOriginalFilename(file.originalname, canonicalExt),
    mimeType,
    sizeBytes: file.buffer.length,
    sha256,
    buffer: file.buffer,
  };
}

export function createUploadMiddleware(
  maxUploadMb: number,
  options: { required: boolean },
): RequestHandler {
  const maxBytes = maxUploadMb * 1024 * 1024;
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
      fields: 10,
      fieldSize: 16 * 1024,
    },
  }).single('file');

  return (req, res, next) => {
    uploader(req, res, (uploadErr: unknown) => {
      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError) {
          if (uploadErr.code === 'LIMIT_FILE_SIZE') {
            next(
              new AppError(
                413,
                'FILE_TOO_LARGE',
                `Uploaded file exceeds the ${maxUploadMb} MB limit.`,
              ),
            );
            return;
          }
          next(new AppError(400, 'INVALID_FILE', 'File upload rejected.'));
          return;
        }
        if (
          uploadErr instanceof Error &&
          (uploadErr.message.includes('Malformed part header') ||
            uploadErr.message.includes('Unexpected end of form'))
        ) {
          next(new AppError(400, 'INVALID_FILE', 'Malformed file upload request.'));
          return;
        }
        next(uploadErr);
        return;
      }

      if (!req.file) {
        if (options.required) {
          next(new AppError(400, 'INVALID_FILE', 'A PDF, DOCX, or XLSX file is required.'));
          return;
        }
        next();
        return;
      }

      inspectAndAttachFile(req.file)
        .then((validated) => {
          req.validatedFile = validated;
          next();
        })
        .catch((err: unknown) => next(err));
    });
  };
}
