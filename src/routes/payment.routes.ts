import { Router } from 'express';
import { paymentController } from '../controllers/payment.controller';
import { apiLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { bkashCallbackSchema } from '../validators/paymentDelivery.schema';

const router = Router();

router.get(
  '/bkash/callback',
  apiLimiter,
  validate(bkashCallbackSchema),
  paymentController.bkashCallback
);

export default router;
