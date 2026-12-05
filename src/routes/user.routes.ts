import { Router } from 'express';
import { userController } from '../controllers/user.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { updateProfileSchema } from '../validators/auth.schema';

const router = Router();

router.use(authenticate, apiLimiter);

router.get('/me', userController.getMe);
router.patch('/me', validate(updateProfileSchema), userController.updateMe);

export default router;
