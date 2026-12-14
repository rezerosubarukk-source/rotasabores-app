import React from 'react';
import {
  AlertTriangle,
  Fuel,
  HeartHandshake,
  Info,
  Receipt,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { FeeBreakdown } from '../types/marketplace';
import {
  CLIENT_DELIVERY_RATE_PER_KM,
  DEVIATION_RATE_PER_KM,
  MAX_HIGHWAY_DEVIATION_KM,
  MIN_DRIVER_TIP_BRL,
  formatBRL,
} from '../utils/fees';

interface FeeCalculatorCardProps {
  fees: FeeBreakdown;
  pickupDeviationKm: number;
  onChangePickupDeviationKm?: (km: number) => void;
  deliveryDistanceKm: number;
  onChangeDeliveryDistanceKm?: (km: number) => void;
  driverTip: number;
  onChangeDriverTip?: (tip: number) => void;
  editableFoodEstimate?: number;
  onChangeEditableFoodEstimate?: (nextValue: number) => void;
  showSliders?: boolean;
  driverName?: string;
}

export const FeeCalculatorCard: React.FC<FeeCalculatorCardProps> = ({
  fees,
  pickupDeviationKm,
  onChangePickupDeviationKm,
  deliveryDistanceKm,
  onChangeDeliveryDistanceKm,
  driverTip,
  onChangeDriverTip,
  editableFoodEstimate,
  onChangeEditableFoodEstimate,
  showSliders = true,
  driverName,
}) => {
  const safeTipValue = Math.max(MIN_DRIVER_TIP_BRL, driverTip);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-rose-600 dark:text-emerald-400" />
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-slate-100">
            Resumo Financeiro Transparente
          </h3>
        </div>
        <span className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
          Mín. R$ 15,00
        </span>
      </div>

      {showSliders && (
        <div className="space-y-3 pt-1">
          {onChangeEditableFoodEstimate !== undefined &&
            editableFoodEstimate !== undefined && (
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label
                    htmlFor="food-estimate-range"
                    className="text-zinc-600 dark:text-slate-300 font-medium"
                  >
                    Estimativa adicional / personalizada
                  </label>
                  <span className="font-mono-tabular font-semibold text-zinc-900 dark:text-slate-100">
                    {formatBRL(editableFoodEstimate)}
                  </span>
                </div>
                <input
                  id="food-estimate-range"
                  type="range"
                  min={0}
                  max={200}
                  step={2}
                  value={editableFoodEstimate}
                  onChange={(e) =>
                    onChangeEditableFoodEstimate(Number(e.target.value))
                  }
                  className="w-full h-1.5 bg-zinc-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-rose-600"
                />
              </div>
            )}

          {onChangePickupDeviationKm && (
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label
                  htmlFor="pickup-deviation-range"
                  className="text-zinc-600 dark:text-slate-300 font-medium"
                >
                  Desvio da loja fora da rodovia ({formatBRL(DEVIATION_RATE_PER_KM)}/km)
                </label>
                <span className="font-mono-tabular font-semibold text-zinc-900 dark:text-slate-100">
                  {pickupDeviationKm.toFixed(1).replace('.', ',')} km (+
                  {formatBRL(fees.pickupDeviationFee)})
                </span>
              </div>
              <input
                id="pickup-deviation-range"
                type="range"
                min={0}
                max={20}
                step={0.5}
                value={pickupDeviationKm}
                onChange={(e) =>
                  onChangePickupDeviationKm(Number(e.target.value))
                }
                className="w-full h-1.5 bg-zinc-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-rose-600"
              />
            </div>
          )}

          {onChangeDeliveryDistanceKm && (
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label
                  htmlFor="delivery-distance-range"
                  className="text-zinc-600 dark:text-slate-300 font-medium"
                >
                  Distância até sua casa na cidade ({formatBRL(CLIENT_DELIVERY_RATE_PER_KM)}/km)
                </label>
                <span className="font-mono-tabular font-semibold text-zinc-900 dark:text-slate-100">
                  {deliveryDistanceKm.toFixed(1).replace('.', ',')} km (+
                  {formatBRL(fees.deliveryDistanceFee)})
                </span>
              </div>
              <input
                id="delivery-distance-range"
                type="range"
                min={0}
                max={20}
                step={0.5}
                value={deliveryDistanceKm}
                onChange={(e) =>
                  onChangeDeliveryDistanceKm(Number(e.target.value))
                }
                className="w-full h-1.5 bg-zinc-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-rose-600"
              />
            </div>
          )}

          {onChangeDriverTip && (
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label
                  htmlFor="driver-tip-range"
                  className="text-zinc-600 dark:text-slate-300 font-medium"
                >
                  Gorjeta do entregador (mín. {formatBRL(MIN_DRIVER_TIP_BRL)})
                </label>
                <span className="font-mono-tabular font-semibold text-zinc-900 dark:text-slate-100">
                  {formatBRL(safeTipValue)}
                </span>
              </div>
              <input
                id="driver-tip-range"
                type="range"
                min={MIN_DRIVER_TIP_BRL}
                max={60}
                step={1}
                value={safeTipValue}
                onChange={(e) =>
                  onChangeDriverTip(
                    Math.max(MIN_DRIVER_TIP_BRL, Number(e.target.value))
                  )
                }
                className="w-full h-1.5 bg-zinc-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-rose-600"
              />
            </div>
          )}
        </div>
      )}

      {fees.exceedsDeviationLimit && (
        <div
          className="rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-3 py-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200"
          role="alert"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              Fora da rota ({fees.totalDeviationKm.toFixed(1).replace('.', ',')} km de desvio total)
            </p>
            <p className="text-[11px] leading-snug mt-0.5">
              O limite máximo para combinação automática com viajantes é de {MAX_HIGHWAY_DEVIATION_KM} km fora da rodovia principal. Reduza os km ou combine em uma rota mais próxima.
            </p>
          </div>
        </div>
      )}

      {/* 4 Required Financial Breakdown Items */}
      <div className="border-t border-zinc-200 dark:border-slate-800 pt-3 space-y-2.5 text-sm">
        <div className="flex items-center justify-between gap-4">
          <span className="text-zinc-600 dark:text-slate-300">
            1. Valor do produto/comida
          </span>
          <span className="font-mono-tabular font-medium text-zinc-900 dark:text-slate-100 shrink-0">
            {formatBRL(fees.foodTotal)}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-4">
            <span className="text-zinc-600 dark:text-slate-300 flex items-center gap-1.5">
              <Fuel className="w-3.5 h-3.5 text-zinc-400 dark:text-slate-500 shrink-0" />
              <span>2. Ajuda de combustível</span>
            </span>
            <span className="font-mono-tabular font-medium text-zinc-900 dark:text-slate-100 shrink-0">
              {formatBRL(fees.fuelHelpTotal)}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-slate-400 pl-5 font-mono-tabular">
            Base {formatBRL(fees.baseFuelHelp)} + retirada{' '}
            {fees.pickupDeviationKm.toFixed(1).replace('.', ',')} km (
            {formatBRL(fees.pickupDeviationFee)}) + cliente{' '}
            {fees.deliveryDistanceKm.toFixed(1).replace('.', ',')} km (
            {formatBRL(fees.deliveryDistanceFee)})
          </p>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="text-zinc-600 dark:text-slate-300 flex items-center gap-1.5">
            <HeartHandshake className="w-3.5 h-3.5 text-zinc-400 dark:text-slate-500 shrink-0" />
            <span>3. Gorjeta do entregador (mín. R$ 15,00)</span>
          </span>
          <span className="font-mono-tabular font-medium text-zinc-900 dark:text-slate-100 shrink-0">
            {formatBRL(fees.driverTip)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="text-zinc-600 dark:text-slate-300 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-zinc-400 dark:text-slate-500 shrink-0" />
            <span>4. Taxa de serviço do app (10%)</span>
          </span>
          <span className="font-mono-tabular font-medium text-zinc-900 dark:text-slate-100 shrink-0">
            {formatBRL(fees.platformFee)}
          </span>
        </div>
      </div>

      <div className="border-t border-zinc-200 dark:border-slate-800 pt-3 space-y-2.5">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-sm font-semibold text-zinc-900 dark:text-slate-100">
            Total que o comprador paga
          </span>
          <span className="text-xl font-bold font-mono-tabular text-zinc-950 dark:text-white">
            {formatBRL(fees.buyerTotal)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 px-3 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 truncate">
                Líquido garantido {driverName ? `para ${driverName}` : 'ao entregador'}
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Combustível + gorjeta (mínimo R$ 15,00 garantido)
              </p>
            </div>
          </div>
          <span className="text-base font-bold font-mono-tabular text-emerald-800 dark:text-emerald-300 shrink-0">
            {formatBRL(fees.driverNetEarnings)}
          </span>
        </div>

        <p className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
          <span>
            Desvios somam {formatBRL(DEVIATION_RATE_PER_KM)}/km; o mínimo garantido ao entregador nunca fica abaixo de {formatBRL(MIN_DRIVER_TIP_BRL)}.
          </span>
        </p>
      </div>
    </div>
  );
};
