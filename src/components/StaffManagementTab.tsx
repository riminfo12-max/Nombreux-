import React, { useState } from 'react';
import {
  Check,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  UserX,
} from 'lucide-react';
import type { StaffMember, StaffPermissions } from '../types';
import { VALIDATION_LIMITS } from '../types';

export interface SaveStaffInput {
  isEditing: boolean;
  email: string;
  displayName: string;
  roleLabel: string;
  isActive: boolean;
  permissions: StaffPermissions;
}

interface StaffManagementTabProps {
  staffMembers: StaffMember[];
  isLoadingStaff: boolean;
  currentAdminEmail: string;
  onSaveStaff: (input: SaveStaffInput) => Promise<void>;
  onToggleStaffActive: (member: StaffMember, isActive: boolean) => Promise<void>;
  onDeleteStaff: (email: string) => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PERMISSION_OPTIONS: Array<{
  key: keyof StaffPermissions;
  label: string;
  description: string;
}> = [
  {
    key: 'viewOverview',
    label: 'نظرة عامة وخريطة العمليات',
    description: 'رؤية الإحصائيات العامة وخريطة الطلبات والمناديب في نواكشوط.',
  },
  {
    key: 'manageOrders',
    label: 'إدارة وتوجيه الطلبات والمشاوير المحتملة',
    description: 'عرض الطلبات وتحديث الحالة وتعيين الكباتن (بدون صلاحية الحذف أو تغيير السعر).',
  },
  {
    key: 'viewCouriers',
    label: 'عرض المناديب والأسطول فقط',
    description: 'عرض قائمة الكباتن وحالة التوفر (بدون تعليق، تعديل، محافظ، أو أرقام هوية).',
  },
  {
    key: 'manageStores',
    label: 'إدارة المحلات التجارية',
    description: 'عرض وتسجيل وتعديل وتفعيل المحلات التجارية (بدون صلاحية الحذف).',
  },
  {
    key: 'moderateReviews',
    label: 'إشراف التقييمات',
    description: 'عرض التقييمات وإخفاؤها أو إظهارها للعملاء (بدون صلاحية الحذف).',
  },
];

const ROLE_PRESETS: Array<{
  label: string;
  permissions: StaffPermissions;
}> = [
  {
    label: 'مشغّل طلبات وتوجيه',
    permissions: {
      viewOverview: true,
      manageOrders: true,
      viewCouriers: true,
      manageStores: false,
      moderateReviews: false,
    },
  },
  {
    label: 'مسؤول المحلات التجارية',
    permissions: {
      viewOverview: false,
      manageOrders: false,
      viewCouriers: false,
      manageStores: true,
      moderateReviews: false,
    },
  },
  {
    label: 'مشرف دعم وتقييمات',
    permissions: {
      viewOverview: true,
      manageOrders: false,
      viewCouriers: true,
      manageStores: false,
      moderateReviews: true,
    },
  },
  {
    label: 'مراقب قراءة فقط',
    permissions: {
      viewOverview: true,
      manageOrders: false,
      viewCouriers: true,
      manageStores: false,
      moderateReviews: false,
    },
  },
];

const DEFAULT_PERMISSIONS: StaffPermissions = {
  viewOverview: true,
  manageOrders: true,
  viewCouriers: true,
  manageStores: false,
  moderateReviews: false,
};

const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function StaffManagementTab({
  staffMembers,
  isLoadingStaff,
  currentAdminEmail,
  onSaveStaff,
  onToggleStaffActive,
  onDeleteStaff,
  onNotify,
}: StaffManagementTabProps) {
  const [showForm, setShowForm] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [roleLabel, setRoleLabel] = useState('مشغّل طلبات وتوجيه');
  const [isActive, setIsActive] = useState(true);
  const [permissions, setPermissions] = useState<StaffPermissions>({
    ...DEFAULT_PERMISSIONS,
  });
  const [busy, setBusy] = useState(false);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(
    null
  );

  const openAddForm = () => {
    setIsEditing(false);
    setEmail('');
    setDisplayName('');
    setRoleLabel('مشغّل طلبات وتوجيه');
    setIsActive(true);
    setPermissions({ ...DEFAULT_PERMISSIONS });
    setShowForm(true);
  };

  const openEditForm = (member: StaffMember) => {
    setIsEditing(true);
    setEmail(member.email);
    setDisplayName(member.displayName);
    setRoleLabel(member.roleLabel);
    setIsActive(member.isActive);
    setPermissions({ ...member.permissions });
    setShowForm(true);
  };

  const togglePermission = (key: keyof StaffPermissions) => {
    setPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const applyPreset = (preset: {
    label: string;
    permissions: StaffPermissions;
  }) => {
    setRoleLabel(preset.label);
    setPermissions({ ...preset.permissions });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    const cleanRole = roleLabel.trim() || 'مساعد تشغيلي';

    if (!EMAIL_PATTERN.test(cleanEmail)) {
      onNotify('error', 'يرجى إدخال بريد إلكتروني صحيح (حساب Google).');
      return;
    }
    if (cleanEmail === currentAdminEmail.trim().toLowerCase()) {
      onNotify('error', 'لا يمكن إضافة حساب المدير الرئيسي كمساعد بصلاحيات محدودة.');
      return;
    }
    if (cleanName.length < VALIDATION_LIMITS.staffNameMin) {
      onNotify('error', 'يرجى إدخال اسم المساعد أو العميل بشكل صحيح.');
      return;
    }
    const hasAnyPermission = Object.values(permissions).some(Boolean);
    if (!hasAnyPermission) {
      onNotify('error', 'يرجى تفعيل صلاحية واحدة على الأقل لهذا الحساب.');
      return;
    }

    setBusy(true);
    try {
      await onSaveStaff({
        isEditing,
        email: cleanEmail,
        displayName: cleanName,
        roleLabel: cleanRole,
        isActive,
        permissions,
      });
      setShowForm(false);
      onNotify(
        'success',
        isEditing
          ? `تم تحديث صلاحيات ${cleanName} بنجاح.`
          : `تمت إضافة ${cleanName} بصلاحيات محدودة بنجاح.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'تعذر حفظ بيانات المساعد حالياً.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (member: StaffMember) => {
    setBusy(true);
    try {
      await onToggleStaffActive(member, !member.isActive);
      onNotify(
        'success',
        !member.isActive
          ? `تم تفعيل صلاحية الوصول لحساب ${member.displayName}.`
          : `تم إيقاف صلاحية الوصول فوراً لحساب ${member.displayName}.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'تعذر تحديث حالة الحساب.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (targetEmail: string) => {
    setBusy(true);
    try {
      await onDeleteStaff(targetEmail);
      setConfirmDeleteEmail(null);
      onNotify('success', 'تمت إزالة المساعد وسحب كافة صلاحياته نهائياً.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'تعذر حذف المساعد حالياً.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Exclusive Super Admin Notice */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-teal-400 flex items-center justify-center shrink-0">
            <UserCog className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              فريق العمل والمساعدون بصلاحيات محدودة
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed max-w-2xl">
              أضف أشخاصاً للعمل معك عبر بريدهم الإلكتروني في Google وحدد بدقة الأقسام
              المسموح لهم باستخدامها. تبقى الصلاحيات الحساسة (الحذف، المحافظ، العمولة،
              تعليق الكباتن، أرقام الهوية، وتصدير PDF) محصورة بك وحدك كمدير رئيسي.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مساعد جديد</span>
        </button>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-teal-200 rounded-xl p-6 space-y-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-slate-900">
              {isEditing
                ? 'تعديل صلاحيات المساعد'
                : 'إضافة شخص جديد للعمل بصلاحيات مخفضة'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              إلغاء
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="staff-email"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                البريد الإلكتروني (Google)
              </label>
              <input
                id="staff-email"
                type="email"
                required
                disabled={isEditing}
                dir="ltr"
                maxLength={VALIDATION_LIMITS.staffEmailMax}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="assistant@gmail.com"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="staff-name"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                الاسم الكامل
              </label>
              <input
                id="staff-name"
                type="text"
                required
                minLength={VALIDATION_LIMITS.staffNameMin}
                maxLength={VALIDATION_LIMITS.staffNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="مثلاً: محمد أحمد"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label
                htmlFor="staff-role"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                المسمى / الدور
              </label>
              <input
                id="staff-role"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.staffRoleMax}
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
                placeholder="مثلاً: مشغّل طلبات"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          {/* Quick Role Presets */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              قوالب صلاحيات سريعة:
            </p>
            <div className="flex flex-wrap gap-2">
              {ROLE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    roleLabel === preset.label
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Granular Permission Checkboxes */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-800">
              الصلاحيات المسموحة لهذا الحساب:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {PERMISSION_OPTIONS.map((opt) => {
                const checked = permissions[opt.key];
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => togglePermission(opt.key)}
                    className={`text-right p-3 rounded-xl border transition-colors cursor-pointer ${
                      checked
                        ? 'border-teal-700 bg-teal-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-slate-900">
                        {opt.label}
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
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-200">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>الحساب مفعّل ويمكنه الدخول الآن</span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {busy
                ? 'جاري الحفظ...'
                : isEditing
                  ? 'حفظ تعديل الصلاحيات'
                  : 'إضافة وتفعيل المساعد'}
            </button>
          </div>
        </form>
      )}

      {/* Protected Actions Reminder */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3 text-xs text-amber-950">
        <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">صلاحيات تبقى محمية ومحصورة بالمدير الرئيسي فقط:</p>
          <p className="text-amber-900 leading-relaxed">
            لا يمكن لأي مساعد: حذف الطلبات أو الكباتن أو المحلات أو التقييمات · تعديل
            العمولة أو شحن/اقتطاع المحافظ · تعليق أو تعديل بيانات الكباتن · الاطلاع على
            أرقام الهوية الوطنية · تنزيل ملف PDF لبيانات المسجلين · أو إضافة/تعديل فريق
            العمل.
          </p>
        </div>
      </div>

      {/* Staff List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            قائمة المساعدين المضافين ({staffMembers.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            يدخل المساعد بنفس بريد Google المسجل هنا إلى «لوحة الإدارة» فتظهر له الأقسام
            المصرح بها فقط
          </p>
        </div>

        {isLoadingStaff ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-20 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : staffMembers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              لا يوجد مساعدون مضافون حالياً.
            </p>
            <p className="text-xs text-slate-500">
              اضغط على «إضافة مساعد جديد» لمنح شخص صلاحيات مخفضة للعمل معك في الإدارة.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {staffMembers.map((member) => {
              const enabledLabels = PERMISSION_OPTIONS.filter(
                (o) => member.permissions[o.key]
              ).map((o) => o.label);

              return (
                <div
                  key={member.email}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">
                        {member.displayName}
                      </h4>
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded border border-slate-200 bg-slate-100 text-slate-700">
                        {member.roleLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                          member.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-rose-200 bg-rose-50 text-rose-800'
                        }`}
                      >
                        {member.isActive ? 'مفعّل' : 'موقوف'}
                      </span>
                    </div>

                    <p
                      className="text-xs font-mono text-slate-600 truncate"
                      dir="ltr"
                    >
                      {member.email}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {enabledLabels.length > 0 ? (
                        enabledLabels.map((lbl) => (
                          <span
                            key={lbl}
                            className="px-2 py-0.5 text-[11px] font-medium rounded bg-teal-50 text-teal-800 border border-teal-100"
                          >
                            {lbl}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          لا توجد صلاحيات مفعّلة
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggle(member)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                        member.isActive
                          ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      {member.isActive ? (
                        <>
                          <UserX className="w-3.5 h-3.5" />
                          <span>إيقاف مؤقت</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>تفعيل</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEditForm(member)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>

                    {confirmDeleteEmail === member.email ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(member.email)}
                          className="px-2.5 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                        >
                          تأكيد
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEmail(null)}
                          className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteEmail(member.email)}
                        aria-label={`إزالة ${member.displayName}`}
                        className="p-1.5 text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
