import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { CURRENCY_LABEL, STORE_STATUS_META } from '../data/catalog';
import type {
  CaptainWallet,
  CommercialStore,
  Courier,
  CourierPrivateDetails,
  DeliveryOrder,
  RegisteredUserProfile,
} from '../types';

export type ExportCategory = 'couriers' | 'customers' | 'stores';

export interface CourierExportRow {
  id: string;
  name: string;
  phone: string;
  nationalId: string;
  vehicleTypeLabel: string;
  vehicleModel: string;
  plateNumber: string;
  cityArea: string;
  statusLabel: string;
  suspensionReason: string;
  completedDeliveries: number;
  ratingText: string;
  walletBalance: number;
  totalRecharged: number;
  totalCommissionDeducted: number;
}

export interface CustomerExportRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  defaultAddress: string;
  sourceLabel: string;
  ordersCount: number;
  totalSpent: number;
  registeredDate: string;
}

export interface StoreExportRow {
  id: string;
  storeName: string;
  ownerName: string;
  phone: string;
  locationAddress: string;
  statusLabel: string;
  registeredDate: string;
}

export interface RegisteredPeopleDataset {
  couriers: CourierExportRow[];
  customers: CustomerExportRow[];
  stores: StoreExportRow[];
  generatedAtText: string;
  dateStamp: string;
}

interface TableColumn<T> {
  header: string;
  width: string;
  ltr?: boolean;
  align?: 'right' | 'center' | 'left';
  value: (row: T) => string;
}

const VEHICLE_AR_LABEL: Record<string, string> = {
  motorcycle: 'دراجة نارية',
  sedan: 'سيارة صالون',
  van: 'فان بضائع',
};

function escapeHtml(raw: unknown): string {
  const s = String(raw ?? '');
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeCsvCell(raw: unknown): string {
  let s = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replaceAll('"', '""')}"`;
}

