import { Router } from 'express';
import multer from 'multer';
import { ROLES } from '../constants/roles';
import { uploadController } from '../controllers/upload.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { ApiError } from '../utils/ApiError';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new ApiError(400, 'Only JPEG, PNG, and WebP images are allowed'));
    }
    cb(null, true);
  },
});

const router = Router();

router.use(authenticate, requireRole(ROLES.OWNER, ROLES.ADMIN), apiLimiter);

router.post('/', upload.single('image'), uploadController.uploadImage);

export default router;
