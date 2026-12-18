import mongoose from 'mongoose';

const { Schema } = mongoose;

export const CONVERSATION_CONTEXT_TYPES = ['BOOKING', 'SERVICE_ORDER', 'PURCHASE_ORDER'];

const conversationSchema = new Schema(
  {
    participants: {
      type: [
        {
          type: Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
      ],
      required: true,
      validate: {
        validator(arr) {
          if (!Array.isArray(arr) || arr.length !== 2) return false;
          return arr[0].toString() !== arr[1].toString();
        },
        message: 'Conversation must have exactly two distinct participants.',
      },
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    contextType: {
      type: String,
      enum: CONVERSATION_CONTEXT_TYPES,
      required: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
    serviceOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'ServiceOrder',
      default: null,
    },
    purchaseOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'PurchaseOrder',
      default: null,
    },
    lastMessage: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
    lastMessageSenderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    unreadCounts: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    isArchived: {
      type: Boolean,
      default: false,
      required: true,
    },
    archivedBy: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

conversationSchema.pre('validate', function validateConversationContext() {
  if (this.contextType === 'BOOKING') {
    if (!this.bookingId || this.serviceOrderId || this.purchaseOrderId) {
      throw new Error('BOOKING conversation requires bookingId and must omit serviceOrderId/purchaseOrderId.');
    }
  } else if (this.contextType === 'SERVICE_ORDER') {
    if (!this.serviceOrderId || this.bookingId || this.purchaseOrderId) {
      throw new Error('SERVICE_ORDER conversation requires serviceOrderId and must omit bookingId/purchaseOrderId.');
    }
  } else if (this.contextType === 'PURCHASE_ORDER') {
    if (!this.purchaseOrderId || this.bookingId || this.serviceOrderId) {
      throw new Error('PURCHASE_ORDER conversation requires purchaseOrderId and must omit bookingId/serviceOrderId.');
    }
  }
});

conversationSchema.index({ participants: 1, lastMessageAt: -1 });
conversationSchema.index({ collegeId: 1, lastMessageAt: -1 });
conversationSchema.index(
  { bookingId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      bookingId: { $type: 'objectId' },
    },
  }
);
conversationSchema.index(
  { serviceOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      serviceOrderId: { $type: 'objectId' },
    },
  }
);
conversationSchema.index(
  { purchaseOrderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      purchaseOrderId: { $type: 'objectId' },
    },
  }
);

export function sanitizeConversation(doc, currentUserId = null) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;

  const formatUser = (u) => {
    if (!u) return null;
    if (typeof u === 'object' && u._id) {
      return {
        id: u._id.toString(),
        fullName: u.fullName,
        department: u.department || '',
        academicYear: u.academicYear || '',
        profileImage: u.profileImage || '',
      };
    }
    return { id: u.toString() };
  };

  const participants = Array.isArray(obj.participants) ? obj.participants.map(formatUser) : [];
  const otherParticipant = currentUserId
    ? participants.find((p) => p.id !== String(currentUserId)) || null
    : null;

  let unreadCount = 0;
  if (currentUserId && obj.unreadCounts) {
    if (obj.unreadCounts instanceof Map) {
      unreadCount = obj.unreadCounts.get(String(currentUserId)) || 0;
    } else if (typeof obj.unreadCounts === 'object') {
      unreadCount = obj.unreadCounts[String(currentUserId)] || 0;
    }
  }

  const booking =
    obj.bookingId && typeof obj.bookingId === 'object' && obj.bookingId._id
      ? {
          id: obj.bookingId._id.toString(),
          bookingNumber: obj.bookingId.bookingNumber,
          status: obj.bookingId.status,
          startDate: obj.bookingId.startDate,
          endDate: obj.bookingId.endDate,
          itemTitle: obj.bookingId.itemId?.title || '',
        }
      : null;

  const serviceOrder =
    obj.serviceOrderId && typeof obj.serviceOrderId === 'object' && obj.serviceOrderId._id
      ? {
          id: obj.serviceOrderId._id.toString(),
          orderNumber: obj.serviceOrderId.orderNumber,
          status: obj.serviceOrderId.status,
          serviceTitle: obj.serviceOrderId.serviceTitleSnapshot || '',
        }
      : null;

  const purchaseOrder =
    obj.purchaseOrderId && typeof obj.purchaseOrderId === 'object' && obj.purchaseOrderId._id
      ? {
          id: obj.purchaseOrderId._id.toString(),
          orderNumber: obj.purchaseOrderId.orderNumber,
          status: obj.purchaseOrderId.orderStatus,
          itemTitle: obj.purchaseOrderId.items?.[0]?.title || '',
        }
      : null;

  return {
    id: obj._id.toString(),
    participants,
    otherParticipant,
    collegeId: obj.collegeId?.toString(),
    contextType: obj.contextType,
    bookingId: booking ? booking.id : obj.bookingId?.toString() || null,
    serviceOrderId: serviceOrder ? serviceOrder.id : obj.serviceOrderId?.toString() || null,
    purchaseOrderId: purchaseOrder ? purchaseOrder.id : obj.purchaseOrderId?.toString() || null,
    booking,
    serviceOrder,
    purchaseOrder,
    lastMessage: obj.lastMessage || '',
    lastMessageAt: obj.lastMessageAt ?? null,
    lastMessageSenderId: obj.lastMessageSenderId ? obj.lastMessageSenderId.toString() : null,
    unreadCount,
    isArchived: Boolean(obj.isArchived),
    archivedForMe: currentUserId
      ? Array.isArray(obj.archivedBy) &&
        obj.archivedBy.some((id) => id.toString() === String(currentUserId))
      : false,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Conversation = mongoose.model('Conversation', conversationSchema);
