import {
  NOUAKCHOTT_CENTER,
  calculateDeliveryQuote,
} from '../data/catalog';
import type {
  CityLocation,
  CommercialStore,
  Courier,
  DeliveryOrder,
  PaymentMethod,
  ServiceType,
  VehicleType,
} from '../types';

export type CourierWithLive = Courier & {
  liveRating: number;
  liveReviewCount: number;
};

export type PotentialTripKind =
  | 'pending_order'
  | 'store_dispatch'
  | 'district_route';

export interface PotentialTripCandidate {
  id: string;
  kind: PotentialTripKind;
  title: string;
  subtitle: string;
  customerName: string;
  customerPhone: string;
  serviceType: ServiceType;
  vehicleType: VehicleType;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  distanceKm: number;
  estimatedMinutes: number;
  priceSar: number;
  expectedCommissionSar: number;
  paymentMethod: PaymentMethod;
  packageNotes: string;
  nearestCourier: {
    courier: CourierWithLive;
    distanceToPickupKm: number;
  } | null;
  order?: DeliveryOrder;
  store?: CommercialStore;
  rejectedCount: number;
  priorityScore: number;
}

const NOUAKCHOTT_ZONE_HUBS: CityLocation[] = [
  {
    id: 'hub_tevragh_zeina',
    name: 'نواكشوط — تفرغ زينة',
    district: 'تفرغ زينة',
    lat: 18.096,
    lng: -15.989,
  },
  {
    id: 'hub_ksar',
    name: 'نواكشوط — لكصر',
    district: 'لكصر',
    lat: 18.095,
    lng: -15.951,
  },
  {
    id: 'hub_center',
    name: 'نواكشوط — وسط المدينة وسوق العاصمة',
    district: 'وسط المدينة',
    lat: NOUAKCHOTT_CENTER.lat,
    lng: NOUAKCHOTT_CENTER.lng,
  },
  {
    id: 'hub_arafat',
    name: 'نواكشوط — عرفات',
    district: 'عرفات',
    lat: 18.043,
    lng: -15.948,
  },
  {
    id: 'hub_tiyaret',
    name: 'نواكشوط — تيارت',
    district: 'تيارت',
    lat: 18.112,
    lng: -15.933,
  },
  {
    id: 'hub_el_mina',
    name: 'نواكشوط — الميناء والسبخة',
    district: 'الميناء والسبخة',
    lat: 18.057,
    lng: -15.986,
  },
];

export function computeDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c * 10) / 10;
}

export function findNearestEligibleCourier(
  pickup: { lat: number; lng: number },
  vehicleType: VehicleType,
  couriers: CourierWithLive[],
  excludedIds: string[] = []
): { courier: CourierWithLive; distanceToPickupKm: number } | null {
  const excluded = new Set(excludedIds);
  const eligible = couriers.filter(
    (c) => !c.isSuspended && c.isAvailable && !excluded.has(c.id)
  );
  if (eligible.length === 0) return null;

  const ranked = eligible
    .map((courier) => {
      const dist = computeDistanceKm(pickup, {
        lat: courier.currentLat,
        lng: courier.currentLng,
      });
      const vehiclePenalty = courier.vehicleType === vehicleType ? 0 : 1.5;
      return {
        courier,
        distanceToPickupKm: dist,
        score: dist + vehiclePenalty,
      };
    })
    .sort((a, b) => a.score - b.score);

  const best = ranked[0];
  return best
    ? {
        courier: best.courier,
        distanceToPickupKm: best.distanceToPickupKm,
      }
    : null;
}

function estimateCommission(priceSar: number, commissionRatePercent: number): number {
  if (commissionRatePercent <= 0 || priceSar <= 0) return 0;
  return Math.max(1, Math.round((priceSar * commissionRatePercent) / 100));
}

