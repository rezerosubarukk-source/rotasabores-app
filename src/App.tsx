/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertTriangle, CarFront, LogOut, RefreshCw, ShoppingBag, X } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BuyerView, type BuyerTab } from './components/BuyerView';
import { DriverView } from './components/DriverView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { resolveRouteCities } from './services/ibgeCities';
import {
  acceptOrderRecord,
  buildFallbackProfileFromSession,
  createOrderRecord,
  createTripRecord,
  deleteTripRecord,
  extractSupabaseError,
  fetchOrCreateUserProfile,
  fetchOrders,
  fetchTrips,
  getSupabaseEnvDiagnostics,
  isSupabaseConfigured,
  signOutUser,
  subscribeToMarketplaceChanges,
  supabase,
  updateOrderDeliveryRecord,
  updateUserProfile,
  type SupabaseErrorDetail,
} from './lib/supabase';
import type {
  CartItem,
  DeliveryOrder,
  OrderStage,
  ProfileMode,
  TravelerTrip,
  UserProfile,
} from './types/marketplace';
import {
  calculateTransparentFees,
  generateFourDigitPin,
} from './utils/fees';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [dbError, setDbError] = useState<SupabaseErrorDetail | null>(null);

  const [profileMode, setProfileMode] = useState<ProfileMode>('buyer');
  const [buyerTab, setBuyerTab] = useState<BuyerTab>('explorar');
  const [isDocumentVisible, setIsDocumentVisible] = useState<boolean>(
    () => typeof document === 'undefined' || document.visibilityState === 'visible'
  );
  const [trips, setTrips] = useState<TravelerTrip[]>([]);
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [driverOnline, setDriverOnline] = useState<boolean>(true);
  const [driverOriginCity, setDriverOriginCity] = useState<string>(
    'São Paulo - SP'
  );
  const [driverDestinationCity, setDriverDestinationCity] = useState<string>(
    'São Bento do Sul - SC'
  );
  const [showNewTripForm, setShowNewTripForm] = useState<boolean>(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 3>(1);

  // Sync dark mode class cleanly with profile mode
  useEffect(() => {
    const root = document.documentElement;
    if (session && profileMode === 'driver') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profileMode, session]);

  // Listen to Supabase Auth session
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setAuthLoading(false);
      })
      .catch(() => {
        if (mounted) setAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession);
        if (!nextSession) {
          setCurrentUser(null);
          setTrips([]);
          setOrders([]);
          setActiveOrderId(null);
        }
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const refreshMarketplaceData = useCallback(async () => {
    if (!session) return;
    const [tripsRes, ordersRes] = await Promise.allSettled([
      fetchTrips(),
      fetchOrders(),
    ]);

    const errors: SupabaseErrorDetail[] = [];

    if (tripsRes.status === 'fulfilled') {
      setTrips(tripsRes.value);
    } else {
      errors.push(
        extractSupabaseError(
          tripsRes.reason,
          'Erro ao carregar viagens do Supabase.',
          'tabela public.viagens'
        )
      );
    }

    if (ordersRes.status === 'fulfilled') {
      setOrders(ordersRes.value);
    } else {
      errors.push(
        extractSupabaseError(
          ordersRes.reason,
          'Erro ao carregar pedidos do Supabase.',
          'tabela public.pedidos'
        )
      );
    }

    if (errors.length === 0) {
      setDbError(null);
    } else if (errors.length === 1) {
      setDbError(errors[0]);
    } else {
      setDbError({
        source: errors.map((e) => e.source).filter(Boolean).join(' + '),
        message: errors.map((e) => e.message).join(' | '),
        details: errors.map((e) => e.details).filter(Boolean).join(' | ') || null,
        hint: errors.map((e) => e.hint).filter(Boolean).join(' | ') || null,
        code: errors.map((e) => e.code).filter(Boolean).join(', ') || null,
      });
    }
  }, [session]);

  const handleAuthenticated = useCallback((nextSession: Session) => {
    setSession(nextSession);
    setCurrentUser(buildFallbackProfileFromSession(nextSession));
    setDbError(null);
  }, []);

  // Load profile (with auto-upsert), trips, orders & subscribe to Realtime when signed in
  useEffect(() => {
    if (!session) return;
    let active = true;

    // Immediately ensure UI has a fallback profile without blocking navigation
    setCurrentUser((prev) => prev || buildFallbackProfileFromSession(session));

    const initUserAndData = async () => {
      setDataLoading(true);
      let profileError: SupabaseErrorDetail | null = null;
      try {
        const profile = await fetchOrCreateUserProfile(session);
        if (!active) return;
        setCurrentUser(profile);
      } catch (err) {
        if (!active) return;
        profileError = extractSupabaseError(
          err,
          'Erro ao sincronizar perfil na tabela public.usuarios.',
          'tabela public.usuarios'
        );
      }

      try {
        await refreshMarketplaceData();
      } finally {
        if (active) {
          if (profileError) {
            setDbError((prev) => prev || profileError);
          }
          setDataLoading(false);
        }
      }
    };

    initUserAndData();

    const unsubscribe = subscribeToMarketplaceChanges(() => {
      refreshMarketplaceData();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [session, refreshMarketplaceData]);

  useEffect(() => {
    const handleVisibility = () => {
      setIsDocumentVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const effectiveUser = useMemo(
    () =>
      currentUser || (session ? buildFallbackProfileFromSession(session) : null),
    [currentUser, session]
  );

  const myBuyerOrders = useMemo(() => {
    if (!effectiveUser) return [];
    return orders.filter((o) => o.compradorId === effectiveUser.id);
  }, [orders, effectiveUser]);

  const confirmedEarnings = useMemo(() => {
    if (!effectiveUser) return 0;
    return orders
      .filter(
        (o) =>
          o.stage === 'delivered' &&
          (o.motoristaId === effectiveUser.id || o.motoristaId === null)
      )
      .reduce((sum, o) => sum + o.driverNetEarnings, 0);
  }, [orders, effectiveUser]);

  const activeBuyerOrder = useMemo(() => {
    const source = myBuyerOrders.length > 0 ? myBuyerOrders : orders;
    if (source.length === 0) return null;
    if (activeOrderId) {
      const found = source.find((o) => o.id === activeOrderId);
      if (found) return found;
    }
    return source.find((o) => o.stage !== 'delivered') || source[0] || null;
  }, [myBuyerOrders, orders, activeOrderId]);

  const activeDriverOrder = useMemo(() => {
    if (!effectiveUser) return null;
    return (
      orders.find(
        (o) =>
          o.motoristaId === effectiveUser.id &&
          (o.stage === 'on_highway' ||
            o.stage === 'arriving' ||
            o.stage === 'picked_up' ||
            o.stage === 'accepted')
      ) || null
    );
  }, [orders, effectiveUser]);

  const isMapVisible =
    (profileMode === 'buyer' &&
      buyerTab === 'acompanhar' &&
      Boolean(activeBuyerOrder && activeBuyerOrder.stage !== 'delivered')) ||
    (profileMode === 'driver' &&
      Boolean(activeDriverOrder && activeDriverOrder.stage !== 'delivered'));

  const hasRunningGps = useMemo(
    () =>
      orders.some(
        (o) =>
          o.isGpsRunning &&
          (o.stage === 'on_highway' || o.stage === 'arriving') &&
          o.highwayProgress < 100
      ),
    [orders]
  );

  // Live GPS car movement runs ONLY while the map tab is mounted & visible
  useEffect(() => {
    if (!isMapVisible || !hasRunningGps || !isDocumentVisible) {
      return;
    }

    const timer = window.setInterval(() => {
      setOrders((prev) => {
        let changed = false;
        const next = prev.map((order) => {
          if (
            !order.isGpsRunning ||
            (order.stage !== 'on_highway' && order.stage !== 'arriving') ||
            order.highwayProgress >= 100
          ) {
            return order;
          }
          changed = true;
          const step = 0.45 * speedMultiplier;
          const nextProgress = Math.min(100, order.highwayProgress + step);
          const nextStage: OrderStage =
            nextProgress >= 85 ? 'arriving' : 'on_highway';

          return {
            ...order,
            highwayProgress: nextProgress,
            stage: nextStage,
            isGpsRunning: nextProgress < 100,
          };
        });
        return changed ? next : prev;
      });
    }, 240);

    return () => window.clearInterval(timer);
  }, [isMapVisible, hasRunningGps, isDocumentVisible, speedMultiplier]);

  const handleUpdateProfile = async (updates: {
    telefoneWhatsapp: string;
    temBolsaTermica: boolean;
    veiculo: string;
  }) => {
    if (!effectiveUser) return;
    try {
      setDbError(null);
      await updateUserProfile(effectiveUser.id, {
        nome: effectiveUser.nome,
        email: effectiveUser.email,
        ...updates,
      });
      setCurrentUser((prev) =>
        prev ? { ...prev, ...updates } : { ...effectiveUser, ...updates }
      );
    } catch (err) {
      setDbError(
        extractSupabaseError(
          err,
          'Erro ao atualizar perfil no banco.',
          'tabela public.usuarios'
        )
      );
      throw err;
    }
  };

  const handleCreateTrip = async (payload: {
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
  }) => {
    if (!effectiveUser) return;
    try {
      setDbError(null);
      await createTripRecord({
        motoristaId: effectiveUser.id,
        routeId: payload.routeId,
        origem: payload.origem,
        destino: payload.destino,
        dataViagem: payload.dataViagem,
        departureTime: payload.departureTime,
        estimatedArrivalTime: payload.estimatedArrivalTime,
        spotsLeft: payload.spotsLeft,
        fuelShare: payload.fuelShare,
        status: driverOnline ? 'online' : 'agendada',
      });
      setDriverOriginCity(payload.origem);
      setDriverDestinationCity(payload.destino);
      setDriverOnline(true);
      await refreshMarketplaceData();
    } catch (err) {
      setDbError(
        extractSupabaseError(
          err,
          'Erro ao cadastrar viagem.',
          'tabela public.viagens'
        )
      );
      throw err;
    }
  };

  const handleDeleteTrip = async (tripId: string) => {
    try {
      setDbError(null);
      await deleteTripRecord(tripId);
      await refreshMarketplaceData();
    } catch (err) {
      setDbError(
        extractSupabaseError(
          err,
          'Erro ao remover viagem.',
          'tabela public.viagens'
        )
      );
    }
  };

  const handlePlaceOrder = async (payload: {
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
  }) => {
    if (!effectiveUser) return;
    try {
      setDbError(null);
      const fees = calculateTransparentFees({
        foodTotal: payload.foodTotal,
        baseFuelHelp: payload.baseFuelHelp,
        pickupDeviationKm: payload.pickupDeviationKm,
        deliveryDistanceKm: payload.deliveryDistanceKm,
        driverTip: payload.driverTip,
      });
      const { originLabel } = resolveRouteCities(payload.routeId);
      const codigoPedido = `RS-${Math.floor(1000 + Math.random() * 8999)}`;
      const itemComidaSummary = payload.items
        .map((i) => `${i.quantity}x ${i.name}`)
        .join(', ');

      const newOrderId = await createOrderRecord({
        codigoPedido,
        compradorId: effectiveUser.id,
        viagemId: payload.trip ? payload.trip.id : null,
        motoristaId: payload.trip ? payload.trip.motoristaId : null,
        routeId: payload.routeId,
        itemComida: itemComidaSummary,
        items: payload.items,
        feeBreakdown: {
          baseFuelHelp: fees.baseFuelHelp,
          pickupDeviationKm: fees.pickupDeviationKm,
          pickupDeviationFee: fees.pickupDeviationFee,
          deliveryDistanceKm: fees.deliveryDistanceKm,
          deliveryDistanceFee: fees.deliveryDistanceFee,
          fuelHelpTotal: fees.fuelHelpTotal,
          driverTip: fees.driverTip,
        },
        localRetirada: payload.pickupLocation || originLabel,
        enderecoEntrega: payload.destinationAddress,
        valorProduto: fees.foodTotal,
        taxaEntregador: fees.driverNetEarnings,
        taxaApp: fees.platformFee,
        valorTotal: fees.buyerTotal,
        distanciaDesvioKm: fees.totalDeviationKm,
      });

      await refreshMarketplaceData();
      setActiveOrderId(newOrderId);
      setBuyerTab('acompanhar');
      window.scrollTo({ top: 0 });
    } catch (err) {
      setDbError(
        extractSupabaseError(
          err,
          'Erro ao criar pedido.',
          'tabela public.pedidos'
        )
      );
      throw err;
    }
  };

  const handleAcceptOrder = async (orderId: string, trip: TravelerTrip) => {
    if (!effectiveUser) return;
    try {
      setDbError(null);
      await acceptOrderRecord({
        orderId,
        tripId: trip.id,
        motoristaId: effectiveUser.id,
      });
      setActiveOrderId(orderId);
      await refreshMarketplaceData();
    } catch (err) {
      setDbError(
        extractSupabaseError(
          err,
          'Erro ao aceitar entrega.',
          'tabela public.pedidos'
        )
      );
    }
  };

  const handleUpdateOrderStage = async (
    orderId: string,
    nextStage: OrderStage
  ) => {
    const current = orders.find((o) => o.id === orderId);
    let nextProgress = current?.highwayProgress ?? 0;
    if (nextStage === 'picked_up') nextProgress = Math.max(nextProgress, 8);
    if (nextStage === 'arriving') nextProgress = Math.max(nextProgress, 88);

    try {
      setDbError(null);
      await updateOrderDeliveryRecord(orderId, {
        stage: nextStage,
        highwayProgress: nextProgress,
      });
      await refreshMarketplaceData();
    } catch (err) {
      setDbError(
        extractSupabaseError(
          err,
          'Erro ao atualizar etapa.',
          'tabela public.pedidos'
        )
      );
    }
  };

  const handleStartGpsTrip = async (orderId: string) => {
    const current = orders.find((o) => o.id === orderId);
    const pin = current?.confirmationPin || generateFourDigitPin();
    const nextProgress = Math.max(12, current?.highwayProgress ?? 0);

    try {
      setDbError(null);
      await updateOrderDeliveryRecord(orderId, {
        stage: 'on_highway',
        isGpsRunning: true,
        highwayProgress: nextProgress,
        confirmationPin: pin,
      });
      setActiveOrderId(orderId);
      await refreshMarketplaceData();
    } catch (err) {
      setDbError(
        extractSupabaseError(
          err,
          'Erro ao iniciar viagem no GPS.',
          'tabela public.pedidos'
        )
      );
    }
  };

  const handleToggleRunningForActive = async (targetOrderId?: string) => {
    const idToUpdate = targetOrderId || activeBuyerOrder?.id;
    if (!idToUpdate) return;
    const current = orders.find((o) => o.id === idToUpdate);
    if (!current) return;

    const willRun = !current.isGpsRunning;
    const nextStage =
      willRun && (current.stage === 'accepted' || current.stage === 'picked_up')
        ? 'on_highway'
        : current.stage;
    const nextPin =
      willRun && !current.confirmationPin
        ? generateFourDigitPin()
        : current.confirmationPin || undefined;

    setOrders((prev) =>
      prev.map((o) =>
        o.id === idToUpdate
          ? {
              ...o,
              isGpsRunning: willRun,
              stage: nextStage,
              confirmationPin: nextPin || o.confirmationPin,
            }
          : o
      )
    );

    try {
      await updateOrderDeliveryRecord(idToUpdate, {
        isGpsRunning: willRun,
        stage: nextStage,
        ...(nextPin ? { confirmationPin: nextPin } : {}),
      });
    } catch (err) {
      setDbError(
        extractSupabaseError(
          err,
          'Erro ao atualizar GPS no banco.',
          'tabela public.pedidos'
        )
      );
    }
  };

  const handleScrubProgress = (
    targetOrderId: string | undefined,
    nextProgress: number
  ) => {
    if (!targetOrderId) return;
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== targetOrderId) return o;
        let nextStage = o.stage;
        if (nextProgress >= 85 && o.stage !== 'delivered') {
          nextStage = 'arriving';
        } else if (nextProgress > 5 && o.stage !== 'delivered') {
          nextStage = 'on_highway';
        }
        return {
          ...o,
          highwayProgress: nextProgress,
          stage: nextStage,
        };
      })
    );
  };

  const handleVerifyDeliveryPin = async (
    orderId: string,
    pinInput: string
  ): Promise<{ ok: boolean; message: string }> => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) {
      return { ok: false, message: 'Pedido não encontrado.' };
    }
    if (!target.confirmationPin) {
      return {
        ok: false,
        message: 'Inicie a viagem no GPS para gerar o código.',
      };
    }
    if (pinInput.trim() !== target.confirmationPin) {
      return {
        ok: false,
        message: 'Código incorreto. Confira os 4 dígitos com o comprador.',
      };
    }

    try {
      setDbError(null);
      await updateOrderDeliveryRecord(orderId, {
        stage: 'delivered',
        highwayProgress: 100,
        isGpsRunning: false,
      });
      await refreshMarketplaceData();
      return {
        ok: true,
        message: 'Entrega confirmada no banco de dados! Repasse contabilizado.',
      };
    } catch (err) {
      const detail = extractSupabaseError(
        err,
        'Erro ao confirmar entrega.',
        'tabela public.pedidos'
      );
      setDbError(detail);
      return { ok: false, message: detail.message };
    }
  };

  const handleNavClick = (section: BuyerTab) => {
    setProfileMode('buyer');
    setBuyerTab(section);
    window.scrollTo({ top: 0 });
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#f7f7f8] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-zinc-600">
          Verificando sessão...
        </p>
      </div>
    );
  }

  if (!isSupabaseConfigured || !session || !effectiveUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-zinc-200 dark:border-slate-800 bg-white dark:bg-[#0D131F] transition-colors">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setProfileMode('buyer');
              setBuyerTab('explorar');
            }}
            className="text-lg font-extrabold tracking-tight font-display text-zinc-950 dark:text-white whitespace-nowrap shrink-0"
          >
            RotaSabores
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600 dark:text-slate-300"
            aria-label="Navegação principal"
          >
            <button
              type="button"
              onClick={() => handleNavClick('explorar')}
              className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                profileMode === 'buyer' && buyerTab === 'explorar'
                  ? 'text-zinc-950 font-semibold underline underline-offset-4'
                  : ''
              }`}
            >
              Explorar
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('viajantes')}
              className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                profileMode === 'buyer' && buyerTab === 'viajantes'
                  ? 'text-zinc-950 font-semibold underline underline-offset-4'
                  : ''
              }`}
            >
              Viajantes
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('acompanhar')}
              className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                profileMode === 'buyer' && buyerTab === 'acompanhar'
                  ? 'text-zinc-950 font-semibold underline underline-offset-4'
                  : ''
              }`}
            >
              Acompanhar
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('calculadora')}
              className={`hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 ${
                profileMode === 'buyer' && buyerTab === 'calculadora'
                  ? 'text-zinc-950 font-semibold underline underline-offset-4'
                  : ''
              }`}
            >
              Calculadora
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setProfileMode('buyer');
                setBuyerTab('acompanhar');
              }}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 dark:bg-emerald-500 text-white dark:text-slate-950 hover:bg-rose-700 dark:hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Meus Pedidos ({myBuyerOrders.length})
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        id="top"
        className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6"
      >
        {/* Workspace Profile Switcher Toolbar + User Session Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-2 border-b border-zinc-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center p-1 rounded-xl bg-zinc-200/75 dark:bg-[#111827] border border-zinc-200 dark:border-slate-800"
              role="tablist"
              aria-label="Alternar perfil do aplicativo"
            >
              <button
                type="button"
                role="tab"
                aria-selected={profileMode === 'buyer'}
                onClick={() => setProfileMode('buyer')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  profileMode === 'buyer'
                    ? 'bg-white text-zinc-950 border border-zinc-200'
                    : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <ShoppingBag className="w-4 h-4 text-rose-600" />
                <span>Modo Comprador</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={profileMode === 'driver'}
                onClick={() => setProfileMode('driver')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  profileMode === 'driver'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <CarFront className="w-4 h-4" />
                <span>Modo Entregador / Viajante</span>
              </button>
            </div>

            {profileMode === 'buyer' && (
              <div
                className="flex items-center gap-1.5 flex-wrap"
                role="tablist"
                aria-label="Abas do Modo Comprador"
              >
                {(
                  [
                    { id: 'explorar', label: 'Explorar' },
                    { id: 'viajantes', label: 'Viajantes' },
                    { id: 'calculadora', label: 'Calculadora' },
                    { id: 'acompanhar', label: 'Acompanhar GPS' },
                  ] as const
                ).map((tab) => {
                  const isActive = buyerTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setBuyerTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        isActive
                          ? tab.id === 'acompanhar'
                            ? 'bg-rose-600 text-white'
                            : 'bg-zinc-900 text-white'
                          : 'bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-slate-300 flex-wrap">
            <span className="truncate max-w-[24ch]">
              {effectiveUser.nome} ({effectiveUser.email})
            </span>
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => signOutUser()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-zinc-50 dark:hover:bg-slate-700 font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {dbError && (() => {
          const envDiag = getSupabaseEnvDiagnostics();
          return (
            <div
              className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 px-4 py-3.5 text-xs text-rose-900 dark:text-rose-100 flex flex-wrap items-start justify-between gap-3"
              role="alert"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5 min-w-0">
                  <p className="font-semibold">
                    Erro de banco de dados (Supabase)
                    {dbError.source ? ` · ${dbError.source}` : ''}
                    {dbError.code ? ` [${dbError.code}]` : ''}
                  </p>
                  <p className="font-mono-tabular break-words text-rose-950 dark:text-rose-50 bg-rose-100/80 dark:bg-rose-900/50 border border-rose-200 dark:border-rose-800 rounded-lg px-2.5 py-1.5">
                    <strong>error.message:</strong> {dbError.message}
                    {dbError.details && (
                      <>
                        <br />
                        <strong>error.details:</strong> {dbError.details}
                      </>
                    )}
                    {dbError.hint && (
                      <>
                        <br />
                        <strong>error.hint:</strong> {dbError.hint}
                      </>
                    )}
                  </p>
                  <p className="text-[11px] text-rose-800/90 dark:text-rose-200/90 font-mono-tabular">
                    Env: VITE_SUPABASE_URL={envDiag.urlValid ? envDiag.urlHost : `inválida (${envDiag.urlHost})`} · VITE_SUPABASE_ANON_KEY={envDiag.anonKeyValid ? `carregada (${envDiag.anonKeyLength} chars)` : `ausente/inválida (${envDiag.anonKeyLength} chars)`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => refreshMarketplaceData()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-rose-900/60 border border-rose-200 dark:border-rose-700 font-semibold text-rose-800 dark:text-rose-100 hover:bg-rose-100 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Tentar de novo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDbError(null)}
                  aria-label="Fechar alerta"
                  className="p-1.5 rounded-lg text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })()}

        {dataLoading && trips.length === 0 && orders.length === 0 && (
          <p className="text-xs text-zinc-500 dark:text-slate-400">
            Sincronizando viagens e pedidos...
          </p>
        )}

        {profileMode === 'buyer' ? (
          <BuyerView
            currentUser={effectiveUser}
            activeTab={buyerTab}
            onChangeTab={setBuyerTab}
            trips={trips}
            orders={myBuyerOrders}
            activeOrder={activeBuyerOrder}
            onSelectOrder={setActiveOrderId}
            onPlaceOrder={handlePlaceOrder}
            speedMultiplier={speedMultiplier}
            onToggleRunning={() =>
              handleToggleRunningForActive(activeBuyerOrder?.id)
            }
            onToggleSpeed={() =>
              setSpeedMultiplier((s) => (s === 1 ? 3 : 1))
            }
            onScrubProgress={(nextProgress) =>
              handleScrubProgress(activeBuyerOrder?.id, nextProgress)
            }
            onSwitchToDriverMode={(openNewTripForm) => {
              setProfileMode('driver');
              if (openNewTripForm) {
                setShowNewTripForm(true);
              }
            }}
          />
        ) : (
          <DriverView
            currentUser={effectiveUser}
            onUpdateProfile={handleUpdateProfile}
            isOnline={driverOnline}
            onToggleOnline={() => setDriverOnline((v) => !v)}
            selectedOriginCity={driverOriginCity}
            selectedDestinationCity={driverDestinationCity}
            onChangeOriginCity={setDriverOriginCity}
            onChangeDestinationCity={setDriverDestinationCity}
            trips={trips}
            showNewTripForm={showNewTripForm}
            onSetShowNewTripForm={setShowNewTripForm}
            onCreateTrip={handleCreateTrip}
            onDeleteTrip={handleDeleteTrip}
            orders={orders}
            activeDriverOrder={activeDriverOrder}
            confirmedEarnings={confirmedEarnings}
            speedMultiplier={speedMultiplier}
            onAcceptOrder={handleAcceptOrder}
            onUpdateOrderStage={handleUpdateOrderStage}
            onStartGpsTrip={handleStartGpsTrip}
            onToggleRunning={() =>
              handleToggleRunningForActive(activeDriverOrder?.id)
            }
            onToggleSpeed={() =>
              setSpeedMultiplier((s) => (s === 1 ? 3 : 1))
            }
            onScrubProgress={(nextProgress) =>
              handleScrubProgress(activeDriverOrder?.id, nextProgress)
            }
            onVerifyDeliveryPin={handleVerifyDeliveryPin}
            onSwitchToBuyerOrderForm={() => {
              setProfileMode('buyer');
              setBuyerTab('calculadora');
            }}
            onSwitchToBuyerTracking={() => {
              setProfileMode('buyer');
              setBuyerTab('acompanhar');
            }}
          />
        )}
      </main>

      <footer className="border-t border-zinc-200 dark:border-slate-800 bg-white dark:bg-[#0D131F] mt-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 dark:text-slate-400">
          <p>
            RotaSabores · Entregas gastronômicas intermunicipais com transparência de repasse.
          </p>
          <p>Dados sincronizados em tempo real via Supabase.</p>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}
