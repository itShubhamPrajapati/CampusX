import { sendSuccess } from '../../utils/ApiResponse.js';
import * as depositService from './deposit.service.js';
import { listDepositsQuerySchema } from './deposit.validation.js';

export async function listMyDeposits(req, res) {
  const query = listDepositsQuerySchema.parse(req.query);
  const result = await depositService.listMyDeposits(req.user, query);
  return sendSuccess(res, {
    message: 'Security deposit holds fetched successfully.',
    data: result.deposits,
    meta: result.pagination,
  });
}

export async function getDepositByBooking(req, res) {
  const deposit = await depositService.getDepositByBookingId(req.user, req.params.bookingId);
  return sendSuccess(res, {
    message: 'Security deposit hold fetched successfully.',
    data: { deposit },
  });
}

export async function getDepositLedgerByBooking(req, res) {
  const entries = await depositService.getDepositLedgerByBookingId(req.user, req.params.bookingId);
  return sendSuccess(res, {
    message: 'Security deposit ledger fetched successfully.',
    data: { entries },
  });
}
