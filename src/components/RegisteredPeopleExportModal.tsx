import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileDown,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Store,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { CURRENCY_LABEL } from '../data/catalog';
import type {
  CaptainWallet,
  CommercialStore,
  Courier,
  CourierPrivateDetails,
  DeliveryOrder,
  RegisteredUserProfile,
} from '../types';
import {
  buildRegisteredPeopleDataset,
  downloadRegisteredPeopleCsv,
  downloadRegisteredPeoplePdf,
  type ExportCategory,
} from '../utils/exportRegisteredPeople';

interface RegisteredPeopleExportModalProps {
  open: boolean;
  onClose: () => void;
  couriers: Array<Courier & { liveRating: number; liveReviewCount: number }>;
  courierPrivateMap: Record<string, CourierPrivateDetails>;
  walletsMap: Record<string, CaptainWallet>;
  orders: DeliveryOrder[];
  stores: CommercialStore[];
  onLoadRegisteredUsers: () => Promise<RegisteredUserProfile[]>;
}

const CATEGORY_META: Array<{
  id: ExportCategory;
  label: string;
  description: string;
  fileSlug: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'couriers',
    label: 'الكباتن والمناديب',
    description: 'الاسم، الهاتف، الهوية الوطنية، اللوحة، المركبة، المنطقة، الحالة والمحفظة',
    fileSlug: 'captains',
    icon: <Truck className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'customers',
    label: 'العملاء والحسابات المسجلة',
    description: 'الاسم، البريد الإلكتروني، رقم الهاتف، العنوان، عدد الطلبات وتاريخ التسجيل',
    fileSlug: 'customers',
    icon: <Users className="w-4 h-4 shrink-0" />,
  },
  {
    id: 'stores',
    label: 'أصحاب المحلات التجارية',
    description: 'اسم المحل، اسم المالك، رقم الهاتف، الموقع وحالة الاعتماد',
    fileSlug: 'stores',
    icon: <Store className="w-4 h-4 shrink-0" />,
  },
];

