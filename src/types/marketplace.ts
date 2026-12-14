export type ProfileMode = 'buyer' | 'driver';

export type FoodCategory = 'Todos' | 'Doces' | 'Lanches' | 'Bebidas' | 'Artesanais';

export type OrderStage =
  | 'pending_driver'
  | 'accepted'
  | 'picked_up'
  | 'on_highway'
  | 'arriving'
  | 'delivered';

export type TripStatus =
  | 'online'
  | 'agendada'
  | 'em_rota'
  | 'concluida'
  | 'cancelada';

export interface UserProfile {
  id: string;
  nome: string;
  telefoneWhatsapp: string;
  avaliacao: number;
  totalAvaliacoes: number;
  temBolsaTermica: boolean;
  veiculo: string;
  email?: string;
}

export interface RouteCheckpoint {
  id: string;
  label: string;
  highwayMarker: string;
  progressPercent: number;
  etaMinutesFromStart: number;
}

export interface RouteCorridor {
  id: string;
  originCity: string;
  originState: string;
  destinationCity: string;
  destinationState: string;
  highwayName: string;
  distanceKm: number;
  durationMinutes: number;
  durationLabel: string;
  baseFuelShare: number;
  checkpoints: RouteCheckpoint[];
}

export interface TravelerTrip {
  id: string;
  motoristaId: string;
  createdAt: string;
  driverName: string;
  driverPhone: string;
  driverRating: number;
  hasThermalBag: boolean;
  vehicle: string;
  thermalBag: string;
  routeId: string;
  origem: string;
  destino: string;
  dataViagem: string;
  departureTime: string;
  estimatedArrivalTime: string;
  fuelShare: number;
  spotsLeft: number;
  status: TripStatus;
  isActiveOnline: boolean;
}

export interface FoodProduct {
  id: string;
  name: string;
  description: string;
  category: Exclude<FoodCategory, 'Todos'>;
  originCity: string;
  originState: string;
  originShop: string;
  routeId: string;
  price: number;
  weightLabel: string;
  imageUrl: string;
}

export interface CartItem {
  productId: string;
  name: string;
  originShop: string;
  originCity: string;
  unitPrice: number;
  quantity: number;
  imageUrl: string;
}

export interface FeeBreakdown {
  foodTotal: number;
  baseFuelHelp: number;
  pickupDeviationKm: number;
  pickupDeviationFee: number;
  deliveryDistanceKm: number;
  deliveryDistanceFee: number;
  fuelHelpTotal: number;
  driverTip: number;
  driverPayout: number; // fuelHelpTotal + driverTip
  platformFee: number;
  buyerTotal: number;
  driverNetEarnings: number;
  totalDeviationKm: number;
  exceedsDeviationLimit: boolean;
}

export interface DeliveryOrder {
  id: string; // UUID in Supabase
  codigoPedido: string; // RS-XXXX
  createdAt: string;
  compradorId: string;
  motoristaId: string | null;
  buyerName: string;
  destinationAddress: string;
  routeId: string;
  originCityLabel: string;
  destinationCityLabel: string;
  tripId: string | null;
  travelerName: string;
  itemComida: string;
  items: CartItem[];
  foodTotal: number;
  baseFuelHelp: number;
  pickupDeviationKm: number;
  pickupDeviationFee: number;
  deliveryDistanceKm: number;
  deliveryDistanceFee: number;
  fuelHelpTotal: number;
  driverTip: number;
  driverPayout: number;
  platformFee: number;
  buyerTotal: number;
  driverNetEarnings: number;
  deviationKm: number;
  stage: OrderStage;
  confirmationPin: string | null;
  highwayProgress: number;
  isGpsRunning: boolean;
  pickupLocation: string;
}
