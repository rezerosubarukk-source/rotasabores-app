import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Compass,
  Fuel,
  MapPin,
  Navigation,
  Package,
  Plus,
  Power,
  Route,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  buildDynamicCorridor,
  evaluateOrderRouteFit,
} from '../services/ibgeCities';
import type {
  DeliveryOrder,
  OrderStage,
  TravelerTrip,
  UserProfile,
} from '../types/marketplace';
import {
  MAX_HIGHWAY_DEVIATION_KM,
  ORDER_PROGRESS_STEPS,
  formatBRL,
  getStageStepIndex,
} from '../utils/fees';
import { CityAutocomplete } from './CityAutocomplete';
import { DeliveryPinForm } from './DeliveryPinForm';
import { HighwayGpsMap } from './HighwayGpsMap';
import { NewTripForm } from './NewTripForm';

interface DriverViewProps {
  currentUser: UserProfile;
  onUpdateProfile: (updates: {
    telefoneWhatsapp: string;
    temBolsaTermica: boolean;
    veiculo: string;
  }) => Promise<void>;
  isOnline: boolean;
  onToggleOnline: () => void;
  selectedOriginCity: string;
  selectedDestinationCity: string;
  onChangeOriginCity: (city: string) => void;
  onChangeDestinationCity: (city: string) => void;
  trips: TravelerTrip[];
  showNewTripForm: boolean;
  onSetShowNewTripForm: (open: boolean) => void;
  onCreateTrip: (payload: {
    routeId: string;
    origem: string;
    destino: string;
    dataViagem: string;
    departureTime: string;
    estimatedArrivalTime: string;
    fuelShare: number;
    spotsLeft: number;
    vehicle: string;
    temBolsaTermica: boolean;
  }) => Promise<void>;
  onDeleteTrip: (tripId: string) => Promise<void>;
  orders: DeliveryOrder[];
  activeDriverOrder: DeliveryOrder | null;
  confirmedEarnings: number;
  speedMultiplier: 1 | 3;
  onAcceptOrder: (orderId: string, trip: TravelerTrip) => Promise<void>;
  onUpdateOrderStage: (orderId: string, nextStage: OrderStage) => Promise<void>;
  onStartGpsTrip: (orderId: string) => Promise<void>;
  onToggleRunning: () => void;
  onToggleSpeed: () => void;
  onScrubProgress: (nextProgress: number) => void;
  onVerifyDeliveryPin: (
    orderId: string,
    pinInput: string
  ) => Promise<{ ok: boolean; message: string }>;
  onSwitchToBuyerOrderForm: () => void;
  onSwitchToBuyerTracking: () => void;
}

