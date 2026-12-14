import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { resolveRouteCities } from '../services/ibgeCities';
import type {
  CartItem,
  DeliveryOrder,
  OrderStage,
  TravelerTrip,
  TripStatus,
  UserProfile,
} from '../types/marketplace';
import {
  CLIENT_DELIVERY_RATE_PER_KM,
  DEVIATION_RATE_PER_KM,
  MIN_DRIVER_TIP_BRL,
} from '../utils/fees';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured =
  /^https?:\/\//i.test(supabaseUrl) &&
  !supabaseUrl.includes('COLE AQUI') &&
  supabaseAnonKey.length > 20 &&
  !supabaseAnonKey.includes('COLE AQUI');

export function getSupabaseEnvDiagnostics() {
  return {
    hasUrl: Boolean(supabaseUrl),
    urlValid: /^https?:\/\//i.test(supabaseUrl) && !supabaseUrl.includes('COLE AQUI'),
    urlHost: (() => {
      try {
        return supabaseUrl ? new URL(supabaseUrl).host : 'não definida';
      } catch {
        return 'URL inválida';
      }
    })(),
    hasAnonKey: Boolean(supabaseAnonKey),
    anonKeyValid: supabaseAnonKey.length > 20 && !supabaseAnonKey.includes('COLE AQUI'),
    anonKeyLength: supabaseAnonKey.length,
  };
}

export interface SupabaseErrorDetail {
  source?: string;
  message: string;
  details?: string | null;
  hint?: string | null;
  code?: string | null;
}

export class SupabaseOperationError extends Error {
  details: string | null;
  hint: string | null;
  code: string | null;
  source?: string;

  constructor(
    err: {
      message?: string;
      details?: string | null;
      hint?: string | null;
      code?: string | null;
    },
    source?: string
  ) {
    super(err.message || 'Erro desconhecido no Supabase.');
    this.name = 'SupabaseOperationError';
    this.details = err.details ?? null;
    this.hint = err.hint ?? null;
    this.code = err.code ?? null;
    this.source = source;
  }
}

export function extractSupabaseError(
  err: unknown,
  fallbackMessage = 'Erro ao comunicar com o Supabase.',
  source?: string
): SupabaseErrorDetail {
  if (err instanceof SupabaseOperationError) {
    return {
      source: err.source || source,
      message: err.message || fallbackMessage,
      details: err.details,
      hint: err.hint,
      code: err.code,
    };
  }
  if (err && typeof err === 'object') {
    const raw = err as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
      error_description?: unknown;
    };
    const msg =
      typeof raw.message === 'string' && raw.message.trim()
        ? raw.message
        : typeof raw.error_description === 'string' && raw.error_description.trim()
        ? raw.error_description
        : fallbackMessage;
    return {
      source,
      message: msg,
      details: typeof raw.details === 'string' && raw.details ? raw.details : null,
      hint: typeof raw.hint === 'string' && raw.hint ? raw.hint : null,
      code: typeof raw.code === 'string' && raw.code ? raw.code : null,
    };
  }
  return {
    source,
    message: typeof err === 'string' && err ? err : fallbackMessage,
    details: null,
    hint: null,
    code: null,
  };
}

