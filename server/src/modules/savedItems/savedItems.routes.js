import { Router } from 'express';
import mongoose from 'mongoose';
import { authenticate } from '../../middleware/authenticate.js';
import { requireVerifiedStudent } from '../../middleware/requireVerifiedStudent.js';
import { RentalItem, sanitizeRentalItem } from '../../models/RentalItem.js';
import { SavedItem } from '../../models/SavedItem.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();
router.use(authenticate, requireVerifiedStudent);

router.get(
  '/ids',
  asyncHandler(async (req, res) => {
    const rows = await SavedItem.find({ userId: req.user.id }).select('itemId').lean();
    return sendSuccess(res, {
      message: 'Saved item IDs retrieved.',
      data: { itemIds: rows.map((r) => String(r.itemId)) },
    });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      SavedItem.find({ userId: req.user.id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SavedItem.countDocuments({ userId: req.user.id }),
    ]);

    const rawItemIds = rows.map((entry) => entry.itemId).filter(Boolean);
    const foundItems = rawItemIds.length
      ? await RentalItem.find({ _id: { $in: rawItemIds } })
          .populate('ownerId', 'fullName profileImage department academicYear verificationStatus')
          .populate('collegeId', 'name storeName')
          .lean()
      : [];
    const itemById = new Map(foundItems.map((doc) => [String(doc._id), doc]));

    const items = rows.map((entry) => {
      const rawId = String(entry.itemId);
      const doc = itemById.get(rawId);
      if (!doc) {
        return {
          savedId: String(entry._id),
          itemId: rawId,
          savedAt: entry.createdAt,
          availabilityStatus: 'REMOVED',
          item: null,
        };
      }
      const sanitized = sanitizeRentalItem(doc);
      const isSale = sanitized.listingType === 'SALE' || sanitized.listingType === 'SALE_AND_RENT';
      let availabilityStatus = 'AVAILABLE';
      if (sanitized.status === 'ARCHIVED' || sanitized.moderationStatus === 'SUSPENDED' || sanitized.moderationStatus === 'REJECTED') {
        availabilityStatus = 'REMOVED';
      } else if (sanitized.status !== 'ACTIVE' || sanitized.moderationStatus !== 'APPROVED') {
        availabilityStatus = 'PAUSED';
      } else if (isSale && sanitized.availableQuantity <= 0 && sanitized.listingType === 'SALE') {
        availabilityStatus = 'OUT_OF_STOCK';
      }
      return {
        savedId: String(entry._id),
        itemId: sanitized.id,
        savedAt: entry.createdAt,
        availabilityStatus,
        item: sanitized,
      };
    });

    return sendSuccess(res, {
      message: 'Saved items retrieved.',
      data: {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const itemId = String(req.body?.itemId || '').trim();
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      throw new ApiError(400, 'Invalid product ID.', 'INVALID_ITEM_ID');
    }

    const item = await RentalItem.findById(itemId).select('_id collegeId status moderationStatus').lean();
    if (!item) {
      throw new ApiError(404, 'Product not found.', 'ITEM_NOT_FOUND');
    }
    if (String(item.collegeId) !== String(req.user.collegeId || '')) {
      throw new ApiError(403, 'You can only save items from your own college.', 'COLLEGE_ACCESS_DENIED');
    }

    const saved = await SavedItem.findOneAndUpdate(
      { userId: req.user.id, itemId: item._id },
      { $setOnInsert: { userId: req.user.id, collegeId: item.collegeId, itemId: item._id } },
      { upsert: true, returnDocument: 'after' }
    );

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Saved to your wishlist.',
      data: { savedId: String(saved._id), itemId: String(item._id) },
    });
  })
);

router.delete(
  '/:itemId',
  asyncHandler(async (req, res) => {
    const itemId = String(req.params.itemId || '').trim();
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      throw new ApiError(400, 'Invalid product ID.', 'INVALID_ITEM_ID');
    }

    await SavedItem.deleteOne({ userId: req.user.id, itemId });
    return sendSuccess(res, {
      message: 'Removed from saved items.',
      data: { itemId },
    });
  })
);

export default router;
