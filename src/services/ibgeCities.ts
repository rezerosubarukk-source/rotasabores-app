import { useState } from 'react';
import { ROUTE_CORRIDORS } from '../data/corridors';
import type { RouteCorridor } from '../types/marketplace';

export type AllowedUf = 'SC' | 'PR' | 'RS' | 'SP' | 'RJ';

export interface IbgeCity {
  id: number;
  name: string;
  uf: AllowedUf;
  label: string; // "Cidade - UF"
  normalized: string; // accent-free lowercase for fast search
  isFeatured?: boolean;
}

const IBGE_MUNICIPIOS_URL =
  'https://servicodados.ibge.gov.br/api/v1/localidades/estados/SC|PR|RS|SP|RJ/municipios';
const CACHE_KEY = 'rotasabores_ibge_cities_v1';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const FEATURED_CITY_LABELS: string[] = [
  'São Bento do Sul - SC',
  'Joinville - SC',
  'Florianópolis - SC',
  'Blumenau - SC',
  'Balneário Camboriú - SC',
  'Curitiba - PR',
  'Londrina - PR',
  'Porto Alegre - RS',
  'Gramado - RS',
  'Caxias do Sul - RS',
  'São Paulo - SP',
  'Campinas - SP',
  'Santos - SP',
  'Rio de Janeiro - RJ',
  'Niterói - RJ',
];

export function normalizeCityText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function buildCityObject(
  id: number,
  name: string,
  uf: AllowedUf,
  featuredSet: Set<string>
): IbgeCity {
  const label = `${name} - ${uf}`;
  return {
    id,
    name,
    uf,
    label,
    normalized: normalizeCityText(label),
    isFeatured: featuredSet.has(label),
  };
}

// Immediate fallback list of principal cities while IBGE fetch completes (or if offline)
const FALLBACK_CITIES: IbgeCity[] = (() => {
  const featuredSet = new Set(FEATURED_CITY_LABELS);
  return FEATURED_CITY_LABELS.map((label, idx) => {
    const [name, uf] = label.split(' - ') as [string, AllowedUf];
    return buildCityObject(900000 + idx, name, uf, featuredSet);
  });
})();

let memoryCitiesCache: IbgeCity[] | null = null;
let inflightPromise: Promise<IbgeCity[]> | null = null;

interface RawIbgeMunicipio {
  id: number;
  nome: string;
  microrregiao?: {
    mesorregiao?: {
      UF?: {
        sigla?: string;
      };
    };
  };
  'regiao-imediata'?: {
    'regiao-intermediaria'?: {
      UF?: {
        sigla?: string;
      };
    };
  };
}

function isAllowedUf(uf: string | undefined): uf is AllowedUf {
  return uf === 'SC' || uf === 'PR' || uf === 'RS' || uf === 'SP' || uf === 'RJ';
}

function parseIbgeResponse(raw: RawIbgeMunicipio[]): IbgeCity[] {
  const featuredSet = new Set(FEATURED_CITY_LABELS);
  const parsed: IbgeCity[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    const uf =
      item.microrregiao?.mesorregiao?.UF?.sigla ||
      item['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla;
    if (!isAllowedUf(uf) || !item.nome) continue;

    const city = buildCityObject(item.id, item.nome.trim(), uf, featuredSet);
    if (seen.has(city.label)) continue;
    seen.add(city.label);
    parsed.push(city);
  }

  parsed.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  return parsed;
}

export async function fetchIbgeCities(): Promise<IbgeCity[]> {
  if (memoryCitiesCache && memoryCitiesCache.length > 50) {
    return memoryCitiesCache;
  }

  // Try localStorage cache first
  try {
    const cachedRaw = window.localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw) as {
        savedAt: number;
        cities: IbgeCity[];
      };
      if (
        cached &&
        Array.isArray(cached.cities) &&
        cached.cities.length > 50 &&
        Date.now() - cached.savedAt < CACHE_TTL_MS
      ) {
        memoryCitiesCache = cached.cities;
        return cached.cities;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  if (!inflightPromise) {
    inflightPromise = fetch(IBGE_MUNICIPIOS_URL)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`IBGE API HTTP ${res.status}`);
        }
        return res.json() as Promise<RawIbgeMunicipio[]>;
      })
      .then((raw) => {
        const cities = parseIbgeResponse(raw);
        if (cities.length > 0) {
          memoryCitiesCache = cities;
          try {
            window.localStorage.setItem(
              CACHE_KEY,
              JSON.stringify({ savedAt: Date.now(), cities })
            );
          } catch {
            // Ignore storage quota errors
          }
          return cities;
        }
        return FALLBACK_CITIES;
      })
      .catch(() => FALLBACK_CITIES)
      .finally(() => {
        inflightPromise = null;
      });
  }

  return inflightPromise;
}

