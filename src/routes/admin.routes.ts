import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { adminController } from '../controllers/admin.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import {
  adminListOrdersSchema,
  approveRestaurantSchema,
  updateUserStatusSchema,
} from '../validators/reviewAdmin.schema';

const router = Router();

router.use(authenticate, requireRole(ROLES.ADMIN), apiLimiter);

router.get('/orders', validate(adminListOrdersSchema), adminController.listOrders);
router.patch(
  '/users/:id/status',
  validate(updateUserStatusSchema),
  adminController.updateUserStatus
);
router.patch(
  '/restaurants/:id/approve',
  validate(approveRestaurantSchema),
  adminController.approveRestaurant
);

export default router;
