import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Star, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { CURRENCY_LABEL, REVIEW_HIGHLIGHT_OPTIONS } from '../data/catalog';
import type { DeliveryOrder } from '../types';
import { VALIDATION_LIMITS } from '../types';

export interface ReviewSubmitInput {
  orderId: string;
  trackingCode: string;
  courierId: string;
  courierName: string;
  authorName: string;
  deliveryRating: number;
  courierRating: number;
  punctualityRating: number;
  highlights: string[];
  comment: string;
}

interface PostTripReviewModalProps {
  order: DeliveryOrder | null;
  user: User | null;
  onClose: () => void;
  onSubmitReview: (input: ReviewSubmitInput) => Promise<void>;
}

function StarRatingRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-xs sm:text-sm font-semibold text-slate-800">
        {label}
      </span>
      <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            aria-label={`${star} من 5`}
            className="p-1 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Star
              className={`w-5 h-5 ${
                star <= value
                  ? 'text-amber-500 fill-amber-500'
                  : 'text-slate-300 fill-transparent'
              }`}
            />
          </button>
        ))}
        <span className="text-xs font-mono text-slate-600 w-7 text-left tabular-nums">
          {value}.0
        </span>
      </div>
    </div>
  );
}

export function PostTripReviewModal({
  order,
  user,
  onClose,
  onSubmitReview,
}: PostTripReviewModalProps) {
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [courierRating, setCourierRating] = useState(5);
  const [punctualityRating, setPunctualityRating] = useState(5);
  const [highlights, setHighlights] = useState<string[]>(['سرعة في الوصول']);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedDone, setSubmittedDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!order) return;
    setDeliveryRating(5);
    setCourierRating(5);
    setPunctualityRating(5);
    setHighlights(['سرعة في الوصول']);
    setComment('');
    setSubmittedDone(false);
    setErrorMsg(null);
  }, [order?.id]);

  if (!order) return null;

  const toggleHighlight = (tag: string) => {
    setHighlights((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= VALIDATION_LIMITS.maxHighlights) return prev;
      return [...prev, tag];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSubmitting) return;
    setErrorMsg(null);

    const rawComment = comment.trim().slice(0, VALIDATION_LIMITS.commentMax);
    const finalComment =
      rawComment.length >= VALIDATION_LIMITS.commentMin
        ? rawComment
        : highlights.length > 0
          ? highlights.join(' · ')
          : 'تم إنهاء المشوار والتوصيل بنجاح';

    const safeAuthor = (
      order.customerName?.trim() ||
      user.displayName?.trim() ||
      'عميل مرسال'
    ).slice(0, VALIDATION_LIMITS.authorNameMax);

    setIsSubmitting(true);
    try {
      await onSubmitReview({
        orderId: order.id,
        trackingCode: order.trackingCode,
        courierId: order.courierId,
        courierName: order.courierName,
        authorName:
          safeAuthor.length >= VALIDATION_LIMITS.authorNameMin
            ? safeAuthor
            : 'عميل مرسال',
        deliveryRating,
        courierRating,
        punctualityRating,
        highlights,
        comment: finalComment,
      });
      setSubmittedDone(true);
      window.setTimeout(() => {
        onClose();
      }, 1300);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر حفظ التقييم حالياً، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="طلب تقييم المشوار بعد الانتهاء"
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
      />

      <div className="relative z-10 w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-emerald-300">
                تم إنهاء المشوار بنجاح
              </p>
              <h2 className="text-sm sm:text-base font-bold truncate">
                كيف كانت تجربتك مع {order.courierName}؟
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التقييم"
            className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedDone ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              شكراً لك على تقييمك!
            </h3>
            <p className="text-xs text-slate-600">
              تم تسجيل تقييمك للمشوار {order.trackingCode} بنجاح.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {order.trackingCode}
                </span>
                <span className="font-mono font-bold text-teal-800 tabular-nums">
                  {order.priceSar.toLocaleString('ar-MR')} {CURRENCY_LABEL}
                </span>
              </div>
              <p className="truncate text-slate-600">
                من {order.pickupAddress} ← إلى {order.dropoffAddress}
              </p>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-4 py-1 bg-slate-50/40">
              <StarRatingRow
                label="جودة تجربة التوصيل"
                value={deliveryRating}
                onChange={setDeliveryRating}
              />
              <StarRatingRow
                label="أداء واحترافية الكابتن"
                value={courierRating}
                onChange={setCourierRating}
              />
              <StarRatingRow
                label="الالتزام بالوقت المحدد"
                value={punctualityRating}
                onChange={setPunctualityRating}
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                نقاط أعجبتك (اختياري)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {REVIEW_HIGHLIGHT_OPTIONS.map((tag) => {
                  const active = highlights.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleHighlight(tag)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-teal-700 bg-teal-50 text-teal-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 text-teal-700" />}
                      <span>{tag}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="post-trip-comment"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                ملاحظات إضافية (اختياري)
              </label>
              <textarea
                id="post-trip-comment"
                rows={2}
                maxLength={VALIDATION_LIMITS.commentMax}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="شاركنا انطباعك بعد انتهاء المشوار..."
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 min-h-[44px] px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
              >
                {isSubmitting ? 'جاري إرسال التقييم...' : 'إرسال التقييم'}
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                لاحقاً
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