export const FEATURED_CITIES_TOP10: IbgeCity[] = FALLBACK_CITIES.slice(0, 10);

export function searchCitiesInstant(
  queryText: string,
  citiesList: IbgeCity[],
  limit = 10
): IbgeCity[] {
  const q = normalizeCityText(queryText);
  if (q.length < 2) {
    return FEATURED_CITIES_TOP10.slice(0, limit);
  }

  const prefixMatches: IbgeCity[] = [];
  const containsMatches: IbgeCity[] = [];

  for (let i = 0; i < citiesList.length; i++) {
    const city = citiesList[i];
    if (city.normalized.startsWith(q)) {
      prefixMatches.push(city);
      if (prefixMatches.length >= limit) {
        return prefixMatches;
      }
    } else if (containsMatches.length < limit && city.normalized.includes(q)) {
      containsMatches.push(city);
    }
  }

  return [...prefixMatches, ...containsMatches].slice(0, limit);
}

export function useIbgeCities() {
  const [cities, setCities] = useState<IbgeCity[]>(
    () => memoryCitiesCache || FALLBACK_CITIES
  );
  const [loading, setLoading] = useState<boolean>(false);

  const ensureLoaded = useState(() => {
    return () => {
      if (memoryCitiesCache && memoryCitiesCache.length > 50) {
        return;
      }
      setLoading(true);
      fetchIbgeCities().then((loaded) => {
        setCities(loaded);
        setLoading(false);
      });
    };
  })[0];

  return { cities, loading, ensureLoaded };
}

// ============================================================================
// Route Key & Dynamic Corridor Helpers
// ============================================================================

export function makeRouteKey(originLabel: string, destinationLabel: string): string {
  return `${originLabel.trim()} -> ${destinationLabel.trim()}`;
}

export function splitCityState(cityLabel: string): {
  city: string;
  state: string;
} {
  const trimmed = cityLabel.trim();
  const dashIdx = trimmed.lastIndexOf(' - ');
  if (dashIdx > 0) {
    return {
      city: trimmed.slice(0, dashIdx).trim(),
      state: trimmed.slice(dashIdx + 3).trim().toUpperCase(),
    };
  }
  return { city: trimmed, state: 'BR' };
}

export function resolveRouteCities(
  routeId: string,
  explicitOrigin?: string,
  explicitDestination?: string
): { originLabel: string; destinationLabel: string } {
  if (explicitOrigin && explicitDestination) {
    return {
      originLabel: explicitOrigin,
      destinationLabel: explicitDestination,
    };
  }

  const preset = ROUTE_CORRIDORS.find((r) => r.id === routeId);
  if (preset) {
    return {
      originLabel: `${preset.originCity} - ${preset.originState}`,
      destinationLabel: `${preset.destinationCity} - ${preset.destinationState}`,
    };
  }

  const separators = [' -> ', ' → '];
  for (const sep of separators) {
    if (routeId.includes(sep)) {
      const [orig, dest] = routeId.split(sep);
      if (orig?.trim() && dest?.trim()) {
        return {
          originLabel: orig.trim(),
          destinationLabel: dest.trim(),
        };
      }
    }
  }

  return {
    originLabel: 'São Paulo - SP',
    destinationLabel: 'São Bento do Sul - SC',
  };
}

