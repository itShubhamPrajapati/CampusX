import mongoose from 'mongoose';

export const COLLEGE_STATUSES = ['ACTIVE', 'INACTIVE'];

const collegeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'College name is required'],
      trim: true,
      unique: true,
      minlength: 2,
      maxlength: 150,
    },
    emailDomains: {
      type: [String],
      default: [],
      set: (domains) =>
        Array.from(
          new Set(
            (Array.isArray(domains) ? domains : [])
              .map((d) => String(d).trim().toLowerCase().replace(/^@+/, ''))
              .filter(Boolean)
          )
        ),
      validate: {
        validator: (domains) =>
          domains.every((domain) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)),
        message: 'Each email domain must be a valid domain name (e.g. college.ac.in)',
      },
    },
    status: {
      type: String,
      enum: COLLEGE_STATUSES,
      default: 'ACTIVE',
    },
    timezone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata',
    },
    storeName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    storeDescription: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

collegeSchema.index({ emailDomains: 1 });
collegeSchema.index({ status: 1 });

export const College = mongoose.model('College', collegeSchema);