function isRecoverableSchemaOrJoinError(error: {
  code?: string | null;
  message?: string | null;
  details?: string | null;
}): boolean {
  const code = String(error.code || '').toUpperCase();
  const text = `${error.message || ''} ${error.details || ''}`.toLowerCase();
  return (
    code === 'PGRST200' ||
    code === 'PGRST201' ||
    code === 'PGRST204' ||
    code === '42703' ||
    text.includes('relationship') ||
    text.includes('schema cache') ||
    text.includes('does not exist') && text.includes('column') ||
    text.includes('could not find')
  );
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

function requireClient(): SupabaseClient {
  if (!supabase) {
    const diag = getSupabaseEnvDiagnostics();
    throw new SupabaseOperationError(
      {
        message:
          'Variáveis VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY ausentes ou inválidas.',
        details: `URL=${diag.urlHost} (válida=${diag.urlValid ? 'sim' : 'não'}), ANON_KEY_LEN=${diag.anonKeyLength} (válida=${diag.anonKeyValid ? 'sim' : 'não'})`,
        hint: 'Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env ou nas variáveis de ambiente do projeto.',
        code: 'ENV_MISSING',
      },
      'configuração do Supabase'
    );
  }
  return supabase;
}

// Stage mapping between UI OrderStage and Supabase status_entrega column
export function stageToDbStatus(stage: OrderStage): string {
  switch (stage) {
    case 'pending_driver':
      return 'aguardando_viajante';
    case 'accepted':
      return 'pedido_aceito';
    case 'picked_up':
      return 'retirado_local';
    case 'on_highway':
      return 'na_estrada';
    case 'arriving':
      return 'chegando_destino';
    case 'delivered':
      return 'entregue';
  }
}

export function dbStatusToStage(status: string): OrderStage {
  switch (status) {
    case 'aguardando_viajante':
      return 'pending_driver';
    case 'pedido_aceito':
      return 'accepted';
    case 'retirado_local':
      return 'picked_up';
    case 'na_estrada':
      return 'on_highway';
    case 'chegando_destino':
      return 'arriving';
    case 'entregue':
      return 'delivered';
    default:
      return 'pending_driver';
  }
}

// Format timestamp cleanly
function formatPtTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

// ============================================================================
// Auth & User Profile
// ============================================================================

export function buildFallbackProfileFromSession(
  session: Session
): UserProfile {
  const user = session.user;
  const meta = user.user_metadata || {};
  const fallbackName =
    typeof meta.nome === 'string' && meta.nome.trim()
      ? meta.nome.trim()
      : user.email?.split('@')[0] || 'Usuário';

  return {
    id: user.id,
    nome: fallbackName,
    telefoneWhatsapp:
      typeof meta.telefone_whatsapp === 'string' ? meta.telefone_whatsapp : '',
    avaliacao: 5.0,
    totalAvaliacoes: 0,
    temBolsaTermica: Boolean(meta.tem_bolsa_termica),
    veiculo: typeof meta.veiculo === 'string' ? meta.veiculo : '',
    email: user.email,
  };
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  nome: string;
  telefoneWhatsapp: string;
  temBolsaTermica: boolean;
  veiculo: string;
}) {
  const client = requireClient();
  const { data, error } = await client.auth.signUp({
    email: params.email,
    password: params.password,
    options: {
      data: {
        nome: params.nome,
        telefone_whatsapp: params.telefoneWhatsapp,
        tem_bolsa_termica: params.temBolsaTermica,
        veiculo: params.veiculo,
      },
    },
  });
  if (error) throw error;

  if (data.user && data.session) {
    // Non-blocking profile upsert so signup never hangs or fails navigation
    const withEmail = await client.from('usuarios').upsert({
      id: data.user.id,
      nome: params.nome,
      email: params.email,
      telefone_whatsapp: params.telefoneWhatsapp,
      tem_bolsa_termica: params.temBolsaTermica,
      veiculo: params.veiculo,
    });
    if (
      withEmail.error &&
      withEmail.error.message.toLowerCase().includes('email')
    ) {
      await client.from('usuarios').upsert({
        id: data.user.id,
        nome: params.nome,
        telefone_whatsapp: params.telefoneWhatsapp,
        tem_bolsa_termica: params.temBolsaTermica,
        veiculo: params.veiculo,
      });
    }
  }

  return data;
}

export async function signInWithEmail(email: string, password: string) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data;
}