function estimateCorridorMetrics(
  originState: string,
  destinationState: string,
  originCity: string,
  destinationCity: string
): {
  highwayName: string;
  distanceKm: number;
  durationMinutes: number;
  durationLabel: string;
  baseFuelShare: number;
  midCheckpoints: [string, string];
} {
  if (
    normalizeCityText(originCity) === normalizeCityText(destinationCity) &&
    originState === destinationState
  ) {
    return {
      highwayName: 'Via Urbana / Anel Viário',
      distanceKm: 28,
      durationMinutes: 40,
      durationLabel: '40 min',
      baseFuelShare: 18,
      midCheckpoints: [`Centro ${originCity}`, `Acesso ${destinationCity}`],
    };
  }

  if (originState === destinationState) {
    const highwayByUf: Record<string, string> = {
      SC: 'BR-101 / BR-280 / BR-470',
      PR: 'BR-277 / BR-376',
      RS: 'BR-116 / BR-290',
      SP: 'Anhanguera / Bandeirantes / Dutra',
      RJ: 'BR-101 / Via Dutra',
    };
    return {
      highwayName: highwayByUf[originState] || `Rodovia Estadual ${originState}`,
      distanceKm: 195,
      durationMinutes: 165,
      durationLabel: '2h 45min',
      baseFuelShare: 26,
      midCheckpoints: [`Trecho ${originState} (Km 65)`, `Trecho ${originState} (Km 135)`],
    };
  }

  const pair = new Set([originState, destinationState]);
  if (pair.has('SP') && pair.has('RJ')) {
    return {
      highwayName: 'Via Dutra (BR-116)',
      distanceKm: 435,
      durationMinutes: 330,
      durationLabel: '5h 30min',
      baseFuelShare: 36,
      midCheckpoints: ['Vale do Paraíba - SP', 'Resende - RJ'],
    };
  }
  if (pair.has('SP') && pair.has('PR')) {
    return {
      highwayName: 'Régis Bittencourt (BR-116)',
      distanceKm: 408,
      durationMinutes: 325,
      durationLabel: '5h 25min',
      baseFuelShare: 34,
      midCheckpoints: ['Registro - SP', 'Serra do Azeite'],
    };
  }
  if (pair.has('SP') && pair.has('SC')) {
    return {
      highwayName: 'BR-116 / BR-376 / BR-101',
      distanceKm: 540,
      durationMinutes: 410,
      durationLabel: '6h 50min',
      baseFuelShare: 38,
      midCheckpoints: ['Registro - SP', 'Curitiba - PR'],
    };
  }
  if (pair.has('PR') && pair.has('SC')) {
    return {
      highwayName: 'BR-376 / BR-101 / SC-418',
      distanceKm: 185,
      durationMinutes: 155,
      durationLabel: '2h 35min',
      baseFuelShare: 25,
      midCheckpoints: ['São José dos Pinhais - PR', 'Serra Dona Francisca'],
    };
  }
  if (pair.has('SC') && pair.has('RS')) {
    return {
      highwayName: 'BR-101 / BR-116',
      distanceKm: 440,
      durationMinutes: 335,
      durationLabel: '5h 35min',
      baseFuelShare: 35,
      midCheckpoints: ['Tubarão - SC', 'Osório - RS'],
    };
  }
  if (pair.has('PR') && pair.has('RS')) {
    return {
      highwayName: 'BR-116 / Rota da Serra',
      distanceKm: 710,
      durationMinutes: 510,
      durationLabel: '8h 30min',
      baseFuelShare: 44,
      midCheckpoints: ['Lages - SC', 'Vacaria - RS'],
    };
  }

  return {
    highwayName: `Corredor ${originState} → ${destinationState}`,
    distanceKm: 590,
    durationMinutes: 435,
    durationLabel: '7h 15min',
    baseFuelShare: 40,
    midCheckpoints: [`Divisa ${originState}`, `Trecho ${destinationState}`],
  };
}

export function buildDynamicCorridor(
  originLabel: string,
  destinationLabel: string,
  routeId?: string
): RouteCorridor {
  const origin = splitCityState(originLabel);
  const dest = splitCityState(destinationLabel);

  // Match an existing preset when origin and destination match cleanly
  const presetMatch = ROUTE_CORRIDORS.find(
    (r) =>
      normalizeCityText(`${r.originCity} - ${r.originState}`) ===
        normalizeCityText(originLabel) &&
      normalizeCityText(`${r.destinationCity} - ${r.destinationState}`) ===
        normalizeCityText(destinationLabel)
  );
  if (presetMatch) return presetMatch;

  const metrics = estimateCorridorMetrics(
    origin.state,
    dest.state,
    origin.city,
    dest.city
  );
  const totalMin = metrics.durationMinutes;

  return {
    id: routeId || makeRouteKey(originLabel, destinationLabel),
    originCity: origin.city,
    originState: origin.state,
    destinationCity: dest.city,
    destinationState: dest.state,
    highwayName: metrics.highwayName,
    distanceKm: metrics.distanceKm,
    durationMinutes: totalMin,
    durationLabel: metrics.durationLabel,
    baseFuelShare: metrics.baseFuelShare,
    checkpoints: [
      {
        id: 'cp-dyn-1',
        label: `${origin.city} - ${origin.state}`,
        highwayMarker: 'Km 0',
        progressPercent: 0,
        etaMinutesFromStart: 0,
      },
      {
        id: 'cp-dyn-2',
        label: metrics.midCheckpoints[0],
        highwayMarker: `Km ${Math.round(metrics.distanceKm * 0.35)}`,
        progressPercent: 35,
        etaMinutesFromStart: Math.round(totalMin * 0.35),
      },
      {
        id: 'cp-dyn-3',
        label: metrics.midCheckpoints[1],
        highwayMarker: `Km ${Math.round(metrics.distanceKm * 0.72)}`,
        progressPercent: 72,
        etaMinutesFromStart: Math.round(totalMin * 0.72),
      },
      {
        id: 'cp-dyn-4',
        label: `${dest.city} - ${dest.state}`,
        highwayMarker: `Km ${metrics.distanceKm} · Destino`,
        progressPercent: 100,
        etaMinutesFromStart: totalMin,
      },
    ],
  };
}

