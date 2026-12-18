import { PlatformSetting, sanitizePlatformSetting } from '../../models/PlatformSetting.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAuditLog } from './adminAudit.service.js';
import { resolveAdminCollegeScope } from './adminScope.js';

export async function getEffectivePlatformSettings({ collegeId = null } = {}) {
  const [globalDoc, collegeDoc] = await Promise.all([
    PlatformSetting.findOne({ scope: 'GLOBAL' }).lean(),
    collegeId ? PlatformSetting.findOne({ scope: 'COLLEGE', collegeId }).lean() : null,
  ]);

  return {
    maintenanceMode: Boolean(globalDoc?.maintenanceMode),
    rentalsEnabled: globalDoc ? globalDoc.rentalsEnabled !== false : true,
    servicesEnabled: globalDoc ? globalDoc.servicesEnabled !== false : true,
    registrationEnabled: globalDoc ? globalDoc.registrationEnabled !== false : true,
    marketplaceSalesEnabled: globalDoc ? globalDoc.marketplaceSalesEnabled !== false : true,
    collegeStoreEnabled: globalDoc ? globalDoc.collegeStoreEnabled !== false : true,
    globalAnnouncementText: globalDoc?.announcementText || '',
    globalMaintenanceBannerText: globalDoc?.maintenanceBannerText || '',
    collegeAnnouncementText: collegeDoc?.announcementText || '',
    collegeMaintenanceBannerText: collegeDoc?.maintenanceBannerText || '',
  };
}

export async function getAdminPlatformSettings(adminUser, requestedCollegeId = null) {
  const scope = resolveAdminCollegeScope(adminUser, requestedCollegeId);

  const [globalDoc, collegeDoc] = await Promise.all([
    PlatformSetting.findOne({ scope: 'GLOBAL' }),
    scope.collegeId
      ? PlatformSetting.findOne({ scope: 'COLLEGE', collegeId: scope.collegeId })
      : null,
  ]);

  return {
    global: globalDoc
      ? sanitizePlatformSetting(globalDoc)
      : {
          scope: 'GLOBAL',
          collegeId: null,
          announcementText: '',
          maintenanceBannerText: '',
          maintenanceMode: false,
          rentalsEnabled: true,
          servicesEnabled: true,
          registrationEnabled: true,
          marketplaceSalesEnabled: true,
          collegeStoreEnabled: true,
        },
    college: scope.collegeId
      ? collegeDoc
        ? sanitizePlatformSetting(collegeDoc)
        : {
            scope: 'COLLEGE',
            collegeId: scope.collegeIdStr,
            announcementText: '',
            maintenanceBannerText: '',
          }
      : null,
    permissions: {
      canEditGlobal: adminUser.role === 'SUPER_ADMIN',
      canEditCollegeAnnouncement: Boolean(scope.collegeId),
    },
  };
}

export async function updateAdminPlatformSettings(adminUser, payload) {
  const { scope: targetScope } = payload;

  if (targetScope === 'GLOBAL') {
    if (adminUser.role !== 'SUPER_ADMIN') {
      throw new ApiError(
        403,
        'Only SUPER_ADMIN accounts can modify global platform availability or security settings.',
        'SUPER_ADMIN_REQUIRED'
      );
    }

    const updates = {
      updatedById: adminUser.id,
      updatedByRole: adminUser.role,
    };
    if (payload.announcementText !== undefined) updates.announcementText = payload.announcementText;
    if (payload.maintenanceBannerText !== undefined) {
      updates.maintenanceBannerText = payload.maintenanceBannerText;
    }
    if (payload.maintenanceMode !== undefined) updates.maintenanceMode = payload.maintenanceMode;
    if (payload.rentalsEnabled !== undefined) updates.rentalsEnabled = payload.rentalsEnabled;
    if (payload.servicesEnabled !== undefined) updates.servicesEnabled = payload.servicesEnabled;
    if (payload.registrationEnabled !== undefined) {
      updates.registrationEnabled = payload.registrationEnabled;
    }
    if (payload.marketplaceSalesEnabled !== undefined) {
      updates.marketplaceSalesEnabled = payload.marketplaceSalesEnabled;
    }
    if (payload.collegeStoreEnabled !== undefined) {
      updates.collegeStoreEnabled = payload.collegeStoreEnabled;
    }

    const updated = await PlatformSetting.findOneAndUpdate(
      { scope: 'GLOBAL' },
      { $set: updates, $setOnInsert: { scope: 'GLOBAL', collegeId: null } },
      { upsert: true, new: true }
    );

    await recordAuditLog({
      actorUser: adminUser,
      action: 'GLOBAL_PLATFORM_SETTINGS_UPDATED',
      targetType: 'PLATFORM_SETTING',
      targetId: updated._id,
      collegeId: null,
      reason: 'Updated global marketplace announcements and availability controls',
      metadata: updates,
    });

    return sanitizePlatformSetting(updated);
  }

  // COLLEGE scope
  const resolved = resolveAdminCollegeScope(adminUser, payload.collegeId);
  if (!resolved.collegeId) {
    throw new ApiError(
      400,
      'Specify a valid collegeId when updating college-specific announcements.',
      'COLLEGE_ID_REQUIRED'
    );
  }

  if (
    payload.maintenanceMode !== undefined ||
    payload.rentalsEnabled !== undefined ||
    payload.servicesEnabled !== undefined ||
    payload.registrationEnabled !== undefined
  ) {
    throw new ApiError(
      403,
      'Global marketplace toggles cannot be altered under COLLEGE scope.',
      'GLOBAL_TOGGLE_FORBIDDEN'
    );
  }

  const updates = {
    updatedById: adminUser.id,
    updatedByRole: adminUser.role,
  };
  if (payload.announcementText !== undefined) updates.announcementText = payload.announcementText;
  if (payload.maintenanceBannerText !== undefined) {
    updates.maintenanceBannerText = payload.maintenanceBannerText;
  }

  const updated = await PlatformSetting.findOneAndUpdate(
    { scope: 'COLLEGE', collegeId: resolved.collegeId },
    { $set: updates, $setOnInsert: { scope: 'COLLEGE', collegeId: resolved.collegeId } },
    { upsert: true, new: true }
  );

  await recordAuditLog({
    actorUser: adminUser,
    action: 'COLLEGE_ANNOUNCEMENT_UPDATED',
    targetType: 'PLATFORM_SETTING',
    targetId: updated._id,
    collegeId: resolved.collegeId,
    reason: 'Updated college-specific marketplace announcement/banner',
    metadata: updates,
  });

  return sanitizePlatformSetting(updated);
}
