import mongoose from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';

/**
 * Resolves authoritative college scope for admin/analytics endpoints.
 * College ADMINs are strictly confined to their own assigned collegeId.
 * SUPER_ADMINs may request a specific collegeId or omit it for platform-wide view.
 */
export function resolveAdminCollegeScope(adminUser, requestedCollegeId = null) {
  if (!adminUser) {
    throw new ApiError(401, 'Authentication required.', 'AUTH_REQUIRED');
  }

  if (adminUser.role === 'SUPER_ADMIN') {
    if (requestedCollegeId && mongoose.Types.ObjectId.isValid(String(requestedCollegeId))) {
      return {
        isGlobal: false,
        collegeId: new mongoose.Types.ObjectId(String(requestedCollegeId)),
        collegeIdStr: String(requestedCollegeId),
      };
    }
    return {
      isGlobal: true,
      collegeId: null,
      collegeIdStr: null,
    };
  }

  if (adminUser.role === 'ADMIN') {
    if (!adminUser.collegeId) {
      throw new ApiError(
        403,
        'Administrator account is missing an assigned college scope.',
        'ADMIN_COLLEGE_SCOPE_REQUIRED'
      );
    }

    const assignedStr = String(adminUser.collegeId?._id || adminUser.collegeId);
    if (!mongoose.Types.ObjectId.isValid(assignedStr)) {
      throw new ApiError(
        403,
        'Administrator account is missing an assigned college scope.',
        'ADMIN_COLLEGE_SCOPE_REQUIRED'
      );
    }

    if (adminUser.college && adminUser.college.status && adminUser.college.status !== 'ACTIVE') {
      throw new ApiError(
        403,
        'Administrator assigned college is currently inactive.',
        'ADMIN_COLLEGE_INACTIVE'
      );
    }

    if (requestedCollegeId && String(requestedCollegeId) !== assignedStr) {
      throw new ApiError(
        403,
        'Administrators cannot access analytics or records outside their assigned college.',
        'CROSS_COLLEGE_ADMIN_FORBIDDEN'
      );
    }

    return {
      isGlobal: false,
      collegeId: new mongoose.Types.ObjectId(assignedStr),
      collegeIdStr: assignedStr,
    };
  }

  throw new ApiError(403, 'Administrator privileges required.', 'ADMIN_REQUIRED');
}

export function applyScopeMatch(filter = {}, scope) {
  if (scope && !scope.isGlobal && scope.collegeId) {
    return { ...filter, collegeId: scope.collegeId };
  }
  return filter;
}

export function assertAdminCollegeScopeMatch(
  adminUser,
  resourceCollegeId,
  message = 'Admins can only access records within their own college.'
) {
  if (!adminUser || adminUser.role !== 'ADMIN') {
    return;
  }
  const scope = resolveAdminCollegeScope(adminUser);
  if (!resourceCollegeId || String(resourceCollegeId) !== scope.collegeIdStr) {
    throw new ApiError(403, message, 'COLLEGE_SCOPE_DENIED');
  }
}

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV CWE-1236) and safely quotes RFC 4180 cells.
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value).replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  if (FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildCsvDocument(headers, rows) {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}