// ============================================================================
// Route Fit & 15 km Deviation Guard
// ============================================================================

const HIGHWAY_CORRIDOR_SEQUENCES: string[][] = [
  // Via Dutra (SP <-> RJ)
  [
    'São Paulo - SP',
    'Guarulhos - SP',
    'São José dos Campos - SP',
    'Taubaté - SP',
    'Guaratinguetá - SP',
    'Resende - RJ',
    'Barra Mansa - RJ',
    'Volta Redonda - RJ',
    'Nova Iguaçu - RJ',
    'Rio de Janeiro - RJ',
    'Niterói - RJ',
  ],
  // Litoral Sul: BR-116 / BR-376 / BR-101 (SP <-> PR <-> SC <-> RS)
  [
    'São Paulo - SP',
    'Taboão da Serra - SP',
    'Registro - SP',
    'Cajati - SP',
    'Campina Grande do Sul - PR',
    'Curitiba - PR',
    'São José dos Pinhais - PR',
    'Tijucas do Sul - PR',
    'Garuva - SC',
    'Joinville - SC',
    'Araquari - SC',
    'Barra Velha - SC',
    'Navegantes - SC',
    'Itajaí - SC',
    'Balneário Camboriú - SC',
    'Itapema - SC',
    'Tijucas - SC',
    'Biguaçu - SC',
    'São José - SC',
    'Florianópolis - SC',
    'Palhoça - SC',
    'Tubarão - SC',
    'Criciúma - SC',
    'Araranguá - SC',
    'Torres - RS',
    'Osório - RS',
    'Gravataí - RS',
    'Canoas - RS',
    'Porto Alegre - RS',
  ],
  // Planalto / Serra: BR-116 / SC-418 (SP <-> PR <-> Planalto SC <-> Serra RS)
  [
    'São Paulo - SP',
    'Registro - SP',
    'Curitiba - PR',
    'São José dos Pinhais - PR',
    'Mandirituba - PR',
    'Quitandinha - PR',
    'Rio Negro - PR',
    'Mafra - SC',
    'Campo Alegre - SC',
    'São Bento do Sul - SC',
    'Rio Negrinho - SC',
    'Corupá - SC',
    'Jaraguá do Sul - SC',
    'Joinville - SC',
    'Lages - SC',
    'Vacaria - RS',
    'Caxias do Sul - RS',
    'Gramado - RS',
    'Canela - RS',
    'Novo Hamburgo - RS',
    'Porto Alegre - RS',
  ],
  // Interior PR <-> Vale do Itajaí / Oeste SC <-> RS
  [
    'Londrina - PR',
    'Maringá - PR',
    'Ponta Grossa - PR',
    'Curitiba - PR',
    'Joinville - SC',
    'Blumenau - SC',
    'Florianópolis - SC',
    'Chapecó - SC',
    'Passo Fundo - RS',
    'Porto Alegre - RS',
  ],
  // Eixo SP Interior & Litoral
  [
    'Ribeirão Preto - SP',
    'Limeira - SP',
    'Piracicaba - SP',
    'Campinas - SP',
    'Jundiaí - SP',
    'São Paulo - SP',
    'Santos - SP',
  ],
];

// North -> South state progression index along Brazil's South-Southeast axis
const AXIS_UF_INDEX: Record<string, number> = {
  RJ: 0,
  SP: 1,
  PR: 2,
  SC: 3,
  RS: 4,
};

export interface RouteFitResult {
  isOnRoute: boolean;
  withinDeviationLimit: boolean;
  canCombine: boolean;
  matchType: 'exact' | 'along_way' | 'off_route' | 'deviation_exceeded';
  statusLabel: string;
  reason: string;
}

