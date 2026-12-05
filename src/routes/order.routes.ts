import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { orderController } from '../controllers/order.controller';
import { paymentController } from '../controllers/payment.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import {
  listOrdersSchema,
  orderIdParamSchema,
  placeOrderSchema,
  updateOrderStatusSchema,
} from '../validators/order.schema';
import { confirmPaymentSchema } from '../validators/paymentDelivery.schema';

const router = Router();

router.use(authenticate, apiLimiter);

router.post('/', requireRole(ROLES.CUSTOMER), validate(placeOrderSchema), orderController.placeOrder);
router.get(
  '/',
  requireRole(ROLES.CUSTOMER, ROLES.OWNER),
  validate(listOrdersSchema),
  orderController.listOrders
);
router.get('/:id', validate(orderIdParamSchema), orderController.getOrderById);
router.patch(
  '/:id/status',
  requireRole(ROLES.OWNER, ROLES.ADMIN, ROLES.CUSTOMER),
  validate(updateOrderStatusSchema),
  orderController.updateOrderStatus
);
router.post(
  '/:id/payment',
  requireRole(ROLES.CUSTOMER),
  validate(confirmPaymentSchema),
  paymentController.confirmPayment
);

export default router;