export async function signOutUser() {
  const client = requireClient();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function fetchOrCreateUserProfile(
  session: Session
): Promise<UserProfile> {
  const client = requireClient();
  const user = session.user;
  const fallback = buildFallbackProfileFromSession(session);

  const { data, error } = await client
    .from('usuarios')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    throw new SupabaseOperationError(error, 'tabela public.usuarios (select)');
  }

  if (data) {
    return {
      id: data.id,
      nome: data.nome || fallback.nome,
      telefoneWhatsapp: data.telefone_whatsapp || '',
      avaliacao: Number(data.avaliacao ?? 5.0),
      totalAvaliacoes: Number(data.total_avaliacoes ?? 0),
      temBolsaTermica: Boolean(data.tem_bolsa_termica),
      veiculo: data.veiculo || '',
      email: data.email || user.email,
    };
  }

  // Row doesn't exist yet in public.usuarios -> create automatically via upsert
  const basePayload = {
    id: user.id,
    nome: fallback.nome,
    telefone_whatsapp: fallback.telefoneWhatsapp,
    tem_bolsa_termica: fallback.temBolsaTermica,
    veiculo: fallback.veiculo,
  };

  let upsertRes = await client
    .from('usuarios')
    .upsert({ ...basePayload, email: user.email || '' })
    .select('*')
    .single();

  if (
    upsertRes.error &&
    upsertRes.error.message.toLowerCase().includes('email')
  ) {
    upsertRes = await client
      .from('usuarios')
      .upsert(basePayload)
      .select('*')
      .single();
  }

  if (upsertRes.error) {
    throw new SupabaseOperationError(
      upsertRes.error,
      'tabela public.usuarios (upsert)'
    );
  }

  const inserted = upsertRes.data;
  return {
    id: inserted.id,
    nome: inserted.nome || fallback.nome,
    telefoneWhatsapp: inserted.telefone_whatsapp || '',
    avaliacao: Number(inserted.avaliacao ?? 5.0),
    totalAvaliacoes: Number(inserted.total_avaliacoes ?? 0),
    temBolsaTermica: Boolean(inserted.tem_bolsa_termica),
    veiculo: inserted.veiculo || '',
    email: inserted.email || user.email,
  };
}

export async function updateUserProfile(
  userId: string,
  updates: Partial<{
    nome: string;
    email: string;
    telefoneWhatsapp: string;
    temBolsaTermica: boolean;
    veiculo: string;
  }>
) {
  const client = requireClient();
  const dbUpdates: Record<string, unknown> = { id: userId };
  if (updates.nome !== undefined) dbUpdates.nome = updates.nome;
  if (updates.email !== undefined) dbUpdates.email = updates.email;
  if (updates.telefoneWhatsapp !== undefined)
    dbUpdates.telefone_whatsapp = updates.telefoneWhatsapp;
  if (updates.temBolsaTermica !== undefined)
    dbUpdates.tem_bolsa_termica = updates.temBolsaTermica;
  if (updates.veiculo !== undefined) dbUpdates.veiculo = updates.veiculo;

  const firstAttempt = await client.from('usuarios').upsert(dbUpdates);
  if (
    firstAttempt.error &&
    firstAttempt.error.message.toLowerCase().includes('email') &&
    'email' in dbUpdates
  ) {
    const { email: _ignored, ...withoutEmail } = dbUpdates;
    const retry = await client.from('usuarios').upsert(withoutEmail);
    if (retry.error) {
      throw new SupabaseOperationError(retry.error, 'tabela public.usuarios (update)');
    }
    return;
  }
  if (firstAttempt.error) {
    throw new SupabaseOperationError(firstAttempt.error, 'tabela public.usuarios (update)');
  }
}

// ============================================================================
// Viagens (Trips)
// ============================================================================

