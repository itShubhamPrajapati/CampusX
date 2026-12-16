import { ApiError } from '../../utils/ApiError.js';
import { resolveAdminCollegeScope } from '../admin/adminScope.js';

export const PRIVACY_PERMISSION_KEYS = Object.freeze([
  'canManagePrivacyRequests',
  'canManageIncidents',
  'canManageRetention',
  'canViewSensitivePrivacyData',
]);

export function hasPrivacyPermission(user, permissionKey) {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (user.role !== 'ADMIN') return false;
  return Boolean(user.privacyPermissions?.[permissionKey]);
}

export function hasAnyPrivacyAdminPermission(user) {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (user.role !== 'ADMIN') return false;
  return PRIVACY_PERMISSION_KEYS.some((key) => Boolean(user.privacyPermissions?.[key]));
}

/**
 * Enforces least-privilege privacy RBAC + fail-closed college scope for regular ADMINs.
 * Every ADMIN must have an assigned ACTIVE collegeId AND the specific granted privacy permission.
 */
export function requirePrivacyPermission(permissionKey = null) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.', 'AUTH_REQUIRED'));
    }

    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    if (req.user.role !== 'ADMIN') {
      return next(
        new ApiError(403, 'Privacy administrator privileges required.', 'PRIVACY_ADMIN_REQUIRED')
      );
    }

    // Fail closed if ADMIN lacks valid collegeId or college is inactive
    resolveAdminCollegeScope(req.user);

    const allowed = permissionKey
      ? hasPrivacyPermission(req.user, permissionKey)
      : hasAnyPrivacyAdminPermission(req.user);

    if (!allowed) {
      return next(
        new ApiError(
          403,
          'Your administrator account lacks explicit privacy governance permission for this operation.',
          'PRIVACY_PERMISSION_DENIED'
        )
      );
    }

    return next();
  };
}
