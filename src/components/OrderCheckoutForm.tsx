import React, { useMemo, useState } from 'react';
import { MapPin, Minus, Plus, ShoppingBag } from 'lucide-react';
import { HERO_SPREAD_IMAGE } from '../data/corridors';
import {
  buildDynamicCorridor,
  makeRouteKey,
  splitCityState,
} from '../services/ibgeCities';
import type { CartItem, TravelerTrip } from '../types/marketplace';
import {
  MIN_DRIVER_TIP_BRL,
  calculateTransparentFees,
  formatBRL,
} from '../utils/fees';
import { CityAutocomplete } from './CityAutocomplete';
import { FeeCalculatorCard } from './FeeCalculatorCard';

interface OrderCheckoutFormProps {
  cart: CartItem[];
  onUpdateCartQty: (productId: string, delta: number) => void;
  initialOriginCity: string;
  initialDestinationCity: string;
  selectedTrip: TravelerTrip | null;
  onPlaceOrder: (payload: {
    routeId: string;
    trip: TravelerTrip | null;
    items: CartItem[];
    foodTotal: number;
    baseFuelHelp: number;
    pickupDeviationKm: number;
    deliveryDistanceKm: number;
    driverTip: number;
    destinationAddress: string;
    pickupLocation: string;
  }) => Promise<void>;
  onClearCart: () => void;
  onSwitchToDriverMode: () => void;
  onSwitchToTravelers: () => void;
}