export async function fetchTrips(): Promise<TravelerTrip[]> {
  const client = requireClient();

  let rows: Record<string, unknown>[] = [];
  const driverMap = new Map<
    string,
    {
      id: string;
      nome?: string;
      telefone_whatsapp?: string;
      avaliacao?: number;
      tem_bolsa_termica?: boolean;
      veiculo?: string;
    }
  >();

  const primary = await client
    .from('viagens')
    .select(
      '*, motorista:usuarios(id, nome, telefone_whatsapp, avaliacao, tem_bolsa_termica, veiculo)'
    )
    .neq('status', 'cancelada')
    .order('created_at', { ascending: false })
    .limit(50);

  if (!primary.error) {
    rows = (primary.data || []) as Record<string, unknown>[];
  } else if (isRecoverableSchemaOrJoinError(primary.error)) {
    // Fallback without FK join or optional filter columns so missing join/column never breaks the screen
    const fallback = await client.from('viagens').select('*').limit(50);
    if (fallback.error) {
      throw new SupabaseOperationError(fallback.error, 'tabela public.viagens');
    }
    rows = ((fallback.data || []) as Record<string, unknown>[])
      .filter((r) => String(r.status || 'online') !== 'cancelada')
      .sort((a, b) =>
        String(b.created_at || '').localeCompare(String(a.created_at || ''))
      );

    const driverIds = Array.from(
      new Set(rows.map((r) => String(r.motorista_id || '')).filter(Boolean))
    );
    if (driverIds.length > 0) {
      const usersRes = await client
        .from('usuarios')
        .select('*')
        .in('id', driverIds);
      if (!usersRes.error && usersRes.data) {
        for (const u of usersRes.data as Array<Record<string, unknown>>) {
          driverMap.set(String(u.id), {
            id: String(u.id),
            nome: typeof u.nome === 'string' ? u.nome : undefined,
            telefone_whatsapp:
              typeof u.telefone_whatsapp === 'string'
                ? u.telefone_whatsapp
                : undefined,
            avaliacao: u.avaliacao != null ? Number(u.avaliacao) : undefined,
            tem_bolsa_termica: Boolean(u.tem_bolsa_termica),
            veiculo: typeof u.veiculo === 'string' ? u.veiculo : undefined,
          });
        }
      }
    }
  } else {
    throw new SupabaseOperationError(primary.error, 'tabela public.viagens');
  }

  return rows.map((row) => {
    const motFromJoin = row.motorista as
      | {
          id: string;
          nome?: string;
          telefone_whatsapp?: string;
          avaliacao?: number;
          tem_bolsa_termica?: boolean;
          veiculo?: string;
        }
      | null
      | undefined;
    const mot = motFromJoin || driverMap.get(String(row.motorista_id || ''));

    const hasBag = Boolean(mot?.tem_bolsa_termica);
    const statusVal = (typeof row.status === 'string' ? row.status : 'online') as TripStatus;
    return {
      id: String(row.id),
      motoristaId: String(row.motorista_id || ''),
      createdAt: formatPtTime(String(row.created_at || new Date().toISOString())),
      driverName: mot?.nome || 'Viajante',
      driverPhone: mot?.telefone_whatsapp || '',
      driverRating: Number(mot?.avaliacao ?? 5.0),
      hasThermalBag: hasBag,
      vehicle: mot?.veiculo || 'Veículo cadastrado',
      thermalBag: hasBag ? 'Com bolsa térmica' : 'Transporte padrão',
      routeId: String(row.route_id || ''),
      origem: String(row.origem || ''),
      destino: String(row.destino || ''),
      dataViagem: String(row.data_viagem || row.created_at || new Date().toISOString()),
      departureTime: String(row.horario_saida || '14:00'),
      estimatedArrivalTime: String(row.horario_chegada || '20:00'),
      fuelShare: Number(row.ajuda_combustivel ?? 0),
      spotsLeft: Number(row.espaco_disponivel ?? 0),
      status: statusVal,
      isActiveOnline: statusVal === 'online' || statusVal === 'em_rota',
    };
  });
}

export async function createTripRecord(params: {
  motoristaId: string;
  routeId: string;
  origem: string;
  destino: string;
  dataViagem: string;
  departureTime: string;
  estimatedArrivalTime: string;
  spotsLeft: number;
  fuelShare: number;
  status?: TripStatus;
}) {
  const client = requireClient();
  const { data, error } = await client
    .from('viagens')
    .insert({
      motorista_id: params.motoristaId,
      route_id: params.routeId,
      origem: params.origem,
      destino: params.destino,
      data_viagem: params.dataViagem,
      horario_saida: params.departureTime,
      horario_chegada: params.estimatedArrivalTime,
      espaco_disponivel: params.spotsLeft,
      ajuda_combustivel: params.fuelShare,
      status: params.status || 'online',
    })
    .select('id')
    .single();

  if (error) {
    throw new SupabaseOperationError(error, 'tabela public.viagens (insert)');
  }
  return data.id as string;
}

