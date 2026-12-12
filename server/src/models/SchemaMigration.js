import mongoose from 'mongoose';

const { Schema } = mongoose;

const schemaMigrationSchema = new Schema(
  {
    version: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    checksum: {
      type: String,
      required: true,
      trim: true,
    },
    appliedAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    versionKey: false,
  }
);

export const SchemaMigration =
  mongoose.models.SchemaMigration || mongoose.model('SchemaMigration', schemaMigrationSchema);
