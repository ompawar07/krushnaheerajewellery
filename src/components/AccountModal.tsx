import { type FormEvent, useEffect, useState } from 'react';
import { LogOut, Printer, RefreshCw, Shield, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  cancelPendingOrder,
  fetchCustomerOrderItems,
  fetchCustomerOrders,
  submitCustomerReview,
  updateCustomerProfile,
} from '../services/firestoreService';
import type { OrderItemSnapshot, OrderRecord } from '../types/jewellery';
import { formatINR } from '../utils/pricing';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAdmin: () => void;
  onViewInvoice: (order: OrderRecord, items: OrderItemSnapshot[]) => void;
}

export function AccountModal({
  open,
  onClose,
  onOpenAdmin,
  onViewInvoice,
}: AccountModalProps) {
  const { user, profile, isAdmin, signingIn, signInWithGoogle, logout, refreshProfile } = useAuth();
  const [tab, setTab] = useState<'profile' | 'orders' | 'review'>('orders');

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItemSnapshot[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [purchaseLabel, setPurchaseLabel] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setDefaultAddress(profile.defaultAddress || '');
      setCity(profile.city || '');
      setPincode(profile.pincode || '');
    }
  }, [profile]);

  const loadOrders = () => {
    if (!user) return;
    setLoadingOrders(true);
    setErrorMsg('');
    Promise.all([fetchCustomerOrders(user.uid), fetchCustomerOrderItems(user.uid)])
      .then(([ord, items]) => {
        setOrders(ord);
        setOrderItems(items);
      })
      .catch((err) => setErrorMsg(formatFriendlyFirestoreError(err)))
      .finally(() => setLoadingOrders(false));
  };

  useEffect(() => {
    if (!open || !user) return;
    loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user]);

  useEffect(() => {
    if (open) {
      setErrorMsg('');
      setStatusMsg('');
    }
  }, [open]);

  if (!open) return null;

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setStatusMsg('');
    setErrorMsg('');
    try {
      await updateCustomerProfile(user.uid, {
        displayName: displayName.trim() || 'Customer',
        phone: phone.trim(),
        defaultAddress: defaultAddress.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
      });
      await refreshProfile();
      setStatusMsg('Profile saved to your account.');
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    }
  };

  const handleCancelOrder = async (order: OrderRecord) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      await cancelPendingOrder(order);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: 'Cancelled' } : o))
      );
      setStatusMsg(`Order ${order.orderNumber} cancelled.`);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (comment.trim().length < 8) {
      setErrorMsg('Please write at least a short sentence for your review.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    try {
      await submitCustomerReview({
        userId: user.uid,
        customerName: displayName || user.displayName || 'Customer',
        purchaseLabel: purchaseLabel.trim() || 'KrushnaHeera Purchase',
        rating,
        comment: comment.trim(),
      });
      setPurchaseLabel('');
      setComment('');
      setStatusMsg('Review submitted for admin approval.');
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C0B09]/78 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Customer Account"
      onClick={onClose}
    >
      <div
        className="animate-modal-in max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-[#D8CFC0] bg-[#F8F5EE] p-6 text-[#171410] sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#DFD8CA] pb-4">
          <div>
            <p className="text-xs tracking-[0.12em] text-[#8E6A26]">KrushnaHeera Account</p>
            <h2 className="mt-1 font-display text-3xl font-semibold">
              {user ? user.displayName || 'My Account' : 'Sign In'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="flex h-9 w-9 items-center justify-center text-[#5C5449] hover:text-[#171410]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!user ? (
          <div className="py-12 text-center">
            <p className="mx-auto max-w-md text-sm leading-relaxed text-[#524B41]">
              Sign in with Google to save delivery addresses, place orders locked to the active
              daily market rate, track order status, print invoices, and share reviews.
            </p>
            <button
              type="button"
              disabled={signingIn}
              aria-busy={signingIn}
              onClick={async () => {
                if (signingIn) return;
                setErrorMsg('');
                try {
                  await signInWithGoogle();
                } catch (err) {
                  const code =
                    typeof err === 'object' && err !== null && 'code' in err
                      ? String((err as { code?: unknown }).code)
                      : '';
                  if (code === 'auth/cancelled-popup-request') {
                    return;
                  }
                  setErrorMsg(formatFriendlyFirestoreError(err));
                }
              }}
              className="mt-6 min-h-[44px] bg-[#0C0B09] px-7 text-sm font-semibold text-[#F8F5EE] transition-colors hover:bg-[#C5A059] hover:text-[#0C0B09] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
            </button>
            <p className="mt-4 text-xs text-[#7A7062]">
              No passwords stored in plain text. Protected by Firebase Authentication.
            </p>
            {errorMsg && <p className="mt-4 text-xs text-[#8C2B2B]">{errorMsg}</p>}
          </div>
        ) : (
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFD8CA] pb-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'orders', label: 'My Orders' },
                    { id: 'profile', label: 'Profile & Address' },
                    { id: 'review', label: 'Write Review' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setStatusMsg('');
                      setErrorMsg('');
                    }}
                    className={`min-h-[36px] border px-4 text-xs font-semibold ${
                      tab === item.id
                        ? 'border-[#0C0B09] bg-[#0C0B09] text-[#F8F5EE]'
                        : 'border-[#D8CFC0] bg-white text-[#4F483E]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 border border-[#C5A059] bg-[#0C0B09] px-3.5 text-xs font-semibold text-[#E2C78B] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Admin Panel
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    onClose();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 border border-[#D8CFC0] px-3 text-xs text-[#5C5449] hover:text-[#171410]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            {statusMsg && <p className="mt-4 text-xs font-medium text-[#2F6A42]">{statusMsg}</p>}
            {errorMsg && <p className="mt-4 text-xs font-medium text-[#8C2B2B]">{errorMsg}</p>}

            {tab === 'orders' && (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[#5C5449]">
                    {orders.length} order{orders.length === 1 ? '' : 's'}
                  </p>
                  <button
                    type="button"
                    onClick={loadOrders}
                    disabled={loadingOrders}
                    className="inline-flex min-h-[32px] items-center gap-1.5 border border-[#D8CFC0] bg-white px-3 text-xs text-[#4F483E] hover:border-[#171410] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingOrders ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
                {loadingOrders ? (
                  <p className="py-10 text-center text-sm text-[#6E6456]">Loading your orders...</p>
                ) : orders.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#6E6456]">
                    No orders placed yet. Add jewellery to your bag to create an order locked to
                    today’s market rate.
                  </p>
                ) : (
                  orders.map((ord) => {
                    const ordItems = orderItems.filter((i) => i.orderId === ord.id);
                    return (
                      <div key={ord.id} className="border border-[#DFD8CA] bg-white p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-mono text-sm font-semibold tabular-nums">
                              {ord.orderNumber}
                            </p>
                            <p className="mt-0.5 text-xs text-[#6E6456]">
                              Rate Date: {ord.rateEffectiveDate} · {ord.paymentMethod}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-base font-semibold tabular-nums">
                              {formatINR(ord.grandTotal)}
                            </p>
                            <p className="text-xs text-[#8E6A26]">
                              {ord.status} · Payment: {ord.paymentStatus}
                            </p>
                          </div>
                        </div>

                        {ordItems.length > 0 && (
                          <div className="mt-3 space-y-1 border-t border-[#F0EBE1] pt-3 text-xs text-[#4F483E]">
                            {ordItems.map((item) => (
                              <div key={item.id} className="flex items-center justify-between gap-2">
                                <span className="truncate">
                                  {item.productName} ({item.selectedSize}) × {item.quantity}
                                </span>
                                <span className="font-mono tabular-nums">{formatINR(item.lineTotal)}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap gap-3 border-t border-[#ECE6DA] pt-3">
                          <button
                            type="button"
                            onClick={() => onViewInvoice(ord, ordItems)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 border border-[#171410] px-3.5 text-xs font-medium text-[#171410] hover:bg-[#171410] hover:text-white"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Printable Invoice
                          </button>
                          {ord.status === 'Pending Confirmation' && (
                            <button
                              type="button"
                              onClick={() => handleCancelOrder(ord)}
                              className="min-h-[34px] border border-[#D8CFC0] px-3.5 text-xs text-[#8C2B2B] hover:border-[#8C2B2B]"
                            >
                              Cancel Pending Order
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="text-xs font-medium text-[#4F483E]">
                    Full Name
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Mobile Number
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                </div>
                <label className="block text-xs font-medium text-[#4F483E]">
                  Default Delivery Address
                  <textarea
                    rows={3}
                    value={defaultAddress}
                    onChange={(e) => setDefaultAddress(e.target.value)}
                    className="mt-1.5 w-full border border-[#D8CFC0] bg-white p-3 text-sm"
                  />
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <label className="text-xs font-medium text-[#4F483E]">
                    City / Town
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    PIN Code
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 font-mono text-sm tabular-nums"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] bg-[#0C0B09] px-6 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                >
                  Save Profile
                </button>
              </form>
            )}

            {tab === 'review' && (
              <form onSubmit={handleSubmitReview} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="text-xs font-medium text-[#4F483E]">
                    Jewellery Purchased
                    <input
                      type="text"
                      value={purchaseLabel}
                      onChange={(e) => setPurchaseLabel(e.target.value)}
                      placeholder="e.g., 22K Gold Mangalsutra"
                      className="mt-1.5 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-[#4F483E]">
                    Rating (1–5)
                    <select
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="mt-1.5 min-h-[40px] w-full border border-[#D8CFC0] bg-white px-3 text-sm"
                    >
                      <option value={5}>5 Stars — Excellent</option>
                      <option value={4}>4 Stars — Very Good</option>
                      <option value={3}>3 Stars — Good</option>
                      <option value={2}>2 Stars — Fair</option>
                      <option value={1}>1 Star — Needs Care</option>
                    </select>
                  </label>
                </div>
                <label className="block text-xs font-medium text-[#4F483E]">
                  Your Experience
                  <textarea
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share your feedback on purity, craftsmanship, or transparent pricing..."
                    className="mt-1.5 w-full border border-[#D8CFC0] bg-white p-3 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  className="min-h-[42px] bg-[#0C0B09] px-6 text-xs font-semibold text-[#F8F5EE] hover:bg-[#C5A059] hover:text-[#0C0B09]"
                >
                  Submit Review
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
