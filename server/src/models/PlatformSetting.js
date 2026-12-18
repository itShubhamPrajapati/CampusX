import mongoose from 'mongoose';

const { Schema } = mongoose;

export const SETTING_SCOPES = ['GLOBAL', 'COLLEGE'];

const platformSettingSchema = new Schema(
  {
    scope: {
      type: String,
      enum: SETTING_SCOPES,
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      default: null,
    },
    announcementText: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    maintenanceBannerText: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
      required: true,
    },
    rentalsEnabled: {
      type: Boolean,
      default: true,
      required: true,
    },
    marketplaceSalesEnabled: {
      type: Boolean,
      default: true,
      required: true,
    },
    collegeStoreEnabled: {
      type: Boolean,
      default: true,
      required: true,
    },
    servicesEnabled: {
      type: Boolean,
      default: true,
      required: true,
    },
    registrationEnabled: {
      type: Boolean,
      default: true,
      required: true,
    },
    updatedById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedByRole: {
      type: String,
      enum: ['ADMIN', 'SUPER_ADMIN', null],
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

platformSettingSchema.index(
  { scope: 1 },
  {
    unique: true,
    partialFilterExpression: { scope: 'GLOBAL' },
  }
);

platformSettingSchema.index(
  { scope: 1, collegeId: 1 },
  {
    unique: true,
    partialFilterExpression: { scope: 'COLLEGE', collegeId: { $type: 'objectId' } },
  }
);

export function sanitizePlatformSetting(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: obj._id.toString(),
    scope: obj.scope,
    collegeId: obj.collegeId ? obj.collegeId.toString() : null,
    announcementText: obj.announcementText || '',
    maintenanceBannerText: obj.maintenanceBannerText || '',
    maintenanceMode: Boolean(obj.maintenanceMode),
    rentalsEnabled: obj.rentalsEnabled !== false,
    marketplaceSalesEnabled: obj.marketplaceSalesEnabled !== false,
    collegeStoreEnabled: obj.collegeStoreEnabled !== false,
    servicesEnabled: obj.servicesEnabled !== false,
    registrationEnabled: obj.registrationEnabled !== false,
    updatedById: obj.updatedById ? obj.updatedById.toString() : null,
    updatedByRole: obj.updatedByRole ?? null,
    updatedAt: obj.updatedAt,
  };
}

export const PlatformSetting = mongoose.model('PlatformSetting', platformSettingSchema);