export async function updateTripStatus(tripId: string, status: TripStatus) {
  const client = requireClient();
  const { error } = await client
    .from('viagens')
    .update({ status })
    .eq('id', tripId);
  if (error) {
    throw new SupabaseOperationError(error, 'tabela public.viagens (update)');
  }
}

export async function deleteTripRecord(tripId: string) {
  const client = requireClient();
  const { error } = await client.from('viagens').delete().eq('id', tripId);
  if (error) {
    throw new SupabaseOperationError(error, 'tabela public.viagens (delete)');
  }
}

// ============================================================================
// Pedidos (Orders)
// ============================================================================

interface SavedOrderFeeBreakdown {
  baseFuelHelp?: number;
  pickupDeviationKm?: number;
  pickupDeviationFee?: number;
  deliveryDistanceKm?: number;
  deliveryDistanceFee?: number;
  fuelHelpTotal?: number;
  driverTip?: number;
}

export async function fetchOrders(): Promise<DeliveryOrder[]> {
  const client = requireClient();

  let rows: Record<string, unknown>[] = [];
  const userNameMap = new Map<string, string>();
  const tripRouteMap = new Map<string, { origem?: string; destino?: string }>();

  const primary = await client
    .from('pedidos')
    .select(
      '*, comprador:usuarios!pedidos_comprador_id_fkey(nome), motorista:usuarios!pedidos_motorista_id_fkey(nome), viagem:viagens!pedidos_viagem_id_fkey(origem, destino)'
    )
    .order('created_at', { ascending: false })
    .limit(50);

  if (!primary.error) {
    rows = (primary.data || []) as Record<string, unknown>[];
  } else if (isRecoverableSchemaOrJoinError(primary.error)) {
    // Fallback to plain select('*') if FK constraint names or optional columns differ
    const fallback = await client.from('pedidos').select('*').limit(50);
    if (fallback.error) {
      throw new SupabaseOperationError(fallback.error, 'tabela public.pedidos');
    }
    rows = ((fallback.data || []) as Record<string, unknown>[]).sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );

    const userIds = Array.from(
      new Set(
        rows
          .flatMap((r) => [
            r.comprador_id ? String(r.comprador_id) : '',
            r.motorista_id ? String(r.motorista_id) : '',
          ])
          .filter(Boolean)
      )
    );
    if (userIds.length > 0) {
      const usersRes = await client
        .from('usuarios')
        .select('id, nome')
        .in('id', userIds);
      if (!usersRes.error && usersRes.data) {
        for (const u of usersRes.data as Array<Record<string, unknown>>) {
          if (u.id && typeof u.nome === 'string') {
            userNameMap.set(String(u.id), u.nome);
          }
        }
      }
    }

    const tripIds = Array.from(
      new Set(rows.map((r) => (r.viagem_id ? String(r.viagem_id) : '')).filter(Boolean))
    );
    if (tripIds.length > 0) {
      const tripsRes = await client
        .from('viagens')
        .select('id, origem, destino')
        .in('id', tripIds);
      if (!tripsRes.error && tripsRes.data) {
        for (const t of tripsRes.data as Array<Record<string, unknown>>) {
          tripRouteMap.set(String(t.id), {
            origem: typeof t.origem === 'string' ? t.origem : undefined,
            destino: typeof t.destino === 'string' ? t.destino : undefined,
          });
        }
      }
    }
  } else {
    throw new SupabaseOperationError(primary.error, 'tabela public.pedidos');
  }

  return rows.map((row) => {
    const comp = row.comprador as { nome?: string } | null | undefined;
    const mot = row.motorista as { nome?: string } | null | undefined;
    const viagem =
      (row.viagem as { origem?: string; destino?: string } | null | undefined) ||
      (row.viagem_id ? tripRouteMap.get(String(row.viagem_id)) : undefined);

    const rawJson = row.itens_json;
    const items = Array.isArray(rawJson)
      ? (rawJson as CartItem[])
      : Array.isArray((rawJson as { items?: CartItem[] } | null)?.items)
      ? ((rawJson as { items: CartItem[] }).items)
      : [];
    const savedFee =
      rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)
        ? (rawJson as { breakdown?: SavedOrderFeeBreakdown }).breakdown
        : undefined;

    const resolvedRoute = resolveRouteCities(
      String(row.route_id || ''),
      viagem?.origem,
      viagem?.destino
    );

    const totalDevKm = Number(row.distancia_desvio_km ?? 2);
    const pickupDeviationKm = Number(
      savedFee?.pickupDeviationKm ?? Number((totalDevKm * 0.4).toFixed(1))
    );
    const deliveryDistanceKm = Number(
      savedFee?.deliveryDistanceKm ??
        Number(Math.max(0, totalDevKm - pickupDeviationKm).toFixed(1))
    );
    const pickupDeviationFee = Number(
      savedFee?.pickupDeviationFee ??
        Number((pickupDeviationKm * DEVIATION_RATE_PER_KM).toFixed(2))
    );
    const deliveryDistanceFee = Number(
      savedFee?.deliveryDistanceFee ??
        Number((deliveryDistanceKm * CLIENT_DELIVERY_RATE_PER_KM).toFixed(2))
    );
    const rawDriverPayout = Number(row.taxa_entregador ?? MIN_DRIVER_TIP_BRL);
    const driverTip = Number(
      Math.max(
        MIN_DRIVER_TIP_BRL,
        savedFee?.driverTip ?? MIN_DRIVER_TIP_BRL
      ).toFixed(2)
    );
    const fuelHelpTotal = Number(
      savedFee?.fuelHelpTotal ??
        Math.max(0, Number((rawDriverPayout - driverTip).toFixed(2)))
    );
    const baseFuelHelp = Number(
      savedFee?.baseFuelHelp ??
        Math.max(
          0,
          Number(
            (fuelHelpTotal - pickupDeviationFee - deliveryDistanceFee).toFixed(2)
          )
        )
    );

    const itemComida = String(row.item_comida || 'Pedido na rota');
    const localRetirada = String(row.local_retirada || resolvedRoute.originLabel);

    return {
      id: String(row.id),
      codigoPedido: String(row.codigo_pedido || String(row.id).slice(0, 6)),
      createdAt: formatPtTime(String(row.created_at || new Date().toISOString())),
      compradorId: String(row.comprador_id || ''),
      motoristaId: row.motorista_id ? String(row.motorista_id) : null,
      buyerName:
        comp?.nome ||
        (row.comprador_id ? userNameMap.get(String(row.comprador_id)) : undefined) ||
        'Comprador',
      destinationAddress: String(row.endereco_entrega || ''),
      routeId: String(row.route_id || ''),
      originCityLabel: resolvedRoute.originLabel,
      destinationCityLabel: resolvedRoute.destinationLabel,
      tripId: row.viagem_id ? String(row.viagem_id) : null,
      travelerName:
        mot?.nome ||
        (row.motorista_id ? userNameMap.get(String(row.motorista_id)) : undefined) ||
        'Aguardando viajante',
      itemComida,
      items:
        items.length > 0
          ? items
          : [
              {
                productId: 'item-1',
                name: itemComida,
                originShop: localRetirada,
                originCity: '',
                unitPrice: Number(row.valor_produto ?? 0),
                quantity: 1,
                imageUrl: '',
              },
            ],
      foodTotal: Number(row.valor_produto ?? 0),
      baseFuelHelp,
      pickupDeviationKm,
      pickupDeviationFee,
      deliveryDistanceKm,
      deliveryDistanceFee,
      fuelHelpTotal,
      driverTip,
      driverPayout: rawDriverPayout,
      platformFee: Number(row.taxa_app ?? 0),
      buyerTotal: Number(row.valor_total ?? 0),
      driverNetEarnings: rawDriverPayout,
      deviationKm: totalDevKm,
      stage: dbStatusToStage(String(row.status_entrega || 'aguardando_viajante')),
      confirmationPin: row.codigo_4_digitos ? String(row.codigo_4_digitos) : null,
      highwayProgress: Number(row.progresso_rodovia ?? 0),
      isGpsRunning: Boolean(row.gps_ativo),
      pickupLocation: localRetirada,
    };
  });
}

