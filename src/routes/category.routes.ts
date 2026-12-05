import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { categoryController } from '../controllers/category.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import { createCategorySchema } from '../validators/catalog.schema';

const router = Router();

router.use(authenticate, apiLimiter);

router.get('/', categoryController.list);
router.post('/', requireRole(ROLES.ADMIN), validate(createCategorySchema), categoryController.create);

export default router;
