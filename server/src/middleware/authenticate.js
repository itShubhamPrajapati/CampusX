import { ConsentRecord } from '../models/ConsentRecord.js';
import { User, sanitizeUser } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/crypto.js';

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication token is required.', 'AUTHENTICATION_REQUIRED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'Authentication token is required.', 'AUTHENTICATION_REQUIRED');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new ApiError(401, 'Invalid or expired access token.', 'INVALID_OR_EXPIRED_TOKEN');
    }

    if (payload?.type !== 'access' || !payload?.sub) {
      throw new ApiError(401, 'Invalid access token payload.', 'INVALID_OR_EXPIRED_TOKEN');
    }

    const user = await User.findById(payload.sub).populate('collegeId', 'name status');
    if (!user) {
      throw new ApiError(401, 'Account no longer exists.', 'INVALID_OR_EXPIRED_TOKEN');
    }

    if (user.accountStatus === 'SUSPENDED') {
      throw new ApiError(
        403,
        'Your account has been suspended. Please contact an administrator.',
        'ACCOUNT_SUSPENDED'
      );
    }

    const blockedConsents = await ConsentRecord.find({
      userId: user._id,
      status: { $in: ['WITHDRAWN', 'RECONSENT_REQUIRED'] },
    })
      .select('purposeKey -_id')
      .lean();

    req.user = sanitizeUser(user);
    req.withdrawnConsentPurposes = blockedConsents.map((c) => c.purposeKey);
    return next();
  } catch (error) {
    return next(error);
  }
}
