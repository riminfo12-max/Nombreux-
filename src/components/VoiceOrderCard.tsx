import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Mic,
  Phone,
  RotateCcw,
  Send,
  Square,
  Truck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CURRENCY_LABEL,
  SERVICE_OPTIONS,
  VEHICLE_OPTIONS,
  calculateDeliveryQuote,
} from '../data/catalog';
import type {
  PricingConfig,
  ServiceType,
  VehicleType,
  VoiceOrder,
} from '../types';
import { VALIDATION_LIMITS } from '../types';

const MAX_RECORD_SECONDS = 45;

export interface CreateVoiceOrderInput {
  customerName: string;
  customerPhone: string;
  audioId: string;
  audioUrl: string;
  mimeType: string;
  durationSec: number;
  transcript: string;
  analysisOk: boolean;
  analysisError?: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  serviceType: ServiceType;
  vehicleType: VehicleType;
  packageNotes: string;
  distanceKm: number;
  estimatedMinutes: number;
  estimatedPriceSar: number;
}

interface AnalyzeVoiceResponse {
  ok: boolean;
  error?: string;
  audioId: string;
  audioUrl: string;
  mimeType: string;
  durationSec: number;
  analysisOk: boolean;
  analysisError?: string;
  transcript: string;
  pickup: { name: string; lat: number; lng: number; matchedFromVoice: boolean };
  dropoff: { name: string; lat: number; lng: number; matchedFromVoice: boolean };
  serviceType: ServiceType;
  vehicleType: VehicleType;
  packageNotes: string;
}

interface VoiceOrderCardProps {
  user: User | null;
  pricingConfig?: PricingConfig;
  defaultPhone: string;
  fallbackPickup: { name: string; lat: number; lng: number };
  fallbackDropoff: { name: string; lat: number; lng: number };
  voiceOrders: VoiceOrder[];
  onSignIn: () => Promise<void>;
  onCreateVoiceOrder: (input: CreateVoiceOrderInput) => Promise<void>;
  onConfirmVoiceOrder: (voiceOrder: VoiceOrder) => Promise<void>;
  onCancelVoiceOrder: (voiceOrder: VoiceOrder) => Promise<void>;
  onJumpToTracking: () => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      if (!base64) {
        reject(new Error('تعذر قراءة الملف الصوتي المسجل.'));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('فشل تجهيز التسجيل الصوتي للإرسال.'));
    reader.readAsDataURL(blob);
  });
}

function getServiceLabel(id: ServiceType): string {
  return SERVICE_OPTIONS.find((s) => s.id === id)?.label ?? 'طرد سريع';
}

function getVehicleLabel(id: VehicleType): string {
  return VEHICLE_OPTIONS.find((v) => v.id === id)?.label ?? 'دراجة نارية';
}

