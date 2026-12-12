import { Router } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { isManualCollegeVerificationEnabled, listPublicColleges } from './college.service.js';
import { listPublicCollegesQuerySchema } from './college.validation.js';

const router = Router();

router.get(
  '/public',
  asyncHandler(async (req, res) => {
    const query = listPublicCollegesQuerySchema.parse(req.query);
    const colleges = await listPublicColleges(query);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Active colleges retrieved successfully',
      data: {
        colleges,
        allowManualCollegeVerification: isManualCollegeVerificationEnabled(),
      },
    });
  })
);

export default router;
