import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Mic,
  Phone,
  Send,
  Trash2,
  Truck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CURRENCY_LABEL,
  SERVICE_OPTIONS,
  VEHICLE_OPTIONS,
} from '../data/catalog';
import type { VoiceOrder, VoiceOrderStatus } from '../types';
import { VALIDATION_LIMITS } from '../types';

interface AdminVoiceOrdersTabProps {
  voiceOrders: VoiceOrder[];
  isLoading: boolean;
  isAdmin: boolean;
  onSendQuote: (
    voiceOrder: VoiceOrder,
    quotedPriceSar: number,
    adminNote: string
  ) => Promise<void>;
  onConvertToOrder: (
    voiceOrder: VoiceOrder,
    finalPriceSar: number
  ) => Promise<void>;
  onDeleteVoiceOrder: (voiceOrderId: string) => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const STATUS_META: Record<
  VoiceOrderStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'بانتظار التسعير',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  quoted: {
    label: 'تم إرسال السعر',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  converted: {
    label: 'تحوّل لطلب توصيل',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  cancelled: {
    label: 'ملغي',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

function getServiceLabel(id: VoiceOrder['serviceType']): string {
  return SERVICE_OPTIONS.find((s) => s.id === id)?.label ?? id;
}

function getVehicleLabel(id: VoiceOrder['vehicleType']): string {
  return VEHICLE_OPTIONS.find((v) => v.id === id)?.label ?? id;
}

function buildWhatsAppHref(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const full = digits.length === 8 ? `222${digits}` : digits;
  return `https://wa.me/${full}`;
}

export function AdminVoiceOrdersTab({
  voiceOrders,
  isLoading,
  isAdmin,
  onSendQuote,
  onConvertToOrder,
  onDeleteVoiceOrder,
  onNotify,
}: AdminVoiceOrdersTabProps) {
  const [filter, setFilter] = useState<'all' | VoiceOrderStatus>('all');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const knownPendingIdsRef = useRef<Set<string> | null>(null);

  const playArrivalChime = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      [880, 1175].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.16 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.3);
      });
    } catch {
      // Audio playback blocked before user gesture
    }
  };

  // Ring subtle alert chime when a new pending voice order arrives
  useEffect(() => {
    const pendingIds = new Set(
      voiceOrders.filter((v) => v.status === 'pending').map((v) => v.id)
    );
    if (knownPendingIdsRef.current === null) {
      knownPendingIdsRef.current = pendingIds;
      return;
    }
    let hasNew = false;
    pendingIds.forEach((id) => {
      if (!knownPendingIdsRef.current?.has(id)) {
        hasNew = true;
      }
    });
    knownPendingIdsRef.current = pendingIds;
    if (hasNew && soundEnabled) {
      playArrivalChime();
    }
  }, [voiceOrders, soundEnabled]);

  const counts = useMemo(() => {
    return {
      all: voiceOrders.length,
      pending: voiceOrders.filter((v) => v.status === 'pending').length,
      quoted: voiceOrders.filter((v) => v.status === 'quoted').length,
      converted: voiceOrders.filter((v) => v.status === 'converted').length,
    };
  }, [voiceOrders]);

  const filtered = useMemo(() => {
    if (filter === 'all') return voiceOrders;
    return voiceOrders.filter((v) => v.status === filter);
  }, [voiceOrders, filter]);

  const getPriceDraft = (vo: VoiceOrder) =>
    priceDrafts[vo.id] ?? String(vo.quotedPriceSar ?? vo.estimatedPriceSar ?? 100);

  const getNoteDraft = (vo: VoiceOrder) => noteDrafts[vo.id] ?? vo.adminNote ?? '';

  const handleQuoteSubmit = async (vo: VoiceOrder) => {
    const raw = Number(getPriceDraft(vo));
    if (!Number.isFinite(raw) || raw < 10 || raw > VALIDATION_LIMITS.pricingMaxFareBound) {
      onNotify('error', 'يرجى إدخال سعر صحيح (10 أوقية على الأقل).');
      return;
    }
    const cleanPrice = Math.round(raw);
    const cleanNote = getNoteDraft(vo).trim().slice(0, VALIDATION_LIMITS.voiceAdminNoteMax);
    setBusyId(vo.id);
    try {
      await onSendQuote(vo, cleanPrice, cleanNote);
      onNotify('success', `تم إرسال السعر (${cleanPrice} ${CURRENCY_LABEL}) مباشرة إلى شاشة الزبون.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر إرسال السعر للزبون.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConvert = async (vo: VoiceOrder) => {
    const raw = Number(getPriceDraft(vo));
    const finalPrice =
      Number.isFinite(raw) && raw >= 10
        ? Math.round(raw)
        : vo.quotedPriceSar ?? vo.estimatedPriceSar;
    setBusyId(vo.id);
    try {
      await onConvertToOrder(vo, finalPrice);
      onNotify('success', 'تم تحويل الطلب الصوتي إلى طلب توصيل فعلي وإرساله للكباتن.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر تحويل الطلب الصوتي.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (voiceOrderId: string) => {
    setBusyId(voiceOrderId);
    try {
      await onDeleteVoiceOrder(voiceOrderId);
      setConfirmDeleteId(null);
      onNotify('success', 'تم حذف الطلب الصوتي من السجل.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'تعذر حذف الطلب الصوتي.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              الطلبات الصوتية (الفوكال) والتسعير الفوري
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              استمع لرسائل الزبائن، عدّل أو اعتمد السعر ليظهر فوراً للزبون، أو حوّل الرسالة إلى طلب توصيل للكباتن
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled((prev) => !prev)}
          className={`px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
            soundEnabled
              ? 'border-teal-300 bg-teal-50 text-teal-900'
              : 'border-slate-300 bg-white text-slate-600'
          }`}
        >
          {soundEnabled ? (
            <>
              <Volume2 className="w-3.5 h-3.5 text-teal-700" />
              <span>التنبيه الصوتي مفعّل</span>
            </>
          ) : (
            <>
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              <span>التنبيه مكتوم</span>
            </>
          )}
        </button>
      </div>

      {/* Filter Segmented Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { id: 'all', label: 'الكل', count: counts.all },
            { id: 'pending', label: 'بانتظار التسعير', count: counts.pending },
            { id: 'quoted', label: 'تم إرسال السعر', count: counts.quoted },
            { id: 'converted', label: 'تحوّل لطلب', count: counts.converted },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`font-mono tabular-nums ${active ? 'text-teal-300' : 'text-slate-400'}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          لا توجد طلبات صوتية في هذا التصنيف حالياً.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((vo) => {
            const meta = STATUS_META[vo.status];
            const dateLabel = new Intl.DateTimeFormat('ar-MR', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(vo.createdAtMs));
            const isBusy = busyId === vo.id;

            return (
              <div
                key={vo.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                {/* Top Meta Row */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm text-slate-900">
                        {vo.customerName}
                      </strong>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">
                        {dateLabel}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <a
                        href={`tel:${vo.customerPhone}`}
                        className="inline-flex items-center gap-1 font-mono text-slate-800 hover:text-teal-700"
                        dir="ltr"
                      >
                        <Phone className="w-3.5 h-3.5 text-teal-700" />
                        <span>{vo.customerPhone}</span>
                      </a>
                      <a
                        href={buildWhatsAppHref(vo.customerPhone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>واتساب</span>
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-left font-mono tabular-nums">
                      <span className="block text-[11px] text-slate-500">
                        {vo.quotedPriceSar ? 'السعر المُرسل للزبون' : 'التقدير الفوري'}
                      </span>
                      <span className="text-lg font-bold text-teal-800">
                        {vo.quotedPriceSar ?? vo.estimatedPriceSar} {CURRENCY_LABEL}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Audio Player */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-3">
                  <audio
                    controls
                    src={vo.audioUrl}
                    preload="none"
                    className="h-10 flex-1 min-w-[220px]"
                  />
                  <span className="text-xs font-mono text-slate-600 tabular-nums px-2">
                    {vo.durationSec} ثانية
                  </span>
                </div>

                {/* Transcript & Extracted Route */}
                <div className="space-y-2">
                  {vo.transcript ? (
                    <p className="text-sm text-slate-800 bg-teal-50/50 border border-teal-100 rounded-lg px-3.5 py-2.5 leading-relaxed">
                      «{vo.transcript}»
                    </p>
                  ) : (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      {vo.analysisError || 'لم يتم تفريغ النص تلقائياً — يمكنك الاستماع للتسجيل أعلاه وتحديد السعر مباشرة.'}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-teal-700" />
                      <span>من: {vo.pickupAddress}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-700" />
                      <span>إلى: {vo.dropoffAddress}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        {getServiceLabel(vo.serviceType)} · {getVehicleLabel(vo.vehicleType)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        {vo.distanceKm} كم · ~{vo.estimatedMinutes} دقيقة
                      </span>
                    </span>
                  </div>
                </div>

                {/* Admin Quote & Convert Actions */}
                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      السعر للزبون ({CURRENCY_LABEL})
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={VALIDATION_LIMITS.pricingMaxFareBound}
                      value={getPriceDraft(vo)}
                      onChange={(e) =>
                        setPriceDrafts((prev) => ({ ...prev, [vo.id]: e.target.value }))
                      }
                      disabled={vo.status === 'converted'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-teal-700 disabled:bg-slate-100"
                    />
                  </div>

                  <div className="lg:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      ملاحظة للزبون (اختياري)
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.voiceAdminNoteMax}
                      value={getNoteDraft(vo)}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [vo.id]: e.target.value }))
                      }
                      disabled={vo.status === 'converted'}
                      placeholder="مثال: الكابتن قريب وسيصل خلال 10 دقائق"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-teal-700 disabled:bg-slate-100"
                    />
                  </div>

                  <div className="lg:col-span-5 flex flex-wrap items-center gap-2">
                    {vo.status !== 'converted' ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuoteSubmit(vo)}
                          className="flex-1 min-h-[38px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>إرسال السعر للزبون</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConvert(vo)}
                          className="flex-1 min-h-[38px] px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>تحويل لطلب توصيل</span>
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تم التحويل بنجاح إلى طلب توصيل للكباتن</span>
                      </span>
                    )}

                    {isAdmin &&
                      (confirmDeleteId === vo.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(vo.id)}
                            className="px-2.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            تأكيد
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-2 text-xs text-slate-500 cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(vo.id)}
                          aria-label="حذف الطلب الصوتي"
                          className="min-h-[38px] px-2.5 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
