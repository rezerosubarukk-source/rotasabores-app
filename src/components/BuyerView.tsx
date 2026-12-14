import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Car,
  Check,
  Clock,
  Minus,
  Navigation,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { FOOD_PRODUCTS, HERO_SPREAD_IMAGE } from '../data/corridors';
import {
  buildDynamicCorridor,
  evaluateOrderRouteFit,
} from '../services/ibgeCities';
import type {
  CartItem,
  DeliveryOrder,
  FoodCategory,
  FoodProduct,
  TravelerTrip,
  UserProfile,
} from '../types/marketplace';
import { MAX_HIGHWAY_DEVIATION_KM, formatBRL } from '../utils/fees';
import { CityAutocomplete } from './CityAutocomplete';
import { OrderCheckoutForm } from './OrderCheckoutForm';
import { OrderTrackingPanel } from './OrderTrackingPanel';
import { ResilientImage } from './ResilientImage';

export type BuyerTab = 'explorar' | 'viajantes' | 'calculadora' | 'acompanhar';

interface BuyerViewProps {
  currentUser: UserProfile;
  activeTab: BuyerTab;
  onChangeTab: (tab: BuyerTab) => void;
  trips: TravelerTrip[];
  orders: DeliveryOrder[];
  activeOrder: DeliveryOrder | null;
  onSelectOrder: (orderId: string) => void;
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
  speedMultiplier: 1 | 3;
  onToggleRunning: () => void;
  onToggleSpeed: () => void;
  onScrubProgress: (nextProgress: number) => void;
  onSwitchToDriverMode: (openNewTripForm?: boolean) => void;
}

const CATEGORIES: FoodCategory[] = [
  'Todos',
  'Doces',
  'Lanches',
  'Bebidas',
  'Artesanais',
];

interface BuyerExploreTabProps {
  currentUser: UserProfile;
  activeOrder: DeliveryOrder | null;
  cart: CartItem[];
  filterOriginCity: string;
  filterDestinationCity: string;
  onAddToCart: (product: FoodProduct) => void;
  onUpdateCartQty: (productId: string, delta: number) => void;
  onChangeTab: (tab: BuyerTab) => void;
}

