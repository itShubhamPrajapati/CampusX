import express, { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as paymentController from './payment.controller.js';

const router = Router();

// Mounted BEFORE express.json() so signature verification uses exact unmodified raw bytes
router.post(
  '/razorpay',
  express.raw({ type: 'application/json', limit: '256kb' }),
  asyncHandler(paymentController.handleRazorpayWebhook)
);

export default router;