const OrderCheckoutFormInner: React.FC<OrderCheckoutFormProps> = ({
  cart,
  onUpdateCartQty,
  initialOriginCity,
  initialDestinationCity,
  selectedTrip,
  onPlaceOrder,
  onClearCart,
  onSwitchToDriverMode,
  onSwitchToTravelers,
}) => {
  const [orderOriginCity, setOrderOriginCity] = useState(
    selectedTrip?.origem || initialOriginCity || 'São Paulo - SP'
  );
  const [orderDestinationCity, setOrderDestinationCity] = useState(
    selectedTrip?.destino || initialDestinationCity || 'São Bento do Sul - SC'
  );

  const [customFoodExtra, setCustomFoodExtra] = useState<number>(0);
  const [customItemName, setCustomItemName] = useState<string>('');
  const [customPickupShop, setCustomPickupShop] = useState<string>('');
  const [baseFuelHelp, setBaseFuelHelp] = useState<number>(() =>
    selectedTrip
      ? selectedTrip.fuelShare
      : buildDynamicCorridor(
          initialOriginCity || 'São Paulo - SP',
          initialDestinationCity || 'São Bento do Sul - SC'
        ).baseFuelShare
  );
  const [pickupDeviationKm, setPickupDeviationKm] = useState<number>(2.0);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number>(2.5);
  const [driverTip, setDriverTip] = useState<number>(MIN_DRIVER_TIP_BRL);
  const [destinationAddress, setDestinationAddress] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const selectedRoute = useMemo(
    () =>
      buildDynamicCorridor(
        orderOriginCity || 'São Paulo - SP',
        orderDestinationCity || 'São Bento do Sul - SC'
      ),
    [orderOriginCity, orderDestinationCity]
  );

  const itemsSubtotal = useMemo(
    () =>
      cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const foodTotal = itemsSubtotal + customFoodExtra;
  const fees = useMemo(
    () =>
      calculateTransparentFees({
        foodTotal,
        baseFuelHelp,
        pickupDeviationKm,
        deliveryDistanceKm,
        driverTip,
      }),
    [
      foodTotal,
      baseFuelHelp,
      pickupDeviationKm,
      deliveryDistanceKm,
      driverTip,
    ]
  );

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderOriginCity.trim() || !orderDestinationCity.trim()) {
      setFormError('Selecione a cidade de origem e a cidade de destino.');
      return;
    }
    if (cart.length === 0 && customFoodExtra <= 0) {
      setFormError(
        'Adicione pelo menos um produto do cardápio ou informe uma estimativa de comida.'
      );
      return;
    }
    if (!destinationAddress.trim()) {
      setFormError(
        `Informe o endereço de entrega em ${selectedRoute.destinationCity}.`
      );
      return;
    }
    setFormError(null);

    const orderItems: CartItem[] = [...cart];
    if (customFoodExtra > 0) {
      orderItems.push({
        productId: `custom-${Date.now()}`,
        name:
          customItemName.trim() ||
          `Encomenda regional de ${selectedRoute.originCity}`,
        originShop:
          customPickupShop.trim() ||
          `Comércio em ${selectedRoute.originCity}`,
        originCity: selectedRoute.originCity,
        unitPrice: customFoodExtra,
        quantity: 1,
        imageUrl: HERO_SPREAD_IMAGE,
      });
    }

    const pickupLoc = customPickupShop.trim()
      ? `${customPickupShop.trim()} · ${orderOriginCity}`
      : `${orderItems[0]?.originShop || 'Ponto de coleta'}, ${orderOriginCity}`;

    const canonicalRouteId = makeRouteKey(
      orderOriginCity,
      orderDestinationCity
    );

    setSubmittingOrder(true);
    try {
      await onPlaceOrder({
        routeId: canonicalRouteId,
        trip: fees.exceedsDeviationLimit ? null : selectedTrip,
        items: orderItems,
        foodTotal,
        baseFuelHelp: fees.baseFuelHelp,
        pickupDeviationKm: fees.pickupDeviationKm,
        deliveryDistanceKm: fees.deliveryDistanceKm,
        driverTip: fees.driverTip,
        destinationAddress: `${destinationAddress.trim()} · ${orderDestinationCity}`,
        pickupLocation: pickupLoc,
      });
      onClearCart();
      setCustomFoodExtra(0);
      setCustomItemName('');
      setCustomPickupShop('');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar o pedido no banco de dados.'
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <form
      onSubmit={handleConfirmOrder}
      className="max-w-2xl mx-auto rounded-2xl bg-white border border-zinc-200 p-5 sm:p-7 space-y-5"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-4 h-4 text-rose-600" />
          <h2 className="text-lg font-bold text-zinc-950">
            Calculadora &amp; Novo Pedido na Rota
          </h2>
        </div>
        <span className="text-xs text-zinc-500 font-mono-tabular">
          {cart.reduce((s, i) => s + i.quantity, 0)} item(ns)
        </span>
      </div>

      {cart.length > 0 ? (
        <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
          {cart.map((item) => (
            <div
              key={item.productId}
              className="flex items-center justify-between gap-3 text-sm"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 truncate">
                  {item.name}
                </p>
                <p className="text-[11px] text-zinc-500 truncate">
                  {item.originCity} · {formatBRL(item.unitPrice)} un.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateCartQty(item.productId, -1)}
                  className="w-7 h-7 rounded border border-zinc-200 flex items-center justify-center text-zinc-600 hover:bg-zinc-50"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-xs font-mono-tabular font-semibold w-4 text-center">
                  {item.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateCartQty(item.productId, 1)}
                  className="w-7 h-7 rounded border border-zinc-200 flex items-center justify-center text-zinc-600 hover:bg-zinc-50"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-3 text-center text-xs text-zinc-500 bg-zinc-50 rounded-lg px-3">
          Adicione itens na aba Explorar ou descreva abaixo uma encomenda personalizada.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input
          type="text"
          value={customItemName}
          onChange={(e) => setCustomItemName(e.target.value)}
          placeholder="Encomenda personalizada (ex: Caixa de pão de queijo)"
          aria-label="Descrição de encomenda personalizada"
          className="w-full h-10 px-3 rounded-lg border border-zinc-200 bg-zinc-50/70 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-rose-600 focus:bg-white"
        />
        <input
          type="text"
          value={customPickupShop}
          onChange={(e) => setCustomPickupShop(e.target.value)}
          placeholder={`Local de retirada em ${selectedRoute.originCity}`}
          aria-label="Local de retirada"
          className="w-full h-10 px-3 rounded-lg border border-zinc-200 bg-zinc-50/70 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-rose-600 focus:bg-white"
        />
      </div>

      <div className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <p className="text-zinc-500">Combinação na rota</p>
          {fees.exceedsDeviationLimit ? (
            <p className="font-semibold text-amber-700 truncate">
              Fora da rota (&gt; 15 km) · Combinação automática bloqueada
            </p>
          ) : selectedTrip ? (
            <p className="font-semibold text-zinc-900 truncate">
              {selectedTrip.driverName} · Chega{' '}
              {selectedTrip.estimatedArrivalTime}
            </p>
          ) : (
            <p className="font-medium text-zinc-700 truncate">
              Publicar na fila para próximo viajante
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onSwitchToTravelers}
            className="text-[11px] font-semibold text-zinc-700 hover:underline"
          >
            Trocar viajante
          </button>
          {!selectedTrip && !fees.exceedsDeviationLimit && (
            <button
              type="button"
              onClick={onSwitchToDriverMode}
              className="text-[11px] font-semibold text-rose-600 hover:underline"
            >
              Cadastrar viagem
            </button>
          )}
        </div>
      </div>

      <div className="border-t border-zinc-100 pt-4">
        <FeeCalculatorCard
          fees={fees}
          pickupDeviationKm={pickupDeviationKm}
          onChangePickupDeviationKm={setPickupDeviationKm}
          deliveryDistanceKm={deliveryDistanceKm}
          onChangeDeliveryDistanceKm={setDeliveryDistanceKm}
          driverTip={driverTip}
          onChangeDriverTip={setDriverTip}
          editableFoodEstimate={customFoodExtra}
          onChangeEditableFoodEstimate={setCustomFoodExtra}
          driverName={
            selectedTrip ? selectedTrip.driverName.split(' ')[0] : undefined
          }
        />
      </div>

      <div className="border-t border-zinc-100 pt-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <CityAutocomplete
            id="buyer-order-origin"
            label="Cidade de origem do pedido"
            value={orderOriginCity}
            onChange={(city) => {
              setOrderOriginCity(city);
              const dyn = buildDynamicCorridor(city, orderDestinationCity);
              setBaseFuelHelp(dyn.baseFuelShare);
            }}
            placeholder="Digite 2+ letras (SC, PR, RS, SP, RJ)"
          />

          <CityAutocomplete
            id="buyer-order-destination"
            label="Cidade de destino do pedido"
            value={orderDestinationCity}
            onChange={(city) => {
              setOrderDestinationCity(city);
              const dyn = buildDynamicCorridor(orderOriginCity, city);
              setBaseFuelHelp(dyn.baseFuelShare);
            }}
            placeholder="Digite 2+ letras (SC, PR, RS, SP, RJ)"
          />
        </div>

        <div>
          <label
            htmlFor="buyer-address-input"
            className="block text-xs font-medium text-zinc-700 mb-1"
          >
            Endereço de entrega em {splitCityState(orderDestinationCity).city}
          </label>
          <div className="relative">
            <MapPin className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-3 pointer-events-none" />
            <input
              id="buyer-address-input"
              type="text"
              value={destinationAddress}
              onChange={(e) => setDestinationAddress(e.target.value)}
              placeholder={`Ex: Rua Central, 150 · ${splitCityState(orderDestinationCity).city}`}
              className="w-full h-10 pl-8 pr-3 rounded-lg border border-zinc-300 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-rose-600"
            />
          </div>
        </div>
      </div>

      {formError && (
        <p className="text-xs font-medium text-rose-600" role="alert">
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={submittingOrder}
        className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
      >
        <span>
          {submittingOrder ? 'Salvando pedido...' : 'Fazer Pedido na Rota'}
        </span>
        <span className="font-mono-tabular">
          · {formatBRL(fees.buyerTotal)}
        </span>
      </button>
    </form>
  );
};

export const OrderCheckoutForm = React.memo(OrderCheckoutFormInner);