export function buildPotentialTrips(params: {
  orders: DeliveryOrder[];
  couriers: CourierWithLive[];
  stores: CommercialStore[];
  places: CityLocation[];
  commissionRatePercent: number;
}): PotentialTripCandidate[] {
  const { orders, couriers, stores, places, commissionRatePercent } = params;
  const results: PotentialTripCandidate[] = [];

  // 1. Live Pending Orders awaiting captain dispatch or acceptance
  const pendingOrders = orders.filter((o) => o.status === 'pending');
  pendingOrders.forEach((ord) => {
    const rejectedCount = ord.rejectedCourierIds?.length ?? 0;
    const isUnassigned =
      !ord.courierId || ord.courierId === 'unassigned';
    const quote = calculateDeliveryQuote(
      { lat: ord.pickupLat, lng: ord.pickupLng },
      { lat: ord.dropoffLat, lng: ord.dropoffLng },
      ord.serviceType,
      ord.vehicleType
    );
    const nearestCourier = findNearestEligibleCourier(
      { lat: ord.pickupLat, lng: ord.pickupLng },
      ord.vehicleType,
      couriers,
      ord.rejectedCourierIds ?? []
    );

    const subtitle = rejectedCount > 0
      ? `مرفوض من ${rejectedCount} كباتن — بحاجة لتوجيه سريع`
      : isUnassigned
        ? 'طلب مفتوح بانتظار قبول أقرب كابتن'
        : `بانتظار استجابة الكابتن (${ord.courierName})`;

    results.push({
      id: `pending_${ord.id}`,
      kind: 'pending_order',
      title: `طلب معلق ${ord.trackingCode}`,
      subtitle,
      customerName: ord.customerName,
      customerPhone: ord.customerPhone,
      serviceType: ord.serviceType,
      vehicleType: ord.vehicleType,
      pickupAddress: ord.pickupAddress,
      pickupLat: ord.pickupLat,
      pickupLng: ord.pickupLng,
      dropoffAddress: ord.dropoffAddress,
      dropoffLat: ord.dropoffLat,
      dropoffLng: ord.dropoffLng,
      distanceKm: quote.distanceKm,
      estimatedMinutes: ord.estimatedMinutes || quote.estimatedMinutes,
      priceSar: ord.priceSar,
      expectedCommissionSar: estimateCommission(
        ord.priceSar,
        commissionRatePercent
      ),
      paymentMethod: ord.paymentMethod,
      packageNotes: ord.packageNotes,
      nearestCourier,
      order: ord,
      rejectedCount,
      priorityScore: isUnassigned || rejectedCount > 0 ? 100 : 90,
    });
  });

  // Merge Google Places districts with fallback Nouakchott zone hubs
  const destinationPool: CityLocation[] =
    places.length >= 3
      ? places.map((p) => ({
          id: p.id,
          name: p.name,
          district: p.district,
          lat: p.lat,
          lng: p.lng,
        }))
      : NOUAKCHOTT_ZONE_HUBS;

  // 2. Candidate Dispatches from Registered Commercial Stores (active / pending)
  const eligibleStores = stores.filter((s) => s.status !== 'inactive');
  eligibleStores.slice(0, 6).forEach((store, idx) => {
    const dest =
      destinationPool.find(
        (d) =>
          computeDistanceKm(
            { lat: store.lat, lng: store.lng },
            { lat: d.lat, lng: d.lng }
          ) >= 1.5
      ) ?? destinationPool[idx % destinationPool.length];

    if (!dest) return;

    const serviceType: ServiceType = 'errands';
    const vehicleType: VehicleType = 'motorcycle';
    const quote = calculateDeliveryQuote(
      { lat: store.lat, lng: store.lng },
      { lat: dest.lat, lng: dest.lng },
      serviceType,
      vehicleType
    );
    const nearestCourier = findNearestEligibleCourier(
      { lat: store.lat, lng: store.lng },
      vehicleType,
      couriers
    );

    results.push({
      id: `store_${store.id}`,
      kind: 'store_dispatch',
      title: `مشوار متجر: ${store.storeName}`,
      subtitle: `متجر مسجل (${store.ownerName}) ← ${dest.district}`,
      customerName: store.storeName,
      customerPhone: store.phone,
      serviceType,
      vehicleType,
      pickupAddress: `${store.storeName} — ${store.locationAddress}`,
      pickupLat: store.lat,
      pickupLng: store.lng,
      dropoffAddress: dest.name,
      dropoffLat: dest.lat,
      dropoffLng: dest.lng,
      distanceKm: quote.distanceKm,
      estimatedMinutes: quote.estimatedMinutes,
      priceSar: quote.priceSar,
      expectedCommissionSar: estimateCommission(
        quote.priceSar,
        commissionRatePercent
      ),
      paymentMethod: 'cod',
      packageNotes: `طلب توصيل محتمل من متجر ${store.storeName}`,
      nearestCourier,
      store,
      rejectedCount: 0,
      priorityScore: store.status === 'active' ? 75 : 65,
    });
  });

  // 3. Potential High-Demand Nouakchott Routes matched to active fleet zones
  const routeTemplates: Array<{
    id: string;
    from: CityLocation;
    to: CityLocation;
    serviceType: ServiceType;
    vehicleType: VehicleType;
    label: string;
    notes: string;
  }> = [
    {
      id: 'route_center_tz',
      from: destinationPool[0] ?? NOUAKCHOTT_ZONE_HUBS[2],
      to: destinationPool[1] ?? NOUAKCHOTT_ZONE_HUBS[0],
      serviceType: 'express',
      vehicleType: 'motorcycle',
      label: 'مشوار طرد سريع بين الأحياء النشطة',
      notes: 'طلب توصيل طرد عاجل ضمن نطاق نواكشوط الرئيسي',
    },
    {
      id: 'route_ksar_arafat',
      from: NOUAKCHOTT_ZONE_HUBS[1],
      to: NOUAKCHOTT_ZONE_HUBS[3],
      serviceType: 'documents',
      vehicleType: 'sedan',
      label: 'نقل مستندات رسمية ومغلفات',
      notes: 'مسار متكرر بين لكصر وعرفات — مناسب لسيارة خاصة',
    },
    {
      id: 'route_mina_tiyaret',
      from: NOUAKCHOTT_ZONE_HUBS[5],
      to: NOUAKCHOTT_ZONE_HUBS[4],
      serviceType: 'cold',
      vehicleType: 'van',
      label: 'شحنة مبردة وتوزيع تجاري',
      notes: 'خط إمداد من الميناء والسبخة باتجاه تيارت',
    },
  ];

  routeTemplates.forEach((tpl, idx) => {
    const distBetween = computeDistanceKm(tpl.from, tpl.to);
    const toPoint =
      distBetween >= 1.2
        ? tpl.to
        : NOUAKCHOTT_ZONE_HUBS[(idx + 3) % NOUAKCHOTT_ZONE_HUBS.length];

    const quote = calculateDeliveryQuote(
      { lat: tpl.from.lat, lng: tpl.from.lng },
      { lat: toPoint.lat, lng: toPoint.lng },
      tpl.serviceType,
      tpl.vehicleType
    );
    const nearestCourier = findNearestEligibleCourier(
      { lat: tpl.from.lat, lng: tpl.from.lng },
      tpl.vehicleType,
      couriers
    );

    results.push({
      id: `route_${tpl.id}`,
      kind: 'district_route',
      title: `${tpl.from.district} ← ${toPoint.district}`,
      subtitle: tpl.label,
      customerName: `عميل ${tpl.from.district}`,
      customerPhone: '22123456',
      serviceType: tpl.serviceType,
      vehicleType: tpl.vehicleType,
      pickupAddress: tpl.from.name,
      pickupLat: tpl.from.lat,
      pickupLng: tpl.from.lng,
      dropoffAddress: toPoint.name,
      dropoffLat: toPoint.lat,
      dropoffLng: toPoint.lng,
      distanceKm: quote.distanceKm,
      estimatedMinutes: quote.estimatedMinutes,
      priceSar: quote.priceSar,
      expectedCommissionSar: estimateCommission(
        quote.priceSar,
        commissionRatePercent
      ),
      paymentMethod: 'cod',
      packageNotes: tpl.notes,
      nearestCourier,
      rejectedCount: 0,
      priorityScore: 50 - idx,
    });
  });

  return results.sort((a, b) => b.priorityScore - a.priorityScore);
}