export function evaluateOrderRouteFit(params: {
  orderOrigin: string;
  orderDestination: string;
  orderDeviationKm: number;
  driverOrigin: string;
  driverDestination: string;
  maxDeviationKm?: number;
}): RouteFitResult {
  const maxKm = params.maxDeviationKm ?? 15;
  const oOrig = normalizeCityText(params.orderOrigin);
  const oDest = normalizeCityText(params.orderDestination);
  const dOrig = normalizeCityText(params.driverOrigin);
  const dDest = normalizeCityText(params.driverDestination);

  const withinDeviationLimit = params.orderDeviationKm <= maxKm;

  // 1. Exact origin & destination match (or driver has no city filter set)
  const exactMatch =
    (!dOrig || oOrig === dOrig) && (!dDest || oDest === dDest);

  let isOnRoute = exactMatch;
  let matchType: RouteFitResult['matchType'] = exactMatch
    ? 'exact'
    : 'off_route';

  // 2. Check if order cities lie in-order along the driver's corridor sequence (both directions)
  if (!isOnRoute && dOrig && dDest) {
    for (const seq of HIGHWAY_CORRIDOR_SEQUENCES) {
      const normalizedSeq = seq.map(normalizeCityText);
      const forward = checkOrderInSequence(
        normalizedSeq,
        dOrig,
        dDest,
        oOrig,
        oDest
      );
      const backward = checkOrderInSequence(
        [...normalizedSeq].reverse(),
        dOrig,
        dDest,
        oOrig,
        oDest
      );
      if (forward || backward) {
        isOnRoute = true;
        matchType = 'along_way';
        break;
      }
    }
  }

  // 3. Fallback state-axis corridor progression check (e.g., SP -> SC trip covers PR cities along the way)
  if (!isOnRoute && dOrig && dDest) {
    const dOState = splitCityState(params.driverOrigin).state;
    const dDState = splitCityState(params.driverDestination).state;
    const oOState = splitCityState(params.orderOrigin).state;
    const oDState = splitCityState(params.orderDestination).state;

    const iDO = AXIS_UF_INDEX[dOState];
    const iDD = AXIS_UF_INDEX[dDState];
    const iOO = AXIS_UF_INDEX[oOState];
    const iOD = AXIS_UF_INDEX[oDState];

    if (
      iDO !== undefined &&
      iDD !== undefined &&
      iOO !== undefined &&
      iOD !== undefined
    ) {
      const dir = iDD >= iDO ? 1 : -1;
      const inDirectionalRange =
        dir === 1
          ? iDO <= iOO && iOO <= iOD && iOD <= iDD
          : iDO >= iOO && iOO >= iOD && iOD >= iDD;

      // Require matching at least one endpoint city or traversing strictly through intermediate states along same highway axis
      const sharesEndpointCity = oOrig === dOrig || oDest === dDest;
      if (
        inDirectionalRange &&
        (sharesEndpointCity || (iOO !== iOD && Math.abs(iDD - iDO) >= 2))
      ) {
        isOnRoute = true;
        matchType = 'along_way';
      }
    }
  }

  if (!isOnRoute) {
    return {
      isOnRoute: false,
      withinDeviationLimit,
      canCombine: false,
      matchType: 'off_route',
      statusLabel: 'Fora da rota',
      reason: `Trajeto ${params.orderOrigin} → ${params.orderDestination} não passa pela sua rota (${params.driverOrigin} → ${params.driverDestination}).`,
    };
  }

  if (!withinDeviationLimit) {
    return {
      isOnRoute: true,
      withinDeviationLimit: false,
      canCombine: false,
      matchType: 'deviation_exceeded',
      statusLabel: 'Fora da rota',
      reason: `Desvio de ${params.orderDeviationKm.toFixed(1).replace('.', ',')} km ultrapassa o limite de ${maxKm} km fora da rodovia.`,
    };
  }

  return {
    isOnRoute: true,
    withinDeviationLimit: true,
    canCombine: true,
    matchType,
    statusLabel:
      matchType === 'exact' ? 'Mesma rota' : 'Cidade no caminho da rota',
    reason:
      matchType === 'exact'
        ? 'Mesma origem e destino da viagem.'
        : 'Coleta e entrega no caminho da sua rodovia.',
  };
}

function checkOrderInSequence(
  seq: string[],
  dOrig: string,
  dDest: string,
  oOrig: string,
  oDest: string
): boolean {
  const iDO = seq.indexOf(dOrig);
  const iDD = seq.indexOf(dDest);
  const iOO = seq.indexOf(oOrig);
  const iOD = seq.indexOf(oDest);
  if (iDO === -1 || iDD === -1 || iOO === -1 || iOD === -1) return false;
  return iDO <= iOO && iOO <= iOD && iOD <= iDD;
}

