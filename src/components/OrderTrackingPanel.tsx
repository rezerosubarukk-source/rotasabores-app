import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  MapPin,
  PackageCheck,
  Phone,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import type {
  DeliveryOrder,
  RouteCorridor,
  TravelerTrip,
} from '../types/marketplace';
import {
  ORDER_PROGRESS_STEPS,
  formatBRL,
  getStageStepIndex,
} from '../utils/fees';
import { HighwayGpsMap } from './HighwayGpsMap';

interface OrderTrackingPanelProps {
  order: DeliveryOrder;
  allOrders: DeliveryOrder[];
  onSelectOrder: (orderId: string) => void;
  corridor: RouteCorridor;
  trip?: TravelerTrip;
  speedMultiplier: 1 | 3;
  onToggleRunning: () => void;
  onToggleSpeed: () => void;
  onScrubProgress: (nextProgress: number) => void;
  onBackToExplore: () => void;
  onSwitchToDriverMode: () => void;
}

const OrderTrackingPanelInner: React.FC<OrderTrackingPanelProps> = ({
  order,
  allOrders,
  onSelectOrder,
  corridor,
  trip,
  speedMultiplier,
  onToggleRunning,
  onToggleSpeed,
  onScrubProgress,
  onBackToExplore,
  onSwitchToDriverMode,
}) => {
  const [copiedPin, setCopiedPin] = useState(false);
  const currentStepIdx = getStageStepIndex(order.stage);
  const isDelivered = order.stage === 'delivered';
  const isPendingDriver = order.stage === 'pending_driver';

  const handleCopyPin = () => {
    if (!order.confirmationPin) return;
    navigator.clipboard?.writeText(order.confirmationPin).catch(() => {});
    setCopiedPin(true);
    window.setTimeout(() => setCopiedPin(false), 1800);
  };

  const driverInitials = order.travelerName
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Back navigation + Order Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToExplore}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao cardápio</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span className="font-mono-tabular font-semibold text-zinc-800">
                Pedido #{order.codigoPedido}
              </span>
              <span aria-hidden="true">·</span>
              <span>{order.createdAt}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {trip
                  ? `${trip.origem} → ${trip.destino}`
                  : `${order.originCityLabel} → ${order.destinationCityLabel}`}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 truncate">
              {isDelivered
                ? 'Entrega concluída no destino'
                : isPendingDriver
                ? 'Buscando viajante na rota'
                : currentStepIdx === 3
                ? 'Viajante chegando ao destino'
                : currentStepIdx === 2
                ? 'Pedido na estrada em tempo real'
                : currentStepIdx === 1
                ? 'Pedido retirado no estabelecimento'
                : 'Viajante confirmado para sua rota'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {allOrders.length > 1 && (
            <select
              value={order.id}
              onChange={(e) => onSelectOrder(e.target.value)}
              aria-label="Selecionar pedido para acompanhar"
              className="h-9 px-3 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-800"
            >
              {allOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  Pedido #{o.codigoPedido} ({o.stage === 'delivered' ? 'Entregue' : 'Ativo'})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onSwitchToDriverMode}
            className="px-4 py-2 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
          >
            Ver no painel do entregador
          </button>
        </div>
      </div>

      {/* 4-Stage iFood-style Progress Bar */}
      <div className="rounded-xl bg-white border border-zinc-200 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <p className="text-xs font-medium text-zinc-500">
              Acompanhamento sincronizado em nuvem
            </p>
            <p className="text-sm font-semibold text-zinc-900 mt-0.5">
              {isPendingDriver
                ? 'Seu pedido foi publicado na fila da rota. Aceite-o no Modo Entregador para iniciar o trajeto.'
                : isDelivered
                ? 'Pedido entregue e confirmado com o código de segurança.'
                : ORDER_PROGRESS_STEPS[Math.max(0, currentStepIdx)]?.shortDescription}
            </p>
          </div>
          <div className="text-right font-mono-tabular">
            <span className="text-xs text-zinc-500 block">Previsão na rota</span>
            <span className="text-sm font-bold text-zinc-900">
              {trip ? `${trip.estimatedArrivalTime}` : corridor.durationLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {ORDER_PROGRESS_STEPS.map((step, index) => {
            const isCompleted = isDelivered || currentStepIdx > index;
            const isActive = !isDelivered && currentStepIdx === index;

            return (
              <div key={step.id} className="space-y-2">
                <div className="h-2 w-full rounded-full bg-zinc-100 overflow-hidden">
                  <div
                    className={`h-full w-full rounded-full origin-left transition-transform duration-200 ${
                      isCompleted
                        ? 'scale-x-100 bg-emerald-600'
                        : isActive
                        ? 'scale-x-75 bg-rose-600'
                        : 'scale-x-0 bg-zinc-200'
                    }`}
                  />
                </div>
                <div className="flex items-start gap-2">
                  <div className="mt-0.5 shrink-0">
                    {isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : isActive ? (
                      <Clock className="w-4 h-4 text-rose-600" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-zinc-300" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold ${
                        isCompleted
                          ? 'text-emerald-800'
                          : isActive
                          ? 'text-rose-700'
                          : 'text-zinc-400'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">
                      {step.shortDescription}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Split: Left Live GPS Map + Right PIN & Receipt */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <HighwayGpsMap
            corridor={corridor}
            progress={order.highwayProgress}
            stage={order.stage}
            isRunning={order.isGpsRunning}
            speedMultiplier={speedMultiplier}
            onToggleRunning={onToggleRunning}
            onToggleSpeed={onToggleSpeed}
            onScrubProgress={onScrubProgress}
            theme="light"
          />
        </div>

        <div className="lg:col-span-4 space-y-5">
          {/* 4-Digit Security Code Card */}
          <div className="rounded-xl bg-white border border-zinc-200 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-rose-600 shrink-0" />
                <h3 className="text-sm font-semibold text-zinc-900">
                  Código de entrega
                </h3>
              </div>
              {order.confirmationPin && (
                <button
                  type="button"
                  onClick={handleCopyPin}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900 transition-colors"
                >
                  {copiedPin ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {order.confirmationPin ? (
              <div className="mt-3">
                <div className="grid grid-cols-4 gap-2">
                  {order.confirmationPin.split('').map((digit, i) => (
                    <div
                      key={i}
                      className="h-12 rounded-lg bg-zinc-50 border border-zinc-200 flex items-center justify-center text-xl font-bold font-mono-tabular text-zinc-950"
                    >
                      {digit}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-zinc-600 mt-3 leading-relaxed">
                  Informe este código de 4 dígitos ao viajante somente quando receber seu pedido em mãos.
                </p>
              </div>
            ) : (
              <p className="text-xs text-zinc-500 mt-3 leading-relaxed">
                O código de segurança de 4 dígitos será gerado automaticamente assim que o viajante iniciar a viagem no GPS.
              </p>
            )}
          </div>

          {/* Traveler & Route Card */}
          <div className="rounded-xl bg-white border border-zinc-200 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full border border-zinc-200 shrink-0 bg-zinc-100 flex items-center justify-center">
                {trip ? (
                  <span className="text-xs font-bold text-zinc-800">
                    {driverInitials}
                  </span>
                ) : (
                  <Truck className="w-5 h-5 text-zinc-500" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs text-zinc-500">Viajante responsável</p>
                <p className="text-sm font-semibold text-zinc-900 truncate">
                  {order.travelerName}
                </p>
                {trip && (
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {trip.driverRating.toFixed(1)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{trip.thermalBag}</span>
                    {trip.driverPhone && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {trip.driverPhone}
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-zinc-100 pt-3 space-y-2 text-xs text-zinc-600">
              <div className="flex items-start gap-2">
                <PackageCheck className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0" />
                <span>
                  <strong className="font-medium text-zinc-800">Retirada:</strong>{' '}
                  {order.pickupLocation}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-rose-600 mt-0.5 shrink-0" />
                <span>
                  <strong className="font-medium text-zinc-800">Destino:</strong>{' '}
                  {order.destinationAddress}
                </span>
              </div>
            </div>

            <div className="border-t border-zinc-100 pt-3 space-y-2">
              <p className="text-xs font-semibold text-zinc-800">
                Resumo financeiro do pedido
              </p>
              <div className="space-y-1 text-xs text-zinc-600">
                {order.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="truncate">
                      {item.quantity}x {item.name}
                    </span>
                    <span className="font-mono-tabular shrink-0">
                      {formatBRL(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="border-t border-zinc-100 pt-2 space-y-1.5 text-xs">
                <div className="flex justify-between text-zinc-700">
                  <span>1. Valor do produto/comida</span>
                  <span className="font-mono-tabular font-medium">
                    {formatBRL(order.foodTotal)}
                  </span>
                </div>
                <div>
                  <div className="flex justify-between text-zinc-700">
                    <span>2. Ajuda de combustível</span>
                    <span className="font-mono-tabular font-medium">
                      {formatBRL(order.fuelHelpTotal)}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 font-mono-tabular mt-0.5">
                    Base {formatBRL(order.baseFuelHelp)} + retirada{' '}
                    {order.pickupDeviationKm.toFixed(1).replace('.', ',')} km (
                    {formatBRL(order.pickupDeviationFee)}) + entrega{' '}
                    {order.deliveryDistanceKm.toFixed(1).replace('.', ',')} km (
                    {formatBRL(order.deliveryDistanceFee)})
                  </p>
                </div>
                <div className="flex justify-between text-zinc-700">
                  <span>3. Gorjeta do entregador (mín. R$ 15,00)</span>
                  <span className="font-mono-tabular font-medium">
                    {formatBRL(order.driverTip)}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-500">
                  <span>4. Taxa de serviço do app (10%)</span>
                  <span className="font-mono-tabular">
                    {formatBRL(order.platformFee)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-zinc-900 pt-1 border-t border-zinc-100">
                  <span>Total pago</span>
                  <span className="font-mono-tabular">
                    {formatBRL(order.buyerTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-emerald-700 pt-1">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Líquido para o entregador</span>
                  </span>
                  <span className="font-mono-tabular font-semibold">
                    {formatBRL(order.driverNetEarnings)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const OrderTrackingPanel = React.memo(OrderTrackingPanelInner);
