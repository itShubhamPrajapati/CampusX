import { Router } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getEffectivePlatformSettings } from './platformSettings.service.js';

const router = Router();

router.get(
  '/public',
  asyncHandler(async (req, res) => {
    const collegeId =
      typeof req.query.collegeId === 'string' && /^[0-9a-fA-F]{24}$/.test(req.query.collegeId.trim())
        ? req.query.collegeId.trim()
        : null;
    const settings = await getEffectivePlatformSettings({ collegeId });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Public platform status retrieved successfully.',
      data: { settings },
    });
  })
);

export default router;