export async function createOrderRecord(params: {
  codigoPedido: string;
  compradorId: string;
  viagemId: string | null;
  motoristaId: string | null;
  routeId: string;
  itemComida: string;
  items: CartItem[];
  feeBreakdown?: SavedOrderFeeBreakdown;
  localRetirada: string;
  enderecoEntrega: string;
  valorProduto: number;
  taxaEntregador: number;
  taxaApp: number;
  valorTotal: number;
  distanciaDesvioKm: number;
}) {
  const client = requireClient();
  const itensPayload = params.feeBreakdown
    ? { items: params.items, breakdown: params.feeBreakdown }
    : params.items;

  const { data, error } = await client
    .from('pedidos')
    .insert({
      codigo_pedido: params.codigoPedido,
      comprador_id: params.compradorId,
      viagem_id: params.viagemId,
      motorista_id: params.motoristaId,
      route_id: params.routeId,
      item_comida: params.itemComida,
      itens_json: itensPayload,
      local_retirada: params.localRetirada,
      endereco_entrega: params.enderecoEntrega,
      valor_produto: params.valorProduto,
      taxa_entregador: params.taxaEntregador,
      taxa_app: params.taxaApp,
      valor_total: params.valorTotal,
      distancia_desvio_km: params.distanciaDesvioKm,
      status_entrega: 'aguardando_viajante',
      progresso_rodovia: 0,
      gps_ativo: false,
    })
    .select('id')
    .single();

  if (error) {
    throw new SupabaseOperationError(error, 'tabela public.pedidos (insert)');
  }
  return data.id as string;
}

