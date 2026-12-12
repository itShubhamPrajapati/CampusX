import mongoose from 'mongoose';

const { Schema } = mongoose;

export const MESSAGE_TYPES = ['TEXT', 'SYSTEM'];

const messageSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    collegeId: {
      type: Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    messageType: {
      type: String,
      enum: MESSAGE_TYPES,
      default: 'TEXT',
      required: true,
    },
    text: {
      type: String,
      required: [true, 'Message text is required'],
      trim: true,
      minlength: [1, 'Message cannot be empty'],
      maxlength: [2000, 'Message cannot exceed 2000 characters'],
    },
    clientMessageId: {
      type: String,
      trim: true,
      default: null,
    },
    readAt: {
      type: Date,
      default: null,
    },
    readById: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

messageSchema.index({ conversationId: 1, createdAt: 1, _id: 1 });
messageSchema.index({ senderId: 1, createdAt: -1 });
messageSchema.index(
  { conversationId: 1, senderId: 1, clientMessageId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      clientMessageId: { $type: 'string' },
    },
  }
);

export function sanitizeMessage(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const isPopulatedSender = obj.senderId && typeof obj.senderId === 'object' && obj.senderId._id;

  return {
    id: obj._id.toString(),
    conversationId: obj.conversationId?.toString(),
    senderId: isPopulatedSender ? obj.senderId._id.toString() : obj.senderId?.toString(),
    sender: isPopulatedSender
      ? {
          id: obj.senderId._id.toString(),
          fullName: obj.senderId.fullName,
          profileImage: obj.senderId.profileImage || '',
        }
      : null,
    collegeId: obj.collegeId?.toString(),
    messageType: obj.messageType,
    text: obj.text,
    clientMessageId: obj.clientMessageId ?? null,
    readAt: obj.readAt ?? null,
    readById: obj.readById ? obj.readById.toString() : null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

export const Message = mongoose.model('Message', messageSchema);
