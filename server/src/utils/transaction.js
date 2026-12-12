import mongoose from 'mongoose';

const DEFAULT_TX_OPTIONS = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
};

/**
 * Executes an async callback inside a MongoDB multi-document transaction with
 * snapshot readConcern and majority writeConcern, retrying transient errors cleanly.
 */
export async function runInTransaction(workFn, { maxRetries = 3 } = {}) {
  let attempt = 0;

  while (attempt <= maxRetries) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await workFn(session);
      }, DEFAULT_TX_OPTIONS);
      return result;
    } catch (error) {
      const labels = Array.isArray(error?.errorLabels) ? error.errorLabels : [];
      const isTransient =
        labels.includes('TransientTransactionError') ||
        labels.includes('UnknownTransactionCommitResult');

      if (isTransient && attempt < maxRetries) {
        attempt += 1;
        continue;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }

  throw new Error('Transaction exceeded maximum retry attempts.');
}
