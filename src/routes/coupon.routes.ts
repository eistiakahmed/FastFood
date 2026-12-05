import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { couponController } from '../controllers/coupon.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import { createCouponSchema, validateCouponSchema } from '../validators/order.schema';

const router = Router();

router.use(authenticate, apiLimiter);

router.post('/', requireRole(ROLES.ADMIN), validate(createCouponSchema), couponController.create);
router.post(
  '/validate',
  requireRole(ROLES.CUSTOMER),
  validate(validateCouponSchema),
  couponController.validate
);

export default router;
