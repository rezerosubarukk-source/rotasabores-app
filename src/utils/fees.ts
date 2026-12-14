import type { FeeBreakdown, OrderStage } from '../types/marketplace';

export const PLATFORM_DELIVERY_FEE_RATE = 0.1; // 10% sobre o valor da entrega
export const DEVIATION_RATE_PER_KM = 1.8; // R$ 1,80 por km de desvio na retirada
export const CLIENT_DELIVERY_RATE_PER_KM = 1.8; // R$ 1,80 por km até a casa do cliente
export const MIN_DRIVER_TIP_BRL = 15.0; // Gorjeta / ganho mínimo garantido de R$ 15,00
export const MAX_HIGHWAY_DEVIATION_KM = 15.0; // Limite máximo fora da rodovia principal

export interface CalculateFeesInput {
  foodTotal: number;
  baseFuelHelp: number;
  pickupDeviationKm: number;
  deliveryDistanceKm: number;
  driverTip: number;
}

export function calculateTransparentFees(
  input: CalculateFeesInput
): FeeBreakdown {
  const safeFood = Math.max(
    0,
    Number.isFinite(input.foodTotal) ? input.foodTotal : 0
  );
  const safeBaseFuel = Math.max(
    0,
    Number.isFinite(input.baseFuelHelp) ? input.baseFuelHelp : 0
  );
  const safePickupKm = Math.max(
    0,
    Number.isFinite(input.pickupDeviationKm) ? input.pickupDeviationKm : 0
  );
  const safeDeliveryKm = Math.max(
    0,
    Number.isFinite(input.deliveryDistanceKm) ? input.deliveryDistanceKm : 0
  );

  const pickupDeviationFee = Number(
    (safePickupKm * DEVIATION_RATE_PER_KM).toFixed(2)
  );
  const deliveryDistanceFee = Number(
    (safeDeliveryKm * CLIENT_DELIVERY_RATE_PER_KM).toFixed(2)
  );
  const fuelHelpTotal = Number(
    (safeBaseFuel + pickupDeviationFee + deliveryDistanceFee).toFixed(2)
  );

  const rawTip = Number.isFinite(input.driverTip)
    ? input.driverTip
    : MIN_DRIVER_TIP_BRL;
  const driverTip = Number(Math.max(MIN_DRIVER_TIP_BRL, rawTip).toFixed(2));

  const driverPayout = Number((fuelHelpTotal + driverTip).toFixed(2));
  const platformFee = Number(
    (driverPayout * PLATFORM_DELIVERY_FEE_RATE).toFixed(2)
  );
  const buyerTotal = Number((safeFood + driverPayout + platformFee).toFixed(2));
  const driverNetEarnings = driverPayout;
  const totalDeviationKm = Number((safePickupKm + safeDeliveryKm).toFixed(1));
  const exceedsDeviationLimit = totalDeviationKm > MAX_HIGHWAY_DEVIATION_KM;

  return {
    foodTotal: Number(safeFood.toFixed(2)),
    baseFuelHelp: Number(safeBaseFuel.toFixed(2)),
    pickupDeviationKm: Number(safePickupKm.toFixed(1)),
    pickupDeviationFee,
    deliveryDistanceKm: Number(safeDeliveryKm.toFixed(1)),
    deliveryDistanceFee,
    fuelHelpTotal,
    driverTip,
    driverPayout,
    platformFee,
    buyerTotal,
    driverNetEarnings,
    totalDeviationKm,
    exceedsDeviationLimit,
  };
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function generateFourDigitPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function getStageStepIndex(stage: OrderStage): number {
  switch (stage) {
    case 'pending_driver':
      return -1;
    case 'accepted':
      return 0;
    case 'picked_up':
      return 1;
    case 'on_highway':
      return 2;
    case 'arriving':
    case 'delivered':
      return 3;
    default:
      return 0;
  }
}

export const ORDER_PROGRESS_STEPS: Array<{
  id: 'accepted' | 'picked_up' | 'on_highway' | 'arriving';
  label: string;
  shortDescription: string;
}> = [
  {
    id: 'accepted',
    label: 'Pedido Aceito',
    shortDescription: 'Viajante confirmou a coleta na rota',
  },
  {
    id: 'picked_up',
    label: 'Retirado no Local',
    shortDescription: 'Pedido embalado e acondicionado no carro',
  },
  {
    id: 'on_highway',
    label: 'Na Estrada (Em trânsito)',
    shortDescription: 'Seguindo pela rodovia com GPS ativo',
  },
  {
    id: 'arriving',
    label: 'Chegando no Destino',
    shortDescription: 'Prepare o código de 4 dígitos para entrega',
  },
];
