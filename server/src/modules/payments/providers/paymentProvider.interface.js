import { ApiError } from '../../../utils/ApiError.js';

export const PAYMENT_PROVIDER_INTERFACE_METHODS = [
  'createOrder',
  'fetchOrder',
  'fetchPayment',
  'verifyCheckoutSignature',
  'verifyWebhookSignature',
  'createRefund',
  'fetchRefund',
];

/**
 * Runtime contract guard guaranteeing any payment provider (Mock, Razorpay Test, or test fake)
 * implements the unified Phase 9 provider interface without missing critical methods.
 */
export function assertPaymentProviderContract(provider) {
  if (!provider || typeof provider !== 'object') {
    throw new ApiError(500, 'Payment provider instance is missing.', 'PAYMENT_PROVIDER_INVALID');
  }
  for (const method of PAYMENT_PROVIDER_INTERFACE_METHODS) {
    if (typeof provider[method] !== 'function') {
      throw new ApiError(
        500,
        `Payment provider ${provider.name || 'UNKNOWN'} is missing method ${method}().`,
        'PAYMENT_PROVIDER_CONTRACT_ERROR'
      );
    }
  }
  return provider;
}
