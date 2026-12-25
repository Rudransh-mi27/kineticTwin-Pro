import { Router } from 'express';
import { chatWithCoach } from '../controllers/chatController.js';

const router = Router();

router.post('/', chatWithCoach);

export default router;