export function RegisteredPeopleExportModal({
  open,
  onClose,
  couriers,
  courierPrivateMap,
  walletsMap,
  orders,
  stores,
  onLoadRegisteredUsers,
}: RegisteredPeopleExportModalProps) {
  const [selectedCategories, setSelectedCategories] = useState<ExportCategory[]>([
    'couriers',
    'customers',
    'stores',
  ]);
  const [splitSeparateFiles, setSplitSeparateFiles] = useState(false);
  const [previewTab, setPreviewTab] = useState<ExportCategory>('couriers');

  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserProfile[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fetchUsers = async () => {
    setIsLoadingUsers(true);
    setLoadError(null);
    try {
      const list = await onLoadRegisteredUsers();
      setRegisteredUsers(list);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'تعذر تحميل قائمة الحسابات المسجلة حالياً.'
      );
    } finally {
      setIsLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setExportProgress(null);
    void fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const dataset = useMemo(
    () =>
      buildRegisteredPeopleDataset({
        couriers,
        courierPrivateMap,
        walletsMap,
        users: registeredUsers,
        orders,
        stores,
      }),
    [couriers, courierPrivateMap, walletsMap, registeredUsers, orders, stores]
  );

  const countsByCategory: Record<ExportCategory, number> = {
    couriers: dataset.couriers.length,
    customers: dataset.customers.length,
    stores: dataset.stores.length,
  };

  const toggleCategory = (cat: ExportCategory) => {
    setFeedback(null);
    setSelectedCategories((prev) => {
      if (prev.includes(cat)) {
        return prev.filter((item) => item !== cat);
      }
      return [...prev, cat];
    });
  };

  const handleDownloadPdf = async () => {
    if (selectedCategories.length === 0) {
      setFeedback({ type: 'error', text: 'يرجى اختيار فئة واحدة على الأقل.' });
      return;
    }

    setIsExporting(true);
    setFeedback(null);
    try {
      if (splitSeparateFiles && selectedCategories.length > 1) {
        for (let idx = 0; idx < selectedCategories.length; idx++) {
          const cat = selectedCategories[idx];
          const meta = CATEGORY_META.find((m) => m.id === cat)!;
          await downloadRegisteredPeoplePdf({
            dataset,
            categories: [cat],
            filename: `cargo-${meta.fileSlug}-${dataset.dateStamp}.pdf`,
            onProgress: (current, total) =>
              setExportProgress(
                `جاري تجهيز ملف ${meta.label} (${idx + 1}/${selectedCategories.length}) — صفحة ${current} من ${total}`
              ),
          });
        }
        setFeedback({
          type: 'success',
          text: `تم تنزيل ${selectedCategories.length} ملفات PDF نصية خالية تماماً من الصور.`,
        });
      } else {
        const singleMeta =
          selectedCategories.length === 1
            ? CATEGORY_META.find((m) => m.id === selectedCategories[0])
            : null;
        const filename = singleMeta
          ? `cargo-${singleMeta.fileSlug}-${dataset.dateStamp}.pdf`
          : `cargo-registered-people-${dataset.dateStamp}.pdf`;

        await downloadRegisteredPeoplePdf({
          dataset,
          categories: selectedCategories,
          filename,
          onProgress: (current, total) =>
            setExportProgress(`جاري إنشاء ملف PDF — صفحة ${current} من ${total}`),
        });
        setFeedback({
          type: 'success',
          text: 'تم تنزيل ملف PDF بنجاح (جميع البيانات نصية وجدولية بدون أي صور).',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'حدث خطأ أثناء إنشاء ملف PDF. يمكنك المحاولة مجدداً أو استخدام تنزيل CSV.',
      });
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const handleDownloadCsv = () => {
    if (selectedCategories.length === 0) {
      setFeedback({ type: 'error', text: 'يرجى اختيار فئة واحدة على الأقل.' });
      return;
    }

    setFeedback(null);
    try {
      if (splitSeparateFiles && selectedCategories.length > 1) {
        selectedCategories.forEach((cat) => {
          const meta = CATEGORY_META.find((m) => m.id === cat)!;
          downloadRegisteredPeopleCsv({
            dataset,
            categories: [cat],
            filename: `cargo-${meta.fileSlug}-${dataset.dateStamp}.csv`,
          });
        });
        setFeedback({
          type: 'success',
          text: `تم تنزيل ${selectedCategories.length} ملفات CSV (متوافقة مع Excel وبدون صور).`,
        });
      } else {
        const singleMeta =
          selectedCategories.length === 1
            ? CATEGORY_META.find((m) => m.id === selectedCategories[0])
            : null;
        const filename = singleMeta
          ? `cargo-${singleMeta.fileSlug}-${dataset.dateStamp}.csv`
          : `cargo-registered-people-${dataset.dateStamp}.csv`;

        downloadRegisteredPeopleCsv({
          dataset,
          categories: selectedCategories,
          filename,
        });
        setFeedback({
          type: 'success',
          text: 'تم تنزيل ملف CSV بنجاح (متوافق مع Excel وبدون صور).',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'تعذر تنزيل ملف CSV حالياً.',
      });
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="تنزيل ملفات بيانات المسجلين بدون صور"
    >
      <div
        onClick={isExporting ? undefined : onClose}
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
      />

      <div className="relative z-10 w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-semibold text-teal-400">
              تصدير إداري — نصوص وجداول فقط بدون صور
            </p>
            <h2 className="text-base sm:text-lg font-bold mt-0.5">
              تنزيل ملفات الأشخاص المسجلين (PDF / CSV)
            </h2>
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="إغلاق نافذة التصدير"
            className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Categories selector */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                اختر الفئات المطلوب تضمينها في الملف:
              </p>
              <button
                type="button"
                disabled={isLoadingUsers || isExporting}
                onClick={() => void fetchUsers()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingUsers ? 'animate-spin' : ''}`}
                />
                <span>تحديث الحسابات المسجلة</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CATEGORY_META.map((cat) => {
                const checked = selectedCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => toggleCategory(cat.id)}
                    className={`text-right p-3.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                      checked
                        ? 'border-teal-700 bg-teal-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-900">
                        <span className={checked ? 'text-teal-700' : 'text-slate-500'}>
                          {cat.icon}
                        </span>
                        <span>{cat.label}</span>
                      </span>
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed mb-2">
                      {cat.description}
                    </p>
                    <p className="text-xs font-mono font-bold text-teal-800 tabular-nums">
                      {countsByCategory[cat.id]} سجل
                    </p>
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={splitSeparateFiles}
                disabled={isExporting}
                onChange={(e) => setSplitSeparateFiles(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>تنزيل ملف منفصل لكل فئة مختارة (بدلاً من دمجها في ملف واحد)</span>
            </label>
          </div>

          {loadError && (
            <div className="px-4 py-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs">
              {loadError} — سيتم تضمين العملاء الظاهرين في سجل الطلبات حالياً.
            </div>
          )}

          {feedback && (
            <div
              className={`px-4 py-2.5 rounded-lg border text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {exportProgress && (
            <div className="px-4 py-2.5 rounded-lg border border-teal-200 bg-teal-50 text-teal-900 text-xs inline-flex items-center gap-2 w-full">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{exportProgress}</span>
            </div>
          )}

          {/* Text-Only Table Preview */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {CATEGORY_META.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPreviewTab(cat.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      previewTab === cat.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.label} ({countsByCategory[cat.id]})
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                معاينة نصية بدون أي صور
              </span>
            </div>

            <div className="overflow-x-auto max-h-64">
              {previewTab === 'couriers' && (
                <table className="w-full text-xs text-right border-collapse">
                  <thead className="bg-slate-900 text-white sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-semibold">#</th>
                      <th className="px-3 py-2 font-semibold">الاسم</th>
                      <th className="px-3 py-2 font-semibold">الهاتف</th>
                      <th className="px-3 py-2 font-semibold">الهوية</th>
                      <th className="px-3 py-2 font-semibold">المركبة / اللوحة</th>
                      <th className="px-3 py-2 font-semibold">المنطقة</th>
                      <th className="px-3 py-2 font-semibold">الحالة</th>
                      <th className="px-3 py-2 font-semibold">المحفظة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {dataset.couriers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-slate-500">
                          لا يوجد كباتن مسجلون حالياً.
                        </td>
                      </tr>
                    ) : (
                      dataset.couriers.map((r, i) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono text-slate-500">{i + 1}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{r.name}</td>
                          <td className="px-3 py-2 font-mono" dir="ltr">{r.phone}</td>
                          <td className="px-3 py-2 font-mono" dir="ltr">{r.nationalId}</td>
                          <td className="px-3 py-2 text-slate-700">
                            {r.vehicleTypeLabel} ({r.plateNumber})
                          </td>
                          <td className="px-3 py-2 text-slate-700">{r.cityArea}</td>
                          <td className="px-3 py-2 text-slate-700">{r.statusLabel}</td>
                          <td className="px-3 py-2 font-mono tabular-nums">
                            {r.walletBalance} {CURRENCY_LABEL}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {previewTab === 'customers' && (
                <table className="w-full text-xs text-right border-collapse">
                  <thead className="bg-slate-900 text-white sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-semibold">#</th>
                      <th className="px-3 py-2 font-semibold">الاسم</th>
                      <th className="px-3 py-2 font-semibold">البريد الإلكتروني</th>
                      <th className="px-3 py-2 font-semibold">الهاتف</th>
                      <th className="px-3 py-2 font-semibold">العنوان</th>
                      <th className="px-3 py-2 font-semibold">المصدر</th>
                      <th className="px-3 py-2 font-semibold">الطلبات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {isLoadingUsers ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-500">
                          جاري تحميل الحسابات المسجلة...
                        </td>
                      </tr>
                    ) : dataset.customers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-500">
                          لا يوجد عملاء مسجلون حالياً.
                        </td>
                      </tr>
                    ) : (
                      dataset.customers.map((r, i) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono text-slate-500">{i + 1}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{r.name}</td>
                          <td className="px-3 py-2 font-mono" dir="ltr">{r.email}</td>
                          <td className="px-3 py-2 font-mono" dir="ltr">{r.phone}</td>
                          <td className="px-3 py-2 text-slate-700">{r.defaultAddress}</td>
                          <td className="px-3 py-2 text-slate-700">{r.sourceLabel}</td>
                          <td className="px-3 py-2 font-mono tabular-nums">{r.ordersCount}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {previewTab === 'stores' && (
                <table className="w-full text-xs text-right border-collapse">
                  <thead className="bg-slate-900 text-white sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-semibold">#</th>
                      <th className="px-3 py-2 font-semibold">اسم المحل</th>
                      <th className="px-3 py-2 font-semibold">اسم المالك</th>
                      <th className="px-3 py-2 font-semibold">الهاتف</th>
                      <th className="px-3 py-2 font-semibold">الموقع</th>
                      <th className="px-3 py-2 font-semibold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {dataset.stores.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-500">
                          لا توجد محلات مسجلة حالياً.
                        </td>
                      </tr>
                    ) : (
                      dataset.stores.map((r, i) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono text-slate-500">{i + 1}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{r.storeName}</td>
                          <td className="px-3 py-2 text-slate-800">{r.ownerName}</td>
                          <td className="px-3 py-2 font-mono" dir="ltr">{r.phone}</td>
                          <td className="px-3 py-2 text-slate-700">{r.locationAddress}</td>
                          <td className="px-3 py-2 text-slate-700">{r.statusLabel}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-600">
            يتم إخراج البيانات كنصوص وجداول فقط دون صور شخصية أو شعارات ثقيلة.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isExporting || selectedCategories.length === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>تنزيل Excel / CSV</span>
            </button>

            <button
              type="button"
              disabled={isExporting || selectedCategories.length === 0}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              <span>
                {isExporting ? 'جاري تجهيز الملف...' : 'تنزيل PDF بدون صور'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
