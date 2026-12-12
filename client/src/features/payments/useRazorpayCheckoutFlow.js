import { useState } from 'react';
import toast from 'react-hot-toast';
import { loadRazorpayCheckout } from './loadRazorpayCheckout.js';
import {
  useCheckPaymentStatusMutation,
  useVerifyRazorpayPaymentMutation,
} from './paymentHooks.js';

export function useRazorpayCheckoutFlow({ onConfirmed, onFailed } = {}) {
  const verifyMutation = useVerifyRazorpayPaymentMutation();
  const statusMutation = useCheckPaymentStatusMutation();

  const [checkoutConfig, setCheckoutConfig] = useState(null);
  const [modalNotice, setModalNotice] = useState('');
  const [authorizedNotice, setAuthorizedNotice] = useState('');
  const [isOpeningModal, setIsOpeningModal] = useState(false);

  async function openRazorpayModal(config) {
    if (!config || config.provider !== 'RAZORPAY') return;
    setCheckoutConfig(config);
    setModalNotice('');
    setIsOpeningModal(true);

    try {
      const RazorpayCtor = await loadRazorpayCheckout();
      const options = {
        key: config.keyId,
        amount: config.amountPaise,
        currency: config.currency || 'INR',
        name: config.name || 'CampusX',
        description: config.description || 'CampusX Test Mode Checkout',
        order_id: config.orderId,
        notes: config.notes || {},
        theme: { color: '#111111' },
        modal: {
          ondismiss: () => {
            setModalNotice(
              'Razorpay Test Checkout was dismissed before completion. No confirmation occurred — you can reopen checkout or refresh status while your hold is active.'
            );
          },
        },
        handler: async (response) => {
          try {
            setModalNotice('');
            const verifyRes = await verifyMutation.mutateAsync({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            const payload = verifyRes?.data;
            if (payload?.captured) {
              setAuthorizedNotice('');
              toast.success(verifyRes.message || 'Razorpay Test payment verified & confirmed.');
              if (onConfirmed) onConfirmed(payload);
            } else if (payload?.authorizedOnly) {
              setAuthorizedNotice(
                'Payment is AUTHORIZED in Razorpay Test Mode and awaiting capture. Your booking/order is NOT confirmed yet until capture completes.'
              );
              toast('Payment authorized; awaiting capture before confirmation.');
            } else if (payload?.failed) {
              toast.error(verifyRes.message || 'Razorpay payment failed.');
              if (onFailed) onFailed(payload);
            }
          } catch (err) {
            toast.error(err?.message || 'Unable to verify Razorpay payment signature.');
          }
        },
      };

      const instance = new RazorpayCtor(options);
      if (typeof instance.on === 'function') {
        instance.on('payment.failed', (failureEvt) => {
          const reason =
            failureEvt?.error?.description ||
            failureEvt?.error?.reason ||
            'Test payment was declined in Razorpay Checkout.';
          setModalNotice(`Gateway reported failure: ${reason}`);
          toast.error(reason);
          if (onFailed) onFailed({ reason });
        });
      }
      instance.open();
    } catch (error) {
      toast.error(error?.message || 'Failed to launch Razorpay Test Checkout.');
    } finally {
      setIsOpeningModal(false);
    }
  }

  async function refreshStatus(paymentId) {
    if (!paymentId) return;
    try {
      const res = await statusMutation.mutateAsync(paymentId);
      const data = res?.data;
      if (data?.payment?.status === 'SUCCEEDED') {
        setAuthorizedNotice('');
        setModalNotice('');
        toast.success('Payment captured! Booking/order confirmed.');
        if (onConfirmed) onConfirmed(data);
      } else if (data?.payment?.status === 'AUTHORIZED') {
        setAuthorizedNotice(
          'Gateway status is AUTHORIZED (awaiting capture). Confirmation occurs only once captured.'
        );
      } else if (data?.payment?.status === 'FAILED') {
        toast.error(data.payment.failureReason || 'Payment failed at gateway.');
        if (onFailed) onFailed(data);
      } else {
        toast.success('Checked payment status cleanly.');
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to refresh payment status.');
    }
  }

  return {
    checkoutConfig,
    modalNotice,
    authorizedNotice,
    isOpeningModal,
    isVerifying: verifyMutation.isPending,
    isCheckingStatus: statusMutation.isPending,
    openRazorpayModal,
    refreshStatus,
    setModalNotice,
    setAuthorizedNotice,
  };
}
