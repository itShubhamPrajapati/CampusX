import mongoose from 'mongoose';

const { Schema } = mongoose;

const savedItemSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
      index: true,
    },
    itemId: {
      type: Schema.Types.ObjectId,
      ref: 'RentalItem',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// One saved entry per user/product
savedItemSchema.index({ userId: 1, itemId: 1 }, { unique: true });

export const SavedItem = mongoose.model('SavedItem', savedItemSchema);