function formatDateAr(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

function formatDateTimeAr(date: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function getDateStamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildRegisteredPeopleDataset(params: {
  couriers: Array<Courier & { liveRating: number; liveReviewCount: number }>;
  courierPrivateMap: Record<string, CourierPrivateDetails>;
  walletsMap: Record<string, CaptainWallet>;
  users: RegisteredUserProfile[];
  orders: DeliveryOrder[];
  stores: CommercialStore[];
}): RegisteredPeopleDataset {
  const now = new Date();

  // 1. Couriers / Captains (strictly NO avatarUrl or images)
  const courierRows: CourierExportRow[] = params.couriers.map((c) => {
    const priv = params.courierPrivateMap[c.id];
    const wallet = params.walletsMap[c.id];
    const statusLabel = c.isSuspended
      ? 'معلق'
      : c.isAvailable
        ? 'متاح ونشط'
        : 'غير متاح';

    return {
      id: c.id,
      name: c.name,
      phone: priv?.phone || '—',
      nationalId: priv?.nationalId || '—',
      vehicleTypeLabel: VEHICLE_AR_LABEL[c.vehicleType] || c.vehicleLabel || '—',
      vehicleModel: priv?.vehicleModel || c.vehicleLabel || '—',
      plateNumber: priv?.plateNumber || '—',
      cityArea: c.cityArea || '—',
      statusLabel,
      suspensionReason: c.isSuspended ? c.suspensionReason || 'قرار إداري' : '—',
      completedDeliveries: c.completedDeliveries,
      ratingText: `${c.liveRating.toFixed(1)} (${c.liveReviewCount})`,
      walletBalance: wallet ? wallet.balance : 0,
      totalRecharged: wallet ? wallet.totalRecharged : 0,
      totalCommissionDeducted: wallet ? wallet.totalCommissionDeducted : 0,
    };
  });

  // 2. Customers & Registered Users (merged with order stats; strictly NO photos)
  const orderStatsByUserId = new Map<
    string,
    {
      count: number;
      spent: number;
      latestName: string;
      latestPhone: string;
      latestAddress: string;
      earliestMs: number;
    }
  >();

  for (const ord of params.orders) {
    const key = ord.userId || ord.customerPhone || ord.id;
    const prev = orderStatsByUserId.get(key);
    const amount = ord.status === 'cancelled' ? 0 : ord.priceSar;
    if (!prev) {
      orderStatsByUserId.set(key, {
        count: 1,
        spent: amount,
        latestName: ord.customerName || 'عميل',
        latestPhone: ord.customerPhone || '',
        latestAddress: ord.pickupAddress || '',
        earliestMs: ord.createdAtMs,
      });
    } else {
      prev.count += 1;
      prev.spent += amount;
      if (!prev.latestPhone && ord.customerPhone) prev.latestPhone = ord.customerPhone;
      if (!prev.latestAddress && ord.pickupAddress) prev.latestAddress = ord.pickupAddress;
      if (ord.createdAtMs < prev.earliestMs) prev.earliestMs = ord.createdAtMs;
    }
  }

  const seenUserIds = new Set<string>();
  const customerRows: CustomerExportRow[] = [];

  for (const u of params.users) {
    seenUserIds.add(u.uid);
    const stats = orderStatsByUserId.get(u.uid);
    customerRows.push({
      id: u.uid,
      name: u.displayName || stats?.latestName || 'عميل مرسال',
      email: u.email || '—',
      phone: u.phone || stats?.latestPhone || '—',
      defaultAddress: u.defaultAddress || stats?.latestAddress || '—',
      sourceLabel: 'حساب مسجل',
      ordersCount: stats?.count ?? 0,
      totalSpent: stats?.spent ?? 0,
      registeredDate: formatDateAr(u.createdAtMs),
    });
  }

  // Include customers who appear in orders without a separate /users document
  for (const [key, stats] of orderStatsByUserId.entries()) {
    if (seenUserIds.has(key)) continue;
    customerRows.push({
      id: key,
      name: stats.latestName || 'عميل',
      email: '—',
      phone: stats.latestPhone || '—',
      defaultAddress: stats.latestAddress || '—',
      sourceLabel: 'من الطلبات',
      ordersCount: stats.count,
      totalSpent: stats.spent,
      registeredDate: formatDateAr(stats.earliestMs),
    });
  }

  customerRows.sort((a, b) => b.ordersCount - a.ordersCount);

  // 3. Commercial Store Owners (strictly NO images)
  const storeRows: StoreExportRow[] = params.stores.map((st) => ({
    id: st.id,
    storeName: st.storeName,
    ownerName: st.ownerName,
    phone: st.phone,
    locationAddress: st.locationAddress,
    statusLabel: STORE_STATUS_META[st.status]?.label || st.status,
    registeredDate: formatDateAr(st.createdAtMs),
  }));

  return {
    couriers: courierRows,
    customers: customerRows,
    stores: storeRows,
    generatedAtText: formatDateTimeAr(now),
    dateStamp: getDateStamp(now),
  };
}

const COURIER_COLUMNS: TableColumn<CourierExportRow>[] = [
  { header: '#', width: '4%', align: 'center', ltr: true, value: () => '' },
  { header: 'الاسم الكامل', width: '14%', value: (r) => r.name },
  { header: 'رقم الهاتف', width: '11%', ltr: true, value: (r) => r.phone },
  { header: 'رقم الهوية', width: '11%', ltr: true, value: (r) => r.nationalId },
  { header: 'المركبة والموديل', width: '13%', value: (r) => `${r.vehicleTypeLabel} — ${r.vehicleModel}` },
  { header: 'رقم اللوحة', width: '9%', ltr: true, value: (r) => r.plateNumber },
  { header: 'المنطقة', width: '11%', value: (r) => r.cityArea },
  { header: 'الحالة', width: '9%', align: 'center', value: (r) => r.statusLabel },
  { header: 'التوصيلات / التقييم', width: '9%', align: 'center', ltr: true, value: (r) => `${r.completedDeliveries} | ${r.ratingText}` },
  { header: `المحفظة (${CURRENCY_LABEL})`, width: '9%', align: 'center', ltr: true, value: (r) => String(r.walletBalance) },
];

const CUSTOMER_COLUMNS: TableColumn<CustomerExportRow>[] = [
  { header: '#', width: '4%', align: 'center', ltr: true, value: () => '' },
  { header: 'الاسم الكامل', width: '18%', value: (r) => r.name },
  { header: 'البريد الإلكتروني', width: '22%', ltr: true, value: (r) => r.email },
  { header: 'رقم الهاتف', width: '13%', ltr: true, value: (r) => r.phone },
  { header: 'العنوان / المنطقة', width: '17%', value: (r) => r.defaultAddress },
  { header: 'المصدر', width: '9%', align: 'center', value: (r) => r.sourceLabel },
  { header: 'الطلبات', width: '7%', align: 'center', ltr: true, value: (r) => String(r.ordersCount) },
  { header: 'تاريخ التسجيل', width: '10%', align: 'center', ltr: true, value: (r) => r.registeredDate },
];

const STORE_COLUMNS: TableColumn<StoreExportRow>[] = [
  { header: '#', width: '5%', align: 'center', ltr: true, value: () => '' },
  { header: 'اسم المحل التجاري', width: '22%', value: (r) => r.storeName },
  { header: 'اسم المالك', width: '18%', value: (r) => r.ownerName },
  { header: 'رقم الهاتف', width: '14%', ltr: true, value: (r) => r.phone },
  { header: 'الموقع في نواكشوط', width: '22%', value: (r) => r.locationAddress },
  { header: 'حالة الاعتماد', width: '10%', align: 'center', value: (r) => r.statusLabel },
  { header: 'التاريخ', width: '9%', align: 'center', ltr: true, value: (r) => r.registeredDate },
];

interface SectionPageSpec {
  category: ExportCategory;
  title: string;
  subtitle: string;
  totalCount: number;
  isFirstOfSection: boolean;
  startIndex: number;
  headersHtml: string;
  rowsHtml: string;
  summaryBadges?: Array<{ label: string; value: string }>;
}

function renderTablePage<T>(
  rows: T[],
  columns: TableColumn<T>[],
  startIndex: number
): { headersHtml: string; rowsHtml: string } {
  const headersHtml = columns
    .map(
      (col) =>
        `<th style="width:${col.width}; text-align:${col.align || 'right'}; padding:8px 7px; font-size:10.5px; font-weight:700; color:#ffffff; background-color:#0f172a; border:1px solid #0f172a; letter-spacing:0;">${escapeHtml(col.header)}</th>`
    )
    .join('');

  const rowsHtml =
    rows.length === 0
      ? `<tr><td colspan="${columns.length}" style="text-align:center; padding:24px; color:#64748b; font-size:12px; border:1px solid #cbd5e1;">لا توجد سجلات في هذه الفئة حالياً.</td></tr>`
      : rows
          .map((row, idx) => {
            const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
            const cells = columns
              .map((col, colIdx) => {
                const rawVal = colIdx === 0 ? String(startIndex + idx + 1) : col.value(row);
                const escaped = escapeHtml(rawVal);
                const inner = col.ltr
                  ? `<span dir="ltr" style="display:inline-block; unicode-bidi:isolate;">${escaped}</span>`
                  : escaped;
                return `<td style="text-align:${col.align || 'right'}; padding:7px 7px; font-size:10px; color:#0f172a; background-color:${bg}; border:1px solid #cbd5e1; vertical-align:middle; word-break:break-word; letter-spacing:0;">${inner}</td>`;
              })
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('');

  return { headersHtml, rowsHtml };
}

function buildPaginatedSectionSpecs(
  dataset: RegisteredPeopleDataset,
  categories: ExportCategory[]
): SectionPageSpec[] {
  const specs: SectionPageSpec[] = [];
  const FIRST_PAGE_ROWS = 11;
  const NEXT_PAGE_ROWS = 15;

  const pushCategory = <T,>(
    category: ExportCategory,
    title: string,
    subtitle: string,
    rows: T[],
    columns: TableColumn<T>[],
    summaryBadges: Array<{ label: string; value: string }>
  ) => {
    if (rows.length === 0) {
      const { headersHtml, rowsHtml } = renderTablePage([], columns, 0);
      specs.push({
        category,
        title,
        subtitle,
        totalCount: 0,
        isFirstOfSection: true,
        startIndex: 0,
        headersHtml,
        rowsHtml,
        summaryBadges,
      });
      return;
    }

    let cursor = 0;
    let isFirst = true;
    while (cursor < rows.length) {
      const pageSize = isFirst ? FIRST_PAGE_ROWS : NEXT_PAGE_ROWS;
      const chunk = rows.slice(cursor, cursor + pageSize);
      const { headersHtml, rowsHtml } = renderTablePage(chunk, columns, cursor);
      specs.push({
        category,
        title,
        subtitle,
        totalCount: rows.length,
        isFirstOfSection: isFirst,
        startIndex: cursor,
        headersHtml,
        rowsHtml,
        summaryBadges: isFirst ? summaryBadges : undefined,
      });
      cursor += chunk.length;
      isFirst = false;
    }
  };

  if (categories.includes('couriers')) {
    const activeCount = dataset.couriers.filter((c) => c.statusLabel === 'متاح ونشط').length;
    const suspendedCount = dataset.couriers.filter((c) => c.statusLabel === 'معلق').length;
    pushCategory(
      'couriers',
      'سجل الكباتن والمناديب (بدون صور)',
      'بيانات الهوية والتواصل والمركبات وحالة الحساب والمحفظة المالية',
      dataset.couriers,
      COURIER_COLUMNS,
      [
        { label: 'إجمالي الكباتن', value: String(dataset.couriers.length) },
        { label: 'متاحون ونشطون', value: String(activeCount) },
        { label: 'معلقون إدارياً', value: String(suspendedCount) },
      ]
    );
  }

  if (categories.includes('customers')) {
    const accountCount = dataset.customers.filter((c) => c.sourceLabel === 'حساب مسجل').length;
    const ordersTotal = dataset.customers.reduce((sum, c) => sum + c.ordersCount, 0);
    pushCategory(
      'customers',
      'سجل العملاء والأشخاص المسجلين (بدون صور)',
      'بيانات الحسابات المسجلة والعملاء المرتبطين بالطلبات في نواكشوط',
      dataset.customers,
      CUSTOMER_COLUMNS,
      [
        { label: 'إجمالي الأشخاص', value: String(dataset.customers.length) },
        { label: 'حسابات موثقة', value: String(accountCount) },
        { label: 'إجمالي الطلبات', value: String(ordersTotal) },
      ]
    );
  }

  if (categories.includes('stores')) {
    const activeStores = dataset.stores.filter((s) => s.statusLabel === 'معتمد ومفعل').length;
    pushCategory(
      'stores',
      'سجل أصحاب المحلات التجارية (بدون صور)',
      'بيانات المحلات التجارية وأسماء الملاك وأرقام التواصل والمواقع',
      dataset.stores,
      STORE_COLUMNS,
      [
        { label: 'إجمالي المحلات', value: String(dataset.stores.length) },
        { label: 'محلات معتمدة', value: String(activeStores) },
      ]
    );
  }

  return specs;
}

function buildPageHtml(
  spec: SectionPageSpec,
  pageNumber: number,
  totalPages: number,
  generatedAtText: string
): string {
  const badgesHtml = spec.summaryBadges
    ? `<div style="display:flex; gap:10px; margin-bottom:12px;">${spec.summaryBadges
        .map(
          (b) =>
            `<div style="flex:1; background-color:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; padding:8px 12px; display:flex; align-items:center; justify-content:space-between;">
              <span style="font-size:10.5px; color:#475569; font-weight:600; letter-spacing:0;">${escapeHtml(b.label)}</span>
              <span dir="ltr" style="font-size:14px; color:#0f766e; font-weight:700; unicode-bidi:isolate;">${escapeHtml(b.value)}</span>
            </div>`
        )
        .join('')}</div>`
    : '';

  return `
    <div id="pdf-page" style="width:1122px; height:794px; background-color:#ffffff; padding:26px 32px 22px 32px; box-sizing:border-box; display:flex; flex-direction:column; justify-content:space-between; direction:rtl; font-family:'IBM Plex Sans Arabic','Noto Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif; color:#0f172a; letter-spacing:0;">
      <div>
        <div style="display:flex; align-items:flex-start; justify-content:space-between; border-bottom:2px solid #0f766e; padding-bottom:10px; margin-bottom:14px;">
          <div>
            <div style="font-size:10px; font-weight:700; color:#0f766e; margin-bottom:3px; letter-spacing:0;">مرسال / cargo — نواكشوط · ملف إداري بدون صور</div>
            <div style="font-size:18px; font-weight:700; color:#0f172a; margin-bottom:2px; letter-spacing:0;">${escapeHtml(spec.title)}${spec.isFirstOfSection ? '' : ' (تابع)'}</div>
            <div style="font-size:10.5px; color:#475569; letter-spacing:0;">${escapeHtml(spec.subtitle)}</div>
          </div>
          <div style="text-align:left; font-size:10px; color:#475569; line-height:1.7;">
            <div>تاريخ التصدير: <span dir="ltr" style="unicode-bidi:isolate; font-weight:600; color:#0f172a;">${escapeHtml(generatedAtText)}</span></div>
            <div>إجمالي السجلات: <span dir="ltr" style="unicode-bidi:isolate; font-weight:700; color:#0f766e;">${spec.totalCount}</span></div>
          </div>
        </div>

        ${badgesHtml}

        <table style="width:100%; border-collapse:collapse; table-layout:fixed; direction:rtl;">
          <thead>
            <tr>${spec.headersHtml}</tr>
          </thead>
          <tbody>
            ${spec.rowsHtml}
          </tbody>
        </table>
      </div>

      <div style="border-top:1px solid #cbd5e1; padding-top:8px; display:flex; align-items:center; justify-content:space-between; font-size:9.5px; color:#64748b; letter-spacing:0;">
        <span>تقرير سري مخصص للإدارة فقط — لا يحتوي على أي صور شخصية</span>
        <span>صفحة <strong style="color:#0f172a;">${pageNumber}</strong> من <strong style="color:#0f172a;">${totalPages}</strong></span>
      </div>
    </div>
  `;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

async function waitForIframeFonts(iframeDoc: Document): Promise<void> {
  if (!('fonts' in iframeDoc)) return;
  try {
    await Promise.race([
      iframeDoc.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
    ]);
  } catch {
    // Proceed with fallback system Arabic fonts.
  }
}

export async function downloadRegisteredPeoplePdf(params: {
  dataset: RegisteredPeopleDataset;
  categories: ExportCategory[];
  filename: string;
  onProgress?: (current: number, total: number) => void;
}): Promise<void> {
  const specs = buildPaginatedSectionSpecs(params.dataset, params.categories);
  if (specs.length === 0) {
    throw new Error('يرجى اختيار فئة واحدة على الأقل للتصدير.');
  }

  // Create an isolated same-origin iframe with pure hex CSS so Tailwind v4 oklch() colors never break html2canvas.
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '1122px';
  iframe.style.height = '794px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument;
    if (!iframeDoc) {
      throw new Error('تعذر تهيئة مساحة إنشاء ملف PDF.');
    }

    iframeDoc.open();
    iframeDoc.write(`<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet" />
    <style>
      html, body { margin: 0; padding: 0; background: #ffffff; width: 1122px; height: 794px; overflow: hidden; direction: rtl; font-family: 'IBM Plex Sans Arabic','Noto Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif; }
      * { box-sizing: border-box; letter-spacing: 0; }
    </style>
  </head>
  <body></body>
</html>`);
    iframeDoc.close();

    await waitForIframeFonts(iframeDoc);

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const totalPages = specs.length;
    for (let i = 0; i < totalPages; i++) {
      params.onProgress?.(i + 1, totalPages);
      iframeDoc.body.innerHTML = buildPageHtml(
        specs[i],
        i + 1,
        totalPages,
        params.dataset.generatedAtText
      );

      // Allow layout & font metrics to settle inside the iframe before capture.
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

      const pageEl = iframeDoc.getElementById('pdf-page');
      if (!pageEl) {
        throw new Error('تعذر تجهيز صفحة التقرير.');
      }

      const canvas = await html2canvas(pageEl, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        allowTaint: false,
        logging: false,
        width: 1122,
        height: 794,
        windowWidth: 1122,
        windowHeight: 794,
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      if (i > 0) {
        pdf.addPage('a4', 'landscape');
      }
      pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
    }

    const blob = pdf.output('blob');
    triggerBlobDownload(blob, params.filename);
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

export function downloadRegisteredPeopleCsv(params: {
  dataset: RegisteredPeopleDataset;
  categories: ExportCategory[];
  filename: string;
}): void {
  const lines: string[] = [];

  if (params.categories.includes('couriers')) {
    lines.push(escapeCsvCell('الكباتن والمناديب (بدون صور)'));
    lines.push(
      [
        'م',
        'الاسم الكامل',
        'رقم الهاتف',
        'رقم الهوية الوطنية',
        'نوع المركبة',
        'موديل المركبة',
        'رقم اللوحة',
        'المنطقة',
        'الحالة',
        'سبب التعليق',
        'التوصيلات المكتملة',
        'التقييم',
        `رصيد المحفظة (${CURRENCY_LABEL})`,
        `إجمالي الشحن (${CURRENCY_LABEL})`,
        `إجمالي العمولات (${CURRENCY_LABEL})`,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    params.dataset.couriers.forEach((r, idx) => {
      lines.push(
        [
          idx + 1,
          r.name,
          r.phone,
          r.nationalId,
          r.vehicleTypeLabel,
          r.vehicleModel,
          r.plateNumber,
          r.cityArea,
          r.statusLabel,
          r.suspensionReason,
          r.completedDeliveries,
          r.ratingText,
          r.walletBalance,
          r.totalRecharged,
          r.totalCommissionDeducted,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });
    lines.push('');
  }

  if (params.categories.includes('customers')) {
    lines.push(escapeCsvCell('العملاء والأشخاص المسجلون (بدون صور)'));
    lines.push(
      [
        'م',
        'الاسم الكامل',
        'البريد الإلكتروني',
        'رقم الهاتف',
        'العنوان الافتراضي',
        'المصدر',
        'عدد الطلبات',
        `إجمالي الإنفاق (${CURRENCY_LABEL})`,
        'تاريخ التسجيل',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    params.dataset.customers.forEach((r, idx) => {
      lines.push(
        [
          idx + 1,
          r.name,
          r.email,
          r.phone,
          r.defaultAddress,
          r.sourceLabel,
          r.ordersCount,
          r.totalSpent,
          r.registeredDate,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });
    lines.push('');
  }

  if (params.categories.includes('stores')) {
    lines.push(escapeCsvCell('أصحاب المحلات التجارية (بدون صور)'));
    lines.push(
      [
        'م',
        'اسم المحل التجاري',
        'اسم المالك',
        'رقم الهاتف',
        'الموقع في نواكشوط',
        'حالة الاعتماد',
        'تاريخ التسجيل',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    params.dataset.stores.forEach((r, idx) => {
      lines.push(
        [
          idx + 1,
          r.storeName,
          r.ownerName,
          r.phone,
          r.locationAddress,
          r.statusLabel,
          r.registeredDate,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });
  }

  // Add UTF-8 BOM so Microsoft Excel opens Arabic RTL columns accurately.
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, params.filename);
}