const DriverViewInner: React.FC<DriverViewProps> = ({
  currentUser,
  onUpdateProfile,
  isOnline,
  onToggleOnline,
  selectedOriginCity,
  selectedDestinationCity,
  onChangeOriginCity,
  onChangeDestinationCity,
  trips,
  showNewTripForm,
  onSetShowNewTripForm,
  onCreateTrip,
  onDeleteTrip,
  orders,
  activeDriverOrder,
  confirmedEarnings,
  speedMultiplier,
  onAcceptOrder,
  onUpdateOrderStage,
  onStartGpsTrip,
  onToggleRunning,
  onToggleSpeed,
  onScrubProgress,
  onVerifyDeliveryPin,
  onSwitchToBuyerOrderForm,
  onSwitchToBuyerTracking,
}) => {
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [acceptNotice, setAcceptNotice] = useState<string | null>(null);
  const [prefillTripOrigin, setPrefillTripOrigin] = useState<string | null>(null);
  const [prefillTripDest, setPrefillTripDest] = useState<string | null>(null);

  const activeCorridor = useMemo(
    () =>
      buildDynamicCorridor(
        selectedOriginCity || 'São Paulo - SP',
        selectedDestinationCity || 'São Bento do Sul - SC'
      ),
    [selectedOriginCity, selectedDestinationCity]
  );

  const myTrips = useMemo(
    () => trips.filter((t) => t.motoristaId === currentUser.id),
    [trips, currentUser.id]
  );

  const driverMatchOrigin = selectedOriginCity || myTrips[0]?.origem || '';
  const driverMatchDest = selectedDestinationCity || myTrips[0]?.destino || '';

  const evaluatedOrders = useMemo(() => {
    return orders
      .filter((order) => order.stage === 'pending_driver')
      .map((order) => {
        // Also check if ANY of the driver's active trips fits this order along the way
        const tripsToCheck =
          myTrips.length > 0
            ? myTrips
            : [{ origem: driverMatchOrigin, destino: driverMatchDest }];

        let bestFit = evaluateOrderRouteFit({
          orderOrigin: order.originCityLabel,
          orderDestination: order.destinationCityLabel,
          orderDeviationKm: order.deviationKm,
          driverOrigin: driverMatchOrigin,
          driverDestination: driverMatchDest,
          maxDeviationKm: MAX_HIGHWAY_DEVIATION_KM,
        });

        let matchedTrip: TravelerTrip | undefined = myTrips[0];

        if (driverMatchOrigin && driverMatchDest) {
          // Prefer exact/selected filter route evaluation, or any owned trip that matches
          if (!bestFit.canCombine && myTrips.length > 0) {
            for (const t of myTrips) {
              const candidateFit = evaluateOrderRouteFit({
                orderOrigin: order.originCityLabel,
                orderDestination: order.destinationCityLabel,
                orderDeviationKm: order.deviationKm,
                driverOrigin: t.origem,
                driverDestination: t.destino,
                maxDeviationKm: MAX_HIGHWAY_DEVIATION_KM,
              });
              if (candidateFit.canCombine) {
                bestFit = candidateFit;
                matchedTrip = t;
                break;
              }
            }
          } else {
            const exactOwner = myTrips.find(
              (t) =>
                evaluateOrderRouteFit({
                  orderOrigin: order.originCityLabel,
                  orderDestination: order.destinationCityLabel,
                  orderDeviationKm: order.deviationKm,
                  driverOrigin: t.origem,
                  driverDestination: t.destino,
                  maxDeviationKm: MAX_HIGHWAY_DEVIATION_KM,
                }).canCombine
            );
            matchedTrip = exactOwner || myTrips[0];
          }
        } else if (tripsToCheck.length > 0 && myTrips.length > 0) {
          for (const t of myTrips) {
            const candidateFit = evaluateOrderRouteFit({
              orderOrigin: order.originCityLabel,
              orderDestination: order.destinationCityLabel,
              orderDeviationKm: order.deviationKm,
              driverOrigin: t.origem,
              driverDestination: t.destino,
              maxDeviationKm: MAX_HIGHWAY_DEVIATION_KM,
            });
            if (candidateFit.canCombine) {
              bestFit = candidateFit;
              matchedTrip = t;
              break;
            }
          }
        }

        return { order, fit: bestFit, matchedTrip };
      });
  }, [orders, myTrips, driverMatchOrigin, driverMatchDest]);

  const compatibleOrders = useMemo(
    () => evaluatedOrders.filter((entry) => entry.fit.canCombine),
    [evaluatedOrders]
  );

  const visibleEvaluatedOrders = useMemo(
    () => (showAllRoutes ? evaluatedOrders : compatibleOrders),
    [showAllRoutes, evaluatedOrders, compatibleOrders]
  );

  const availableOrders = useMemo(
    () => compatibleOrders.map((entry) => entry.order),
    [compatibleOrders]
  );

  const potentialEarnings = useMemo(
    () =>
      availableOrders.reduce((sum, o) => sum + o.driverNetEarnings, 0) +
      (activeDriverOrder && activeDriverOrder.stage !== 'delivered'
        ? activeDriverOrder.driverNetEarnings
        : 0),
    [availableOrders, activeDriverOrder]
  );

  const fuelCoveragePercent = Math.min(
    100,
    Math.round(((confirmedEarnings + potentialEarnings) / 190) * 100)
  );

  const avgDeviationKm = useMemo(() => {
    const activeAndPending = orders.filter((o) => o.stage !== 'delivered');
    if (activeAndPending.length === 0) return null;
    const total = activeAndPending.reduce((s, o) => s + o.deviationKm, 0);
    return (total / activeAndPending.length).toFixed(1).replace('.', ',');
  }, [orders]);

  const driverCorridor = useMemo(() => {
    if (!activeDriverOrder) return activeCorridor;
    const linkedTrip = trips.find((t) => t.id === activeDriverOrder.tripId);
    const orig = linkedTrip?.origem || activeDriverOrder.originCityLabel;
    const dest = linkedTrip?.destino || activeDriverOrder.destinationCityLabel;
    return buildDynamicCorridor(orig, dest, activeDriverOrder.routeId);
  }, [activeDriverOrder, activeCorridor, trips]);

  const handleAcceptClick = async (
    order: DeliveryOrder,
    preMatchedTrip?: TravelerTrip
  ) => {
    const matchingTrip = preMatchedTrip || myTrips[0];

    if (!matchingTrip) {
      setAcceptNotice(
        'Cadastre uma viagem sua primeiro para vincular o veículo e aceitar esta entrega.'
      );
      setPrefillTripOrigin(order.originCityLabel);
      setPrefillTripDest(order.destinationCityLabel);
      onSetShowNewTripForm(true);
      return;
    }

    const fit = evaluateOrderRouteFit({
      orderOrigin: order.originCityLabel,
      orderDestination: order.destinationCityLabel,
      orderDeviationKm: order.deviationKm,
      driverOrigin: matchingTrip.origem,
      driverDestination: matchingTrip.destino,
      maxDeviationKm: MAX_HIGHWAY_DEVIATION_KM,
    });

    if (!fit.canCombine) {
      setAcceptNotice(`Fora da rota: ${fit.reason}`);
      return;
    }

    setAcceptNotice(null);
    await onAcceptOrder(order.id, matchingTrip);
  };

  const activeStageIdx = activeDriverOrder
    ? getStageStepIndex(activeDriverOrder.stage)
    : -1;

  const driverInitials = currentUser.nome
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6 text-slate-100">
      {/* Driver Top Command Header */}
      <section className="rounded-2xl bg-[#111827] border border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-full border border-slate-700 shrink-0 bg-slate-800 flex items-center justify-center">
              <span className="text-sm font-bold text-emerald-400">
                {driverInitials || 'VJ'}
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-medium text-slate-200">
                  {currentUser.nome}
                  {currentUser.veiculo ? ` · ${currentUser.veiculo}` : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentUser.temBolsaTermica
                    ? 'Com bolsa térmica'
                    : 'Sem bolsa térmica'}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    isOnline ? 'text-emerald-400 font-semibold' : 'text-slate-400'
                  }
                >
                  {isOnline ? 'Online na rota' : 'Modo offline'}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5 truncate">
                Painel de Rota do Viajante
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Cadastre sua viagem na nuvem, fique online e aceite pedidos na rota.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSetShowNewTripForm(!showNewTripForm)}
              className="h-11 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs sm:text-sm font-semibold text-white transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Cadastrar Viagem</span>
            </button>

            <button
              type="button"
              onClick={onToggleOnline}
              className={`h-11 px-5 rounded-xl text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 ${
                isOnline
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>
                {isOnline ? 'Online na Rota' : 'Ficar Online na Rota'}
              </span>
            </button>
          </div>
        </div>

        {/* Driver Route City Filter (SC, PR, RS, SP, RJ) */}
        <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
          <CityAutocomplete
            id="driver-filter-origin"
            label="Sua cidade de origem (SC, PR, RS, SP, RJ)"
            value={selectedOriginCity}
            onChange={onChangeOriginCity}
            placeholder="Digite 2+ letras (ex: São Paulo)"
            theme="dark"
            allowClear
            emptyClearText="Qualquer cidade de origem"
          />

          <button
            type="button"
            onClick={() => {
              const prevOrig = selectedOriginCity;
              const prevDest = selectedDestinationCity;
              onChangeOriginCity(prevDest);
              onChangeDestinationCity(prevOrig);
            }}
            title="Inverter origem e destino"
            aria-label="Inverter origem e destino"
            className="h-11 px-3 rounded-xl border border-slate-700 bg-[#0B0F17] hover:bg-slate-800 text-slate-300 flex items-center justify-center transition-colors shrink-0"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <CityAutocomplete
            id="driver-filter-destination"
            label="Sua cidade de destino"
            value={selectedDestinationCity}
            onChange={onChangeDestinationCity}
            placeholder="Digite 2+ letras (ex: Curitiba)"
            theme="dark"
            allowClear
            emptyClearText="Qualquer cidade de destino"
          />
        </div>
      </section>

      {/* Isolated New Trip Registration Form */}
      {showNewTripForm && (
        <NewTripForm
          currentUser={currentUser}
          initialOriginCity={prefillTripOrigin || selectedOriginCity}
          initialDestinationCity={prefillTripDest || selectedDestinationCity}
          acceptNotice={acceptNotice}
          onClose={() => {
            setPrefillTripOrigin(null);
            setPrefillTripDest(null);
            onSetShowNewTripForm(false);
          }}
          onUpdateProfile={onUpdateProfile}
          onCreateTrip={onCreateTrip}
        />
      )}

      {/* Registered Trips List or Empty State */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-300">
            Suas viagens cadastradas ({myTrips.length})
          </h2>
        </div>

        {myTrips.length === 0 ? (
          <div className="rounded-xl bg-[#111827] border border-slate-800 p-7 text-center space-y-3">
            <p className="text-sm font-semibold text-white">
              Nenhuma viagem disponível nessa rota ainda
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              Cadastre sua primeira viagem com horário de saída, veículo e espaço disponível para aparecer aos compradores.
            </p>
            <div>
              <button
                type="button"
                onClick={() => onSetShowNewTripForm(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Cadastrar primeira viagem</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {myTrips.map((trip) => (
              <div
                key={trip.id}
                className="rounded-xl bg-[#111827] border border-slate-800 p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-semibold text-emerald-400 truncate">
                    {trip.origem} → {trip.destino}
                  </p>
                  <p className="text-sm font-bold text-white truncate">
                    {trip.vehicle} · {trip.spotsLeft} vagas
                  </p>
                  <p className="text-xs text-slate-400">
                    Saída {trip.departureTime} · Chegada {trip.estimatedArrivalTime} ·{' '}
                    <span className="font-mono-tabular text-slate-200 font-semibold">
                      {formatBRL(trip.fuelShare)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteTrip(trip.id)}
                  title="Remover viagem"
                  aria-label="Remover viagem"
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Ganhos da Viagem (Ajuda Gasolina) KPI Strip */}
      <section aria-label="Ganhos da Viagem">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-[#111827] border border-slate-800 p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Ganhos da Viagem (Ajuda Gasolina)</span>
              <Wallet className="w-4 h-4 text-emerald-400 shrink-0" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-white mt-2">
              {formatBRL(confirmedEarnings)}
            </p>
            <p className="text-[11px] text-emerald-400 mt-1">
              Repasse líquido já confirmado
            </p>
          </div>

          <div className="rounded-xl bg-[#111827] border border-slate-800 p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Potencial disponível na rota</span>
              <Package className="w-4 h-4 text-amber-400 shrink-0" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-white mt-2">
              {formatBRL(potentialEarnings)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {availableOrders.length} pedido(s) aguardando na fila
            </p>
          </div>

          <div className="rounded-xl bg-[#111827] border border-slate-800 p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Cobertura de combustível</span>
              <Fuel className="w-4 h-4 text-emerald-400 shrink-0" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-white mt-2">
              {fuelCoveragePercent}% do tanque
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Base {activeCorridor.distanceKm} km ·{' '}
              {activeCorridor.highwayName.split('/')[0]}
            </p>
          </div>

          <div className="rounded-xl bg-[#111827] border border-slate-800 p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Desvio médio na rota</span>
              <Route className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
            <p className="text-2xl font-bold font-mono-tabular text-white mt-2">
              {avgDeviationKm ? `+${avgDeviationKm} km` : '—'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Calculado pelos pedidos ativos
            </p>
          </div>
        </div>
      </section>

      {/* Active Delivery & GPS Command Center */}
      {activeDriverOrder && activeDriverOrder.stage !== 'delivered' && (
        <section className="rounded-2xl bg-[#111827] border border-emerald-500/40 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                <Truck className="w-4 h-4" />
                <span>
                  Entrega ativa · Pedido #{activeDriverOrder.codigoPedido}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white">
                {driverCorridor.originCity} - {driverCorridor.originState} →{' '}
                {driverCorridor.destinationCity} -{' '}
                {driverCorridor.destinationState}
              </h2>
              <p className="text-xs text-slate-400">
                Cliente: {activeDriverOrder.buyerName} · Desvio +
                {activeDriverOrder.deviationKm.toFixed(1).replace('.', ',')} km da sua rota · Você recebe{' '}
                <strong className="text-emerald-400 font-mono-tabular">
                  {formatBRL(activeDriverOrder.driverNetEarnings)} líquido
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeDriverOrder.stage === 'accepted' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOrderStage(activeDriverOrder.id, 'picked_up')
                  }
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  1. Confirmar Retirada no Local
                </button>
              )}

              {(activeDriverOrder.stage === 'accepted' ||
                activeDriverOrder.stage === 'picked_up') && (
                <button
                  type="button"
                  onClick={() => onStartGpsTrip(activeDriverOrder.id)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Navigation className="w-4 h-4" />
                  <span>Abrir Rota no GPS / Iniciar Viagem</span>
                </button>
              )}

              {activeDriverOrder.stage === 'on_highway' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOrderStage(activeDriverOrder.id, 'arriving')
                  }
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap"
                >
                  Marcar Chegando no Destino
                </button>
              )}

              <button
                type="button"
                onClick={onSwitchToBuyerTracking}
                className="px-3.5 py-2.5 rounded-xl bg-[#0B0F17] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 transition-colors whitespace-nowrap"
              >
                Ver tela do cliente
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {ORDER_PROGRESS_STEPS.map((step, idx) => {
              const done = activeStageIdx > idx;
              const current = activeStageIdx === idx;
              return (
                <div
                  key={step.id}
                  className={`rounded-lg px-3 py-2.5 border text-xs ${
                    current
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                      : done
                      ? 'bg-slate-800/70 border-slate-700 text-slate-200'
                      : 'bg-[#0B0F17] border-slate-800 text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-semibold">
                    <span className="truncate">{step.label}</span>
                    {done && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8">
              <HighwayGpsMap
                corridor={driverCorridor}
                progress={activeDriverOrder.highwayProgress}
                stage={activeDriverOrder.stage}
                isRunning={activeDriverOrder.isGpsRunning}
                speedMultiplier={speedMultiplier}
                onToggleRunning={onToggleRunning}
                onToggleSpeed={onToggleSpeed}
                onScrubProgress={onScrubProgress}
                theme="dark"
              />
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-xl bg-[#0B0F17] border border-slate-800 p-4 space-y-3 text-xs">
                <div>
                  <p className="text-slate-400">Coleta na origem</p>
                  <p className="text-slate-100 font-semibold mt-0.5">
                    {activeDriverOrder.pickupLocation}
                  </p>
                </div>
                <div className="border-t border-slate-800 pt-3">
                  <p className="text-slate-400">Entrega no destino</p>
                  <p className="text-slate-100 font-semibold mt-0.5">
                    {activeDriverOrder.destinationAddress}
                  </p>
                </div>
                <div className="border-t border-slate-800 pt-3 flex items-center justify-between">
                  <span className="text-slate-400">Item pedido</span>
                  <span className="text-slate-200 font-semibold truncate max-w-[18ch]">
                    {activeDriverOrder.itemComida}
                  </span>
                </div>
              </div>

              <DeliveryPinForm
                orderId={activeDriverOrder.id}
                destinationCity={driverCorridor.destinationCity}
                hasPin={Boolean(activeDriverOrder.confirmationPin)}
                onVerifyDeliveryPin={onVerifyDeliveryPin}
              />
            </div>
          </div>
        </section>
      )}

      {/* Available Orders Queue on Route */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              Pedidos na sua rota (desvio máx. 15 km)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Exibindo pedidos na mesma rota ou cidades no caminho com até 15 km fora da rodovia principal.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111827] border border-slate-800">
            <button
              type="button"
              onClick={() => setShowAllRoutes(false)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                !showAllRoutes
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Na minha rota ({compatibleOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setShowAllRoutes(true)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                showAllRoutes
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Todos na fila ({evaluatedOrders.length})
            </button>
          </div>
        </div>

        {!isOnline && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-amber-200">
              Você está offline no momento. Fique online na rota para aceitar pedidos e iniciar o GPS.
            </span>
            <button
              type="button"
              onClick={onToggleOnline}
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap"
            >
              Ficar Online Agora
            </button>
          </div>
        )}

        {acceptNotice && !showNewTripForm && (
          <div
            className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-center gap-2"
            role="alert"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{acceptNotice}</span>
          </div>
        )}

        {visibleEvaluatedOrders.length === 0 ? (
          <div className="rounded-xl bg-[#111827] border border-slate-800 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-white">
              {evaluatedOrders.length > 0
                ? 'Nenhum pedido compatível na sua rota dentro de 15 km'
                : 'Nenhum pedido disponível nessa rota ainda'}
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              {evaluatedOrders.length > 0
                ? `Há ${evaluatedOrders.length} pedido(s) na fila em outras rotas ou com desvio acima de 15 km (sinalizados como Fora da rota).`
                : 'Quando um comprador publicar um pedido compatível com a sua rota, ele aparecerá aqui em tempo real.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {evaluatedOrders.length > 0 && !showAllRoutes && (
                <button
                  type="button"
                  onClick={() => setShowAllRoutes(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white transition-colors"
                >
                  <span>Ver todos ({evaluatedOrders.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={onSwitchToBuyerOrderForm}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white transition-colors"
              >
                <span>Criar pedido no Modo Comprador</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleEvaluatedOrders.map(({ order, fit, matchedTrip }) => {
              const corridor = buildDynamicCorridor(
                order.originCityLabel,
                order.destinationCityLabel,
                order.routeId
              );
              const isOffRoute = !fit.canCombine;

              return (
                <article
                  key={order.id}
                  className={`rounded-2xl bg-[#111827] border p-5 flex flex-col justify-between gap-4 ${
                    isOffRoute ? 'border-amber-500/40' : 'border-slate-800'
                  }`}
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-400 font-mono-tabular">
                          #{order.codigoPedido} · {order.createdAt}
                        </p>
                        <h3 className="text-base font-bold text-white mt-0.5 truncate">
                          {order.originCityLabel} → {order.destinationCityLabel}
                        </h3>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[11px] text-slate-400 block">
                          Líquido p/ você
                        </span>
                        <span className="text-lg font-bold font-mono-tabular text-emerald-400">
                          +{formatBRL(order.driverNetEarnings)}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`flex items-center gap-2 text-xs font-medium ${
                        isOffRoute ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {isOffRoute ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                      ) : (
                        <Compass className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="font-mono-tabular">
                        +{order.deviationKm.toFixed(1).replace('.', ',')} km fora da rodovia
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="truncate font-semibold">
                        {fit.statusLabel}
                      </span>
                    </div>

                    {isOffRoute && (
                      <p className="text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-2 leading-snug">
                        {fit.reason}
                      </p>
                    )}

                    <div className="border-t border-slate-800 pt-3 space-y-2 text-xs">
                      <div className="flex items-start gap-2 text-slate-300">
                        <Package className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span className="line-clamp-2">{order.itemComida}</span>
                      </div>
                      <div className="flex items-start gap-2 text-slate-400">
                        <MapPin className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <span className="line-clamp-2">
                          Coleta: {order.pickupLocation}
                        </span>
                      </div>
                    </div>

                    {/* 4-part Financial Breakdown visible to driver */}
                    <div className="border-t border-slate-800 pt-3 space-y-1 text-[11px] text-slate-400">
                      <div className="flex justify-between">
                        <span>1. Produto/comida</span>
                        <span className="font-mono-tabular text-slate-300">
                          {formatBRL(order.foodTotal)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          2. Combustível (base + {order.pickupDeviationKm.toFixed(1).replace('.', ',')} km ret. + {order.deliveryDistanceKm.toFixed(1).replace('.', ',')} km cli.)
                        </span>
                        <span className="font-mono-tabular text-slate-200">
                          {formatBRL(order.fuelHelpTotal)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>3. Gorjeta garantida (mín. R$ 15)</span>
                        <span className="font-mono-tabular text-emerald-400 font-semibold">
                          {formatBRL(order.driverTip)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>4. Taxa do app (paga pelo cliente)</span>
                        <span className="font-mono-tabular">
                          {formatBRL(order.platformFee)}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 pt-1 truncate">
                        Via {corridor.highwayName}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!isOnline || isOffRoute}
                    onClick={() => handleAcceptClick(order, matchedTrip)}
                    className={`w-full py-3 px-4 rounded-xl text-sm font-bold transition-colors ${
                      isOnline && !isOffRoute
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {isOffRoute
                      ? 'Fora da rota · Combinação bloqueada'
                      : !isOnline
                      ? 'Fique online para aceitar'
                      : 'Aceitar Entrega'}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export const DriverView = React.memo(DriverViewInner);