export async function acceptOrderRecord(params: {
  orderId: string;
  tripId: string;
  motoristaId: string;
}) {
  const client = requireClient();
  const { error } = await client
    .from('pedidos')
    .update({
      viagem_id: params.tripId,
      motorista_id: params.motoristaId,
      status_entrega: 'pedido_aceito',
      progresso_rodovia: 0,
      gps_ativo: false,
    })
    .eq('id', params.orderId);

  if (error) {
    throw new SupabaseOperationError(error, 'tabela public.pedidos (accept)');
  }
}

export async function updateOrderDeliveryRecord(
  orderId: string,
  updates: Partial<{
    stage: OrderStage;
    confirmationPin: string;
    highwayProgress: number;
    isGpsRunning: boolean;
  }>
) {
  const client = requireClient();
  const payload: Record<string, unknown> = {};
  if (updates.stage !== undefined)
    payload.status_entrega = stageToDbStatus(updates.stage);
  if (updates.confirmationPin !== undefined)
    payload.codigo_4_digitos = updates.confirmationPin;
  if (updates.highwayProgress !== undefined)
    payload.progresso_rodovia = Number(updates.highwayProgress.toFixed(2));
  if (updates.isGpsRunning !== undefined)
    payload.gps_ativo = updates.isGpsRunning;

  const { error } = await client
    .from('pedidos')
    .update(payload)
    .eq('id', orderId);
  if (error) {
    throw new SupabaseOperationError(error, 'tabela public.pedidos (update)');
  }
}

// ============================================================================
// Realtime Subscriptions
// ============================================================================

export function subscribeToMarketplaceChanges(onChange: () => void) {
  if (!supabase) return () => {};

  const channel = supabase
    .channel('rotasabores-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'viagens' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pedidos' },
      () => onChange()
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