export function VoiceOrderCard({
  user,
  pricingConfig,
  defaultPhone,
  fallbackPickup,
  fallbackDropoff,
  voiceOrders,
  onSignIn,
  onCreateVoiceOrder,
  onConfirmVoiceOrder,
  onCancelVoiceOrder,
  onJumpToTracking,
}: VoiceOrderCardProps) {
  const [phone, setPhone] = useState(defaultPhone);
  const [recordingState, setRecordingState] = useState<
    'idle' | 'recording' | 'recorded' | 'analyzing'
  >('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMime, setRecordedMime] = useState('audio/webm');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    transcript: string;
    analysisOk: boolean;
    analysisError?: string;
    pickupAddress: string;
    dropoffAddress: string;
    pickupMatched: boolean;
    dropoffMatched: boolean;
    serviceType: ServiceType;
    vehicleType: VehicleType;
    distanceKm: number;
    estimatedMinutes: number;
    priceSar: number;
    savedToAdmin: boolean;
  } | null>(null);
  const [busyVoiceOrderId, setBusyVoiceOrderId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    if (defaultPhone && !phone) {
      setPhone(defaultPhone);
    }
  }, [defaultPhone, phone]);

  // Clean up object URL & microphone stream on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup stop errors
        }
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const stopStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleStopRecording = () => {
    stopTimer();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLastResult(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('المتصفح الحالي لا يدعم تسجيل الصوت مباشرة. يمكنك استخدام النموذج أدناه.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('خاصية تسجيل الصوت غير مدعومة في هذا المتصفح.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const chosenMime = pickSupportedAudioMime();
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        stopStream();
        const duration = Math.max(
          1,
          Math.min(
            MAX_RECORD_SECONDS,
            Math.round((Date.now() - startTimeRef.current) / 1000)
          )
        );
        const actualMime = (recorder.mimeType || chosenMime || 'audio/webm')
          .split(';')[0]
          .trim()
          .toLowerCase();
        const blob = new Blob(chunksRef.current, { type: actualMime });

        if (previewUrl) {
          URL.revokeObjectURL(previewUrl);
        }
        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedMime(actualMime || 'audio/webm');
        setPreviewUrl(url);
        setElapsedSec(duration);
        setRecordingState('recorded');
      };

      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setRecordingState('recording');
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedSec(secs);
        if (secs >= MAX_RECORD_SECONDS) {
          handleStopRecording();
        }
      }, 250);
    } catch (err) {
      stopStream();
      setRecordingState('idle');
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMsg(
          'تم رفض صلاحية الميكروفون. يرجى السماح باستخدام الميكروفون في إعدادات المتصفح ثم المحاولة مجدداً.'
        );
      } else if (name === 'NotFoundError') {
        setErrorMsg('لم يتم العثور على ميكروفون متصل بجهازك.');
      } else {
        setErrorMsg('تعذر بدء تسجيل الصوت. تحقق من صلاحية الميكروفون وحاول مرة أخرى.');
      }
    }
  };

  const handleResetRecording = () => {
    stopTimer();
    stopStream();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setRecordedBlob(null);
    setElapsedSec(0);
    setErrorMsg(null);
    setSuccessMsg(null);
    setRecordingState('idle');
  };

  const handleAnalyzeAndSubmit = async () => {
    if (!recordedBlob) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanPhone = phone.trim();
    if (
      cleanPhone.length < VALIDATION_LIMITS.customerPhoneMin ||
      cleanPhone.length > VALIDATION_LIMITS.customerPhoneMax
    ) {
      setErrorMsg('يرجى إدخال رقم هاتفك الصحيح حتى يصلك التأكيد والتواصل.');
      return;
    }

    setRecordingState('analyzing');
    try {
      const audioBase64 = await blobToBase64(recordedBlob);
      const response = await fetch('/api/voice-orders/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: recordedMime,
          durationSec: Math.max(1, elapsedSec),
          fallbackPickup: {
            name: fallbackPickup.name,
            lat: fallbackPickup.lat,
            lng: fallbackPickup.lng,
          },
          fallbackDropoff: {
            name: fallbackDropoff.name,
            lat: fallbackDropoff.lat,
            lng: fallbackDropoff.lng,
          },
        }),
      });

      const payload = (await response.json().catch(() => null)) as AnalyzeVoiceResponse | null;
      if (!response.ok || !payload || !payload.ok) {
        throw new Error(
          payload?.error || 'تعذر رفع وتحليل التسجيل الصوتي حالياً. حاول مجدداً.'
        );
      }

      const quote = calculateDeliveryQuote(
        { lat: payload.pickup.lat, lng: payload.pickup.lng },
        { lat: payload.dropoff.lat, lng: payload.dropoff.lng },
        payload.serviceType,
        payload.vehicleType,
        pricingConfig
      );

      let savedToAdmin = false;
      if (user) {
        await onCreateVoiceOrder({
          customerName: (user.displayName || 'عميل مرسال').slice(
            0,
            VALIDATION_LIMITS.customerNameMax
          ),
          customerPhone: cleanPhone.slice(0, VALIDATION_LIMITS.customerPhoneMax),
          audioId: payload.audioId,
          audioUrl: payload.audioUrl,
          mimeType: payload.mimeType,
          durationSec: payload.durationSec,
          transcript: (payload.transcript || '').slice(
            0,
            VALIDATION_LIMITS.voiceTranscriptMax
          ),
          analysisOk: payload.analysisOk,
          analysisError: payload.analysisError
            ? payload.analysisError.slice(0, VALIDATION_LIMITS.voiceAnalysisErrorMax)
            : undefined,
          pickupAddress: payload.pickup.name.slice(0, VALIDATION_LIMITS.addressMax),
          pickupLat: payload.pickup.lat,
          pickupLng: payload.pickup.lng,
          dropoffAddress: payload.dropoff.name.slice(0, VALIDATION_LIMITS.addressMax),
          dropoffLat: payload.dropoff.lat,
          dropoffLng: payload.dropoff.lng,
          serviceType: payload.serviceType,
          vehicleType: payload.vehicleType,
          packageNotes: (payload.packageNotes || '').slice(
            0,
            VALIDATION_LIMITS.packageNotesMax
          ),
          distanceKm: quote.distanceKm,
          estimatedMinutes: quote.estimatedMinutes,
          estimatedPriceSar: quote.priceSar,
        });
        savedToAdmin = true;
      }

      setLastResult({
        transcript: payload.transcript,
        analysisOk: payload.analysisOk,
        analysisError: payload.analysisError,
        pickupAddress: payload.pickup.name,
        dropoffAddress: payload.dropoff.name,
        pickupMatched: payload.pickup.matchedFromVoice,
        dropoffMatched: payload.dropoff.matchedFromVoice,
        serviceType: payload.serviceType,
        vehicleType: payload.vehicleType,
        distanceKm: quote.distanceKm,
        estimatedMinutes: quote.estimatedMinutes,
        priceSar: quote.priceSar,
        savedToAdmin,
      });

      if (savedToAdmin) {
        setSuccessMsg(
          payload.analysisOk
            ? 'تم تحليل رسالتك الصوتية وحساب السعر فوراً وإرسالها للإدارة للمتابعة والتأكيد.'
            : 'تم إرسال رسالتك الصوتية إلى الإدارة بنجاح، وسيصلك السعر النهائي هنا فور مراجعتها.'
        );
        handleResetRecording();
      } else {
        setRecordingState('recorded');
        setSuccessMsg(
          'تم حساب السعر المبدئي فوراً. سجّل الدخول لإرسال طلبك الصوتي للإدارة وتأكيده.'
        );
      }
    } catch (err) {
      setRecordingState('recorded');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء معالجة الرسالة الصوتية.'
      );
    }
  };

  const activeVoiceOrders = useMemo(
    () => voiceOrders.filter((v) => v.status !== 'cancelled').slice(0, 4),
    [voiceOrders]
  );

  const handleConfirmQuote = async (vo: VoiceOrder) => {
    setBusyVoiceOrderId(vo.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await onConfirmVoiceOrder(vo);
      setSuccessMsg(
        `تم تأكيد طلب التوصيل بسعر ${vo.quotedPriceSar ?? vo.estimatedPriceSar} ${CURRENCY_LABEL} وإرساله لأقرب كابتن.`
      );
      onJumpToTracking();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحويل الطلب الصوتي إلى طلب توصيل.'
      );
    } finally {
      setBusyVoiceOrderId(null);
    }
  };

  const handleCancelVoice = async (vo: VoiceOrder) => {
    setBusyVoiceOrderId(vo.id);
    setErrorMsg(null);
    try {
      await onCancelVoiceOrder(vo);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إلغاء الطلب الصوتي.'
      );
    } finally {
      setBusyVoiceOrderId(null);
    }
  };

  return (
    <div className="mb-10 border border-teal-200 rounded-xl bg-gradient-to-l from-teal-50/80 via-white to-slate-50/60 overflow-hidden">
      <div className="px-5 sm:px-6 py-4 border-b border-teal-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              الطلب بالرسالة الصوتية (فوكال) — السعر في اللحظة
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              سجّل صوتياً من أين وإلى أين ونوع الغرض، ليظهر لك السعر فوراً ويصل تسجيلك للإدارة مباشرة
            </p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-teal-800 bg-teal-100/80 border border-teal-200 px-2.5 py-1 rounded-md">
          حتى {MAX_RECORD_SECONDS} ثانية
        </span>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {/* Recorder Control Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-7 flex flex-wrap items-center gap-3">
            {recordingState === 'idle' && (
              <button
                type="button"
                onClick={() => void handleStartRecording()}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Mic className="w-4 h-4 shrink-0" />
                <span>اضغط لتسجيل رسالتك الصوتية</span>
              </button>
            )}

            {recordingState === 'recording' && (
              <div className="flex flex-wrap items-center gap-3 w-full">
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold inline-flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current shrink-0" />
                  <span>إيقاف التسجيل</span>
                </button>
                <div className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold tabular-nums">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                  <span>جاري التسجيل...</span>
                  <span className="font-mono text-sm">
                    {formatTimer(elapsedSec)} / {formatTimer(MAX_RECORD_SECONDS)}
                  </span>
                </div>
              </div>
            )}

            {(recordingState === 'recorded' || recordingState === 'analyzing') && previewUrl && (
              <div className="w-full space-y-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <audio
                    controls
                    src={previewUrl}
                    className="h-10 w-full sm:w-auto sm:flex-1 sm:min-w-[200px]"
                    preload="metadata"
                  />
                  <span className="text-xs font-mono text-slate-600 tabular-nums px-2">
                    {formatTimer(elapsedSec)}
                  </span>
                  <button
                    type="button"
                    disabled={recordingState === 'analyzing'}
                    onClick={handleResetRecording}
                    className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إعادة التسجيل</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={VALIDATION_LIMITS.customerPhoneMax}
                placeholder="22XXXXXX"
                aria-label="رقم هاتف الزبون للطلب الصوتي"
                className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono text-right text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            {recordingState === 'recorded' || recordingState === 'analyzing' ? (
              <button
                type="button"
                disabled={recordingState === 'analyzing'}
                onClick={() => void handleAnalyzeAndSubmit()}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {recordingState === 'analyzing' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>جاري حساب السعر...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 shrink-0" />
                    <span>احسب السعر وأرسل</span>
                  </>
                )}
              </button>
            ) : !user ? (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                دخول لحفظ التسعيرة
              </button>
            ) : null}
          </div>
        </div>

        {/* Example Hint */}
        {recordingState === 'idle' && !lastResult && (
          <p className="text-xs text-slate-500">
            مثال: «عندي طرد مستعجل من تفرغ زينة إلى عرفات قرب كارفور مدريد، بدراجة نارية».
          </p>
        )}

        {/* Inline Errors / Notices */}
        {errorMsg && (
          <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Instant Calculated Price Panel */}
        {lastResult && (
          <div className="rounded-xl border border-teal-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 w-full sm:w-auto sm:flex-1 sm:min-w-[220px]">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="text-teal-800">
                    {lastResult.analysisOk
                      ? 'تم تحليل رسالتك الصوتية وحساب السعر فوراً'
                      : 'تم استلام رسالتك الصوتية — بانتظار تسعيرة الإدارة'}
                  </span>
                  {!lastResult.analysisOk && lastResult.analysisError && (
                    <span className="text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[11px] font-normal">
                      {lastResult.analysisError}
                    </span>
                  )}
                </div>

                {lastResult.transcript && (
                  <p className="text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mt-2">
                    «{lastResult.transcript}»
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>من: {lastResult.pickupAddress}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                    <span>إلى: {lastResult.dropoffAddress}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      {getServiceLabel(lastResult.serviceType)} ·{' '}
                      {getVehicleLabel(lastResult.vehicleType)}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums font-mono">
                    <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      {lastResult.distanceKm} كم · ~{lastResult.estimatedMinutes} دقيقة
                    </span>
                  </span>
                </div>
              </div>

              <div className="text-left shrink-0 bg-teal-50 border border-teal-200 rounded-xl px-4 py-2.5">
                <span className="block text-[11px] font-semibold text-teal-800">
                  {lastResult.analysisOk ? 'السعر الفوري التقديري' : 'السعر المبدئي للخريطة'}
                </span>
                <span className="block text-2xl font-bold text-teal-900 font-mono tabular-nums">
                  {lastResult.priceSar} {CURRENCY_LABEL}
                </span>
              </div>
            </div>

            {!lastResult.savedToAdmin && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-600">
                  سجّل الدخول بحسابك لإرسال هذا الطلب الصوتي إلى الإدارة وتأكيد الكابتن.
                </span>
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  تسجيل الدخول والإرسال
                </button>
              </div>
            )}
          </div>
        )}

        {/* Customer Live Voice Orders Queue (updates immediately when Admin quotes!) */}
        {activeVoiceOrders.length > 0 && (
          <div className="pt-3 border-t border-teal-100 space-y-2.5">
            <h3 className="text-xs font-bold text-slate-800">
              طلباتك الصوتية المباشرة ({activeVoiceOrders.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeVoiceOrders.map((vo) => {
                const effectivePrice = vo.quotedPriceSar ?? vo.estimatedPriceSar;
                const isQuoted = vo.status === 'quoted';
                const isConverted = vo.status === 'converted';
                return (
                  <div
                    key={vo.id}
                    className={`rounded-xl border p-3.5 space-y-2.5 ${
                      isQuoted
                        ? 'border-emerald-300 bg-emerald-50/70'
                        : isConverted
                          ? 'border-slate-200 bg-slate-50'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <span
                          className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded border ${
                            isQuoted
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              : isConverted
                                ? 'bg-slate-200 text-slate-700 border-slate-300'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {isQuoted
                            ? 'وصلك السعر النهائي من الإدارة'
                            : isConverted
                              ? 'تم تأكيده كطلب توصيل'
                              : 'قيد المراجعة — تقدير فوري'}
                        </span>
                        <p className="text-xs text-slate-700 truncate pt-1">
                          {vo.pickupAddress} ← {vo.dropoffAddress}
                        </p>
                      </div>
                      <div className="text-left shrink-0 tabular-nums font-mono">
                        <span className="text-base font-bold text-slate-900 block">
                          {effectivePrice} {CURRENCY_LABEL}
                        </span>
                      </div>
                    </div>

                    {vo.transcript && (
                      <p className="text-[11px] text-slate-600 line-clamp-2">
                        «{vo.transcript}»
                      </p>
                    )}

                    {vo.adminNote && (
                      <p className="text-[11px] text-emerald-900 bg-white/80 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        رد الإدارة: {vo.adminNote}
                      </p>
                    )}

                    {!isConverted && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyVoiceOrderId === vo.id}
                          onClick={() => void handleConfirmQuote(vo)}
                          className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {busyVoiceOrderId === vo.id
                              ? 'جاري التأكيد...'
                              : `تأكيد الطلب (${effectivePrice} ${CURRENCY_LABEL})`}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busyVoiceOrderId === vo.id}
                          onClick={() => void handleCancelVoice(vo)}
                          aria-label="إلغاء الطلب الصوتي"
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
