import { Router } from 'express';
import multer from 'multer';
import { UserRole } from '@prisma/client';
import { requireAuth, requireRole } from '../../common/auth';
import { prisma } from '../../common/db';
import { NotFoundError, ValidationError } from '../../common/errors';
import { executeBatchStudentImport } from './imports.service';

const ALLOWED_EXTENSIONS = ['.csv', '.xlsx'];
const ALLOWED_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream'
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }
});

function validateUploadedFileContent(file: Express.Multer.File) {
  const lower = file.originalname.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    throw new ValidationError('Only .csv and .xlsx files are permitted');
  }
  if (file.mimetype && !ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new ValidationError(`Unsupported MIME type: ${file.mimetype}`);
  }
  if (file.buffer.length === 0) {
    throw new ValidationError('Uploaded file is empty');
  }
  if (lower.endsWith('.xlsx')) {
    // XLSX is a ZIP archive starting with PK\x03\x04
    const isZip =
      file.buffer.length >= 4 &&
      file.buffer[0] === 0x50 &&
      file.buffer[1] === 0x4b &&
      file.buffer[2] === 0x03 &&
      file.buffer[3] === 0x04;
    if (!isZip) {
      throw new ValidationError('Invalid XLSX file signature');
    }
  } else if (lower.endsWith('.csv')) {
    // Reject binary files disguised with .csv extension (NUL bytes)
    if (file.buffer.includes(0x00)) {
      throw new ValidationError('Invalid CSV content: binary bytes detected');
    }
  }
}

export const importsRouter = Router();
importsRouter.use(requireAuth, requireRole(UserRole.ADMIN));

importsRouter.post('/batches/:flowdeskBatchId', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new ValidationError('Import file is required (field name: file)');
    }
    validateUploadedFileContent(req.file);

    const result = await executeBatchStudentImport({
      flowdeskBatchId: String(req.params.flowdeskBatchId),
      fileName: req.file.originalname,
      buffer: req.file.buffer,
      uploadedBy: req.user!.id
    });

    res.status(result.idempotentReplay ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
});

importsRouter.get('/jobs', async (_req, res, next) => {
  try {
    const jobs = await prisma.batchImportJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

importsRouter.get('/jobs/:id', async (req, res, next) => {
  try {
    const job = await prisma.batchImportJob.findUnique({
      where: { id: String(req.params.id) },
      include: { items: { orderBy: { rowNumber: 'asc' } } }
    });
    if (!job) {
      throw new NotFoundError('Import job not found');
    }
    res.json({ job });
  } catch (err) {
    next(err);
  }
});
