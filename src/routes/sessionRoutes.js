import { Router } from 'express';
import {
  createSession,
  getSessions,
  getSessionReport,
} from '../controllers/sessionController.js';

const router = Router();

router.post('/', createSession);
router.get('/', getSessions);
router.get('/:id/report', getSessionReport);

export default router;