const BuyerExploreTab = React.memo<BuyerExploreTabProps>(
  ({
    currentUser,
    activeOrder,
    cart,
    filterOriginCity,
    filterDestinationCity,
    onAddToCart,
    onUpdateCartQty,
    onChangeTab,
  }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] =
      useState<FoodCategory>('Todos');

    const filteredProducts = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      return FOOD_PRODUCTS.filter((p) => {
        const matchesCat =
          selectedCategory === 'Todos' || p.category === selectedCategory;
        const matchesQuery =
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.originCity.toLowerCase().includes(q) ||
          p.originShop.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q);
        return matchesCat && matchesQuery;
      });
    }, [searchQuery, selectedCategory]);

    const cartCount = useMemo(
      () => cart.reduce((sum, item) => sum + item.quantity, 0),
      [cart]
    );
    const cartSubtotal = useMemo(
      () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
      [cart]
    );

    return (
      <div className="space-y-6">
        {activeOrder && activeOrder.stage !== 'delivered' && (
          <div className="rounded-xl bg-white border border-zinc-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Navigation className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-zinc-500">
                  Pedido #{activeOrder.codigoPedido} ·{' '}
                  {activeOrder.stage === 'pending_driver'
                    ? 'Aguardando viajante aceitar'
                    : 'Em rota rodoviária ao vivo'}
                </p>
                <p className="text-sm font-semibold text-zinc-900 truncate">
                  {activeOrder.itemComida}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onChangeTab('acompanhar')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Acompanhar GPS ao vivo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Hero + Isolated Search Input */}
        <section className="rounded-2xl bg-white border border-zinc-200 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold tracking-wide text-rose-600">
                  Olá, {currentUser.nome} · Sabores intermunicipais
                </p>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-zinc-950 text-balance leading-[1.12]">
                  Peça comidas e produtos típicos direto de outra cidade
                </h1>
                <p className="text-sm text-zinc-600 max-w-xl leading-relaxed">
                  Escolha iguarias regionais, selecione um viajante na sua rota e finalize o pedido com frete transparente.
                </p>
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="O que você quer comer de outra cidade?"
                    aria-label="O que você quer comer de outra cidade?"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-zinc-300 bg-zinc-50 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-rose-600 focus:bg-white transition-colors"
                  />
                </div>

                <div
                  className="flex items-center gap-2 flex-wrap"
                  role="tablist"
                  aria-label="Categorias rápidas"
                >
                  {CATEGORIES.map((category) => {
                    const isActive = selectedCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setSelectedCategory(category)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'bg-rose-600 text-white'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 relative min-h-[200px] lg:min-h-full bg-zinc-100">
              <ResilientImage
                src={HERO_SPREAD_IMAGE}
                alt="Iguarias artesanais brasileiras embaladas para viagem"
                className="w-full h-full object-cover"
                fallbackLabel="Sabores Regionais"
              />
            </div>
          </div>
        </section>

        {/* Cart & Route Quick Strip */}
        <div className="rounded-xl bg-white border border-zinc-200 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-600">
            Rota ativa:{' '}
            <strong className="text-zinc-900">
              {filterOriginCity || 'Qualquer origem'} →{' '}
              {filterDestinationCity || 'Qualquer destino'}
            </strong>{' '}
            <button
              type="button"
              onClick={() => onChangeTab('viajantes')}
              className="ml-2 font-semibold text-rose-600 hover:underline"
            >
              Alterar cidades e ver viajantes
            </button>
          </div>

          <button
            type="button"
            onClick={() => onChangeTab('calculadora')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>
              {cartCount > 0
                ? `Ir para Calculadora (${cartCount} · ${formatBRL(cartSubtotal)})`
                : 'Abrir Calculadora & Encomenda'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Regional Food Catalog */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-zinc-950">
                Cardápio regional na rota
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {filteredProducts.length} especialidade(s) disponível(is) para encomendar
              </p>
            </div>
            {(searchQuery || selectedCategory !== 'Todos') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('Todos');
                }}
                className="text-xs font-semibold text-rose-600 hover:underline whitespace-nowrap shrink-0"
              >
                Limpar filtros
              </button>
            )}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-xl bg-white border border-zinc-200 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-zinc-900">
                Nenhum item encontrado para &quot;{searchQuery}&quot;
              </p>
              <p className="text-xs text-zinc-500">
                Tente buscar por queijo, cuca, trufas, café ou selecione outra categoria.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProducts.map((product) => {
                const inCart = cart.find((i) => i.productId === product.id);
                return (
                  <article
                    key={product.id}
                    className="rounded-xl bg-white border border-zinc-200 overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-[4/3] bg-zinc-100 overflow-hidden">
                        <ResilientImage
                          src={product.imageUrl}
                          alt={product.name}
                          className="w-full h-full object-cover"
                          fallbackLabel={product.name}
                        />
                      </div>
                      <div className="p-4 space-y-1.5">
                        <p className="text-[11px] font-medium text-zinc-500 truncate">
                          {product.originCity} - {product.originState} ·{' '}
                          {product.category}
                        </p>
                        <h3 className="text-sm font-semibold text-zinc-950 leading-snug line-clamp-2">
                          {product.name}
                        </h3>
                        <p className="text-xs text-zinc-500 line-clamp-2 leading-relaxed">
                          {product.description}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-base font-bold font-mono-tabular text-zinc-950">
                          {formatBRL(product.price)}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate max-w-[14ch]">
                          {product.originShop}
                        </p>
                      </div>

                      {inCart ? (
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onUpdateCartQty(product.id, -1)}
                            aria-label={`Remover uma unidade de ${product.name}`}
                            className="w-7 h-7 rounded-md bg-white border border-zinc-200 flex items-center justify-center text-zinc-700 hover:bg-zinc-100"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-5 text-center text-xs font-mono-tabular font-semibold text-zinc-900">
                            {inCart.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAddToCart(product)}
                            aria-label={`Adicionar mais uma unidade de ${product.name}`}
                            className="w-7 h-7 rounded-md bg-rose-600 text-white flex items-center justify-center hover:bg-rose-700"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddToCart(product)}
                          className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
                        >
                          Adicionar
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }
);

interface BuyerTravelersTabProps {
  activeTrips: TravelerTrip[];
  routeTrips: TravelerTrip[];
  selectedTrip: TravelerTrip | null;
  filterOriginCity: string;
  filterDestinationCity: string;
  showAllTripsOnFeed: boolean;
  onChangeOriginCity: (city: string) => void;
  onChangeDestinationCity: (city: string) => void;
  onSwapCities: () => void;
  onToggleShowAll: () => void;
  onSelectTrip: (trip: TravelerTrip) => void;
  onGoToCalculator: () => void;
  onSwitchToDriverMode: (openNewTripForm?: boolean) => void;
}

const BuyerTravelersTab = React.memo<BuyerTravelersTabProps>(
  ({
    activeTrips,
    routeTrips,
    selectedTrip,
    filterOriginCity,
    filterDestinationCity,
    showAllTripsOnFeed,
    onChangeOriginCity,
    onChangeDestinationCity,
    onSwapCities,
    onToggleShowAll,
    onSelectTrip,
    onGoToCalculator,
    onSwitchToDriverMode,
  }) => {
    const selectedRoute = useMemo(
      () =>
        buildDynamicCorridor(
          filterOriginCity || 'São Paulo - SP',
          filterDestinationCity || 'São Bento do Sul - SC'
        ),
      [filterOriginCity, filterDestinationCity]
    );

    return (
      <div className="space-y-6">
        <section className="rounded-2xl bg-white border border-zinc-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-zinc-950">
                Viajantes disponíveis na rota
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                {showAllTripsOnFeed
                  ? `Mostrando todas as ${activeTrips.length} viagem(ns) ativa(s) em SC, PR, RS, SP e RJ`
                  : `${filterOriginCity || 'Qualquer origem'} → ${filterDestinationCity || 'Qualquer destino'} · ${selectedRoute.highwayName} · ${selectedRoute.distanceKm} km`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {activeTrips.length > 0 && (
                <button
                  type="button"
                  onClick={onToggleShowAll}
                  className="text-xs font-semibold text-zinc-600 hover:text-zinc-900 underline underline-offset-4 whitespace-nowrap"
                >
                  {showAllTripsOnFeed
                    ? 'Filtrar pela rota selecionada'
                    : `Ver todas (${activeTrips.length})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => onSwitchToDriverMode(true)}
                className="text-xs font-semibold text-rose-600 hover:underline whitespace-nowrap shrink-0"
              >
                + Cadastrar viagem nesta rota
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
            <CityAutocomplete
              id="buyer-filter-origin"
              label="Cidade de origem (SC, PR, RS, SP, RJ)"
              value={filterOriginCity}
              onChange={onChangeOriginCity}
              placeholder="Digite 2+ letras (ex: São Paulo)"
              allowClear
              emptyClearText="Qualquer cidade de origem"
            />

            <button
              type="button"
              onClick={onSwapCities}
              title="Inverter origem e destino"
              aria-label="Inverter origem e destino"
              className="h-11 px-3 rounded-xl border border-zinc-300 bg-zinc-50 hover:bg-zinc-100 text-zinc-700 flex items-center justify-center transition-colors shrink-0"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <CityAutocomplete
              id="buyer-filter-destination"
              label="Cidade de destino"
              value={filterDestinationCity}
              onChange={onChangeDestinationCity}
              placeholder="Digite 2+ letras (ex: Curitiba)"
              allowClear
              emptyClearText="Qualquer cidade de destino"
            />
          </div>
        </section>

        {routeTrips.length === 0 ? (
          <div className="rounded-xl bg-white border border-zinc-200 p-7 text-center space-y-3">
            <div className="w-10 h-10 rounded-lg bg-zinc-100 text-zinc-600 flex items-center justify-center mx-auto">
              <Car className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-zinc-900">
                Nenhuma viagem disponível nessa rota ainda
              </h3>
              <p className="text-xs text-zinc-500 max-w-md mx-auto leading-relaxed">
                Ainda não há viajantes cadastrados para{' '}
                {filterOriginCity || 'esta origem'} →{' '}
                {filterDestinationCity || 'este destino'}. Você pode publicar seu pedido na fila ou cadastrar a primeira viagem agora.
              </p>
            </div>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              {activeTrips.length > 0 && !showAllTripsOnFeed && (
                <button
                  type="button"
                  onClick={onToggleShowAll}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800 text-xs font-semibold transition-colors"
                >
                  <span>Ver todas as {activeTrips.length} viagens</span>
                </button>
              )}
              <button
                type="button"
                onClick={onGoToCalculator}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors"
              >
                <span>Publicar pedido na calculadora</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {routeTrips.map((trip) => {
              const isSelected = selectedTrip?.id === trip.id;
              const initials = trip.driverName
                .split(' ')
                .filter(Boolean)
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={trip.id}
                  className={`rounded-xl bg-white p-5 transition-colors border flex flex-col justify-between ${
                    isSelected
                      ? 'border-rose-600 ring-1 ring-rose-600/20'
                      : 'border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full border border-zinc-200 bg-zinc-100 flex items-center justify-center shrink-0">
                          <span className="text-xs font-bold text-zinc-800">
                            {initials || 'VJ'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-900 truncate">
                            {trip.driverName}
                          </p>
                          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                            <span className="font-mono-tabular font-medium text-zinc-700">
                              {trip.driverRating.toFixed(1)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {trip.hasThermalBag
                                ? 'Bolsa térmica'
                                : 'Sem bolsa térmica'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-zinc-500">
                          Ajuda combustível
                        </p>
                        <p className="text-base font-bold font-mono-tabular text-zinc-950">
                          {formatBRL(trip.fuelShare)}
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-zinc-100 mt-4 pt-3.5 space-y-2 text-xs text-zinc-600">
                      <p className="font-medium text-zinc-800 truncate">
                        {trip.origem} → {trip.destino}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-zinc-400" />
                          <span>
                            Saída {trip.departureTime} · Chega{' '}
                            <strong className="font-semibold text-zinc-900">
                              {trip.estimatedArrivalTime}
                            </strong>
                          </span>
                        </span>
                        <span className="font-mono-tabular text-zinc-500">
                          {trip.spotsLeft} vagas
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Car className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span className="truncate">{trip.vehicle}</span>
                        </span>
                        {trip.driverPhone && (
                          <span className="inline-flex items-center gap-1 text-zinc-500 shrink-0">
                            <Phone className="w-3 h-3" />
                            <span>{trip.driverPhone}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectTrip(trip);
                      onGoToCalculator();
                    }}
                    className={`mt-4 w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                      isSelected
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-zinc-900 text-white hover:bg-zinc-800'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Selecionado · Ir para Calculadora</span>
                      </>
                    ) : (
                      <span>Selecionar e calcular pedido</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }
);

const BuyerViewInner: React.FC<BuyerViewProps> = ({
  currentUser,
  activeTab,
  onChangeTab,
  trips,
  orders,
  activeOrder,
  onSelectOrder,
  onPlaceOrder,
  speedMultiplier,
  onToggleRunning,
  onToggleSpeed,
  onScrubProgress,
  onSwitchToDriverMode,
}) => {
  const [filterOriginCity, setFilterOriginCity] = useState('São Paulo - SP');
  const [filterDestinationCity, setFilterDestinationCity] = useState(
    'São Bento do Sul - SC'
  );
  const [showAllTripsOnFeed, setShowAllTripsOnFeed] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);

  const activeTrips = useMemo(
    () =>
      trips.filter(
        (t) => t.status !== 'cancelada' && t.status !== 'concluida'
      ),
    [trips]
  );

  const routeTrips = useMemo(() => {
    if (showAllTripsOnFeed) return activeTrips;
    if (!filterOriginCity && !filterDestinationCity) return activeTrips;

    return activeTrips.filter((t) => {
      const fit = evaluateOrderRouteFit({
        orderOrigin: filterOriginCity || t.origem,
        orderDestination: filterDestinationCity || t.destino,
        orderDeviationKm: 0,
        driverOrigin: t.origem,
        driverDestination: t.destino,
        maxDeviationKm: MAX_HIGHWAY_DEVIATION_KM,
      });
      return fit.isOnRoute;
    });
  }, [
    activeTrips,
    filterOriginCity,
    filterDestinationCity,
    showAllTripsOnFeed,
  ]);

  const selectedTrip = useMemo(() => {
    if (routeTrips.length === 0) return null;
    return routeTrips.find((t) => t.id === selectedTripId) || routeTrips[0];
  }, [routeTrips, selectedTripId]);

  const addToCart = useCallback((product: FoodProduct) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          originShop: product.originShop,
          originCity: product.originCity,
          unitPrice: product.price,
          quantity: 1,
          imageUrl: product.imageUrl,
        },
      ];
    });
  }, []);

  const updateCartQty = useCallback((productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleFilterOriginChange = useCallback((nextCity: string) => {
    setFilterOriginCity(nextCity);
    setShowAllTripsOnFeed(false);
  }, []);

  const handleFilterDestinationChange = useCallback((nextCity: string) => {
    setFilterDestinationCity(nextCity);
    setShowAllTripsOnFeed(false);
  }, []);

  const handleSwapFilterCities = useCallback(() => {
    setFilterOriginCity((prevOrig) => {
      setFilterDestinationCity(prevOrig);
      return filterDestinationCity;
    });
  }, [filterDestinationCity]);

  const handleSelectTrip = useCallback((trip: TravelerTrip) => {
    setSelectedTripId(trip.id);
    if (trip.origem) setFilterOriginCity(trip.origem);
    if (trip.destino) setFilterDestinationCity(trip.destino);
  }, []);

  // TRUE CONDITIONAL TAB RENDERING: Only mount the active tab in DOM
  if (activeTab === 'acompanhar') {
    if (!activeOrder) {
      return (
        <section className="rounded-2xl bg-white border border-zinc-200 p-10 sm:p-14 text-center max-w-2xl mx-auto my-6 space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-zinc-950">
              Você ainda não tem pedidos
            </h2>
            <p className="text-sm text-zinc-500 max-w-md mx-auto leading-relaxed">
              Escolha comidas típicas de outra cidade ou informe uma encomenda personalizada na rota para acompanhar o trajeto por GPS em tempo real.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onChangeTab('explorar')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors"
            >
              <span>Fazer primeiro pedido</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      );
    }

    const orderTrip = trips.find((t) => t.id === activeOrder.tripId);
    const orderOrigin = orderTrip?.origem || activeOrder.originCityLabel;
    const orderDest = orderTrip?.destino || activeOrder.destinationCityLabel;
    const orderCorridor = buildDynamicCorridor(
      orderOrigin,
      orderDest,
      activeOrder.routeId
    );

    return (
      <OrderTrackingPanel
        order={activeOrder}
        allOrders={orders}
        onSelectOrder={onSelectOrder}
        corridor={orderCorridor}
        trip={orderTrip}
        speedMultiplier={speedMultiplier}
        onToggleRunning={onToggleRunning}
        onToggleSpeed={onToggleSpeed}
        onScrubProgress={onScrubProgress}
        onBackToExplore={() => onChangeTab('explorar')}
        onSwitchToDriverMode={() => onSwitchToDriverMode(false)}
      />
    );
  }

  if (activeTab === 'viajantes') {
    return (
      <BuyerTravelersTab
        activeTrips={activeTrips}
        routeTrips={routeTrips}
        selectedTrip={selectedTrip}
        filterOriginCity={filterOriginCity}
        filterDestinationCity={filterDestinationCity}
        showAllTripsOnFeed={showAllTripsOnFeed}
        onChangeOriginCity={handleFilterOriginChange}
        onChangeDestinationCity={handleFilterDestinationChange}
        onSwapCities={handleSwapFilterCities}
        onToggleShowAll={() => setShowAllTripsOnFeed((v) => !v)}
        onSelectTrip={handleSelectTrip}
        onGoToCalculator={() => onChangeTab('calculadora')}
        onSwitchToDriverMode={onSwitchToDriverMode}
      />
    );
  }

  if (activeTab === 'calculadora') {
    return (
      <OrderCheckoutForm
        cart={cart}
        onUpdateCartQty={updateCartQty}
        initialOriginCity={filterOriginCity}
        initialDestinationCity={filterDestinationCity}
        selectedTrip={selectedTrip}
        onPlaceOrder={onPlaceOrder}
        onClearCart={clearCart}
        onSwitchToDriverMode={() => onSwitchToDriverMode(true)}
        onSwitchToTravelers={() => onChangeTab('viajantes')}
      />
    );
  }

  return (
    <BuyerExploreTab
      currentUser={currentUser}
      activeOrder={activeOrder}
      cart={cart}
      filterOriginCity={filterOriginCity}
      filterDestinationCity={filterDestinationCity}
      onAddToCart={addToCart}
      onUpdateCartQty={updateCartQty}
      onChangeTab={onChangeTab}
    />
  );
};

export const BuyerView = React.memo(BuyerViewInner);
