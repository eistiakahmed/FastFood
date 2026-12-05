import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { menuItemController } from '../controllers/menuItem.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import { idParamSchema, updateMenuItemSchema } from '../validators/catalog.schema';

const router = Router();

router.use(authenticate, apiLimiter);

router.patch('/:id', requireRole(ROLES.OWNER), validate(updateMenuItemSchema), menuItemController.update);
router.delete('/:id', requireRole(ROLES.OWNER), validate(idParamSchema), menuItemController.remove);

export default router;
