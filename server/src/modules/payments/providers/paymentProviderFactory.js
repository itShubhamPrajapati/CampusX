import { env } from '../../../config/env.js';
import { ApiError } from '../../../utils/ApiError.js';
import { mockPaymentProvider } from './mockPaymentProvider.js';
import { assertPaymentProviderContract } from './paymentProvider.interface.js';
import { razorpayPaymentProvider } from './razorpayPaymentProvider.js';

const PROVIDERS = {
  MOCK: mockPaymentProvider,
  RAZORPAY: razorpayPaymentProvider,
};

const TEST_PROVIDER_OVERRIDES = new Map();

export function resolveActivePaymentProviderName() {
  const raw = (process.env.PAYMENT_PROVIDER || env.PAYMENT_PROVIDER || 'mock').trim().toLowerCase();
  if (raw === 'razorpay') return 'RAZORPAY';
  if (raw === 'mock') return 'MOCK';
  if (raw === 'disabled') {
    throw new ApiError(
      503,
      'Payments are disabled because no approved production gateway is configured.',
      'PAYMENT_PROVIDER_DISABLED'
    );
  }
  throw new ApiError(400, `Unsupported payment provider configuration: ${raw}.`, 'UNSUPPORTED_PAYMENT_PROVIDER');
}

export function getPaymentProvider(providerName = null) {
  const resolvedName = (providerName || resolveActivePaymentProviderName()).toUpperCase();

  if (TEST_PROVIDER_OVERRIDES.has(resolvedName)) {
    return assertPaymentProviderContract(TEST_PROVIDER_OVERRIDES.get(resolvedName));
  }

  const provider = PROVIDERS[resolvedName];
  if (!provider) {
    throw new ApiError(
      400,
      `Unsupported payment provider: ${resolvedName}.`,
      'UNSUPPORTED_PAYMENT_PROVIDER'
    );
  }

  return assertPaymentProviderContract(provider);
}

/**
 * Allows automated Vitest suites to inject deterministic fake gateway adapters without
 * sending real HTTP traffic to Razorpay servers. Restricted strictly to NODE_ENV=test.
 */
export function setPaymentProviderOverride(providerName, providerInstance) {
  if ((process.env.NODE_ENV || env.NODE_ENV) !== 'test') {
    throw new Error('Payment provider overrides are strictly restricted to NODE_ENV=test');
  }
  const key = String(providerName || '').toUpperCase();
  if (!providerInstance) {
    TEST_PROVIDER_OVERRIDES.delete(key);
    return;
  }
  TEST_PROVIDER_OVERRIDES.set(key, assertPaymentProviderContract(providerInstance));
}

export function clearPaymentProviderOverrides() {
  TEST_PROVIDER_OVERRIDES.clear();
}
