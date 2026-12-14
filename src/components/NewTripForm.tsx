import React, { useState } from 'react';
import { buildDynamicCorridor, makeRouteKey } from '../services/ibgeCities';
import type { UserProfile } from '../types/marketplace';
import { CityAutocomplete } from './CityAutocomplete';

interface NewTripFormProps {
  currentUser: UserProfile;
  initialOriginCity: string;
  initialDestinationCity: string;
  acceptNotice: string | null;
  onClose: () => void;
  onUpdateProfile: (updates: {
    telefoneWhatsapp: string;
    temBolsaTermica: boolean;
    veiculo: string;
  }) => Promise<void>;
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
}

const NewTripFormInner: React.FC<NewTripFormProps> = ({
  currentUser,
  initialOriginCity,
  initialDestinationCity,
  acceptNotice,
  onClose,
  onUpdateProfile,
  onCreateTrip,
}) => {
  const [vehicle, setVehicle] = useState(currentUser.veiculo || '');
  const [temBolsaTermica, setTemBolsaTermica] = useState(
    currentUser.temBolsaTermica
  );
  const [telefoneWhatsapp, setTelefoneWhatsapp] = useState(
    currentUser.telefoneWhatsapp || ''
  );
  const [tripOriginCity, setTripOriginCity] = useState(
    initialOriginCity || 'São Paulo - SP'
  );
  const [tripDestinationCity, setTripDestinationCity] = useState(
    initialDestinationCity || 'São Bento do Sul - SC'
  );
  const [tripDate, setTripDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [departureTime, setDepartureTime] = useState('14:00');
  const [estimatedArrivalTime, setEstimatedArrivalTime] = useState('20:15');
  const [fuelShare, setFuelShare] = useState<number>(32);
  const [spotsLeft, setSpotsLeft] = useState<number>(2);
  const [savingTrip, setSavingTrip] = useState(false);
  const [tripFormError, setTripFormError] = useState<string | null>(null);

  const handleTripSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicle.trim()) {
      setTripFormError('Informe o modelo do veículo.');
      return;
    }
    if (!tripOriginCity.trim() || !tripDestinationCity.trim()) {
      setTripFormError('Selecione a cidade de origem e a cidade de destino.');
      return;
    }
    setTripFormError(null);

    const canonicalRouteId = makeRouteKey(tripOriginCity, tripDestinationCity);

    setSavingTrip(true);
    try {
      await onUpdateProfile({
        telefoneWhatsapp: telefoneWhatsapp.trim(),
        temBolsaTermica,
        veiculo: vehicle.trim(),
      });

      await onCreateTrip({
        routeId: canonicalRouteId,
        origem: tripOriginCity.trim(),
        destino: tripDestinationCity.trim(),
        dataViagem: new Date(`${tripDate}T${departureTime}:00`).toISOString(),
        departureTime: departureTime || '14:00',
        estimatedArrivalTime: estimatedArrivalTime || '20:15',
        fuelShare: Math.max(10, Number(fuelShare) || 30),
        spotsLeft: Math.max(1, Number(spotsLeft) || 2),
        vehicle: vehicle.trim(),
        temBolsaTermica,
      });

      onClose();
    } catch (err) {
      setTripFormError(
        err instanceof Error
          ? err.message
          : 'Erro ao salvar viagem no Supabase.'
      );
    } finally {
      setSavingTrip(false);
    }
  };

  return (
    <section className="rounded-2xl bg-[#111827] border border-emerald-500/40 p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white">
            Cadastrar Nova Viagem na Rota
          </h2>
          <p className="text-xs text-slate-400">
            Salva diretamente no Supabase e fica visível em tempo real para todos os compradores.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-medium text-slate-400 hover:text-white"
        >
          Fechar
        </button>
      </div>

      {acceptNotice && (
        <p className="text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          {acceptNotice}
        </p>
      )}

      <form
        onSubmit={handleTripSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Seu veículo
          </label>
          <input
            type="text"
            value={vehicle}
            onChange={(e) => setVehicle(e.target.value)}
            placeholder="Ex: Onix Sedan Prata"
            className="w-full h-10 px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Telefone / WhatsApp
          </label>
          <input
            type="tel"
            value={telefoneWhatsapp}
            onChange={(e) => setTelefoneWhatsapp(e.target.value)}
            placeholder="(11) 99999-9999"
            className="w-full h-10 px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <CityAutocomplete
            id="trip-form-origin"
            label="Cidade de origem (SC, PR, RS, SP, RJ)"
            value={tripOriginCity}
            onChange={(city) => {
              setTripOriginCity(city);
              const dyn = buildDynamicCorridor(city, tripDestinationCity);
              setFuelShare(dyn.baseFuelShare);
            }}
            placeholder="Digite 2+ letras"
            theme="dark"
          />

          <CityAutocomplete
            id="trip-form-destination"
            label="Cidade de destino (SC, PR, RS, SP, RJ)"
            value={tripDestinationCity}
            onChange={(city) => {
              setTripDestinationCity(city);
              const dyn = buildDynamicCorridor(tripOriginCity, city);
              setFuelShare(dyn.baseFuelShare);
            }}
            placeholder="Digite 2+ letras"
            theme="dark"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Data da viagem
          </label>
          <input
            type="date"
            value={tripDate}
            onChange={(e) => setTripDate(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Horário de saída
          </label>
          <input
            type="time"
            value={departureTime}
            onChange={(e) => setDepartureTime(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Chegada estimada
          </label>
          <input
            type="time"
            value={estimatedArrivalTime}
            onChange={(e) => setEstimatedArrivalTime(e.target.value)}
            className="w-full h-10 px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Ajuda combustível (R$)
          </label>
          <input
            type="number"
            min={10}
            max={150}
            value={fuelShare}
            onChange={(e) => setFuelShare(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Espaço disponível (volumes)
          </label>
          <input
            type="number"
            min={1}
            max={10}
            value={spotsLeft}
            onChange={(e) => setSpotsLeft(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-lg bg-[#0B0F17] border border-slate-700 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-4 pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={temBolsaTermica}
              onChange={(e) => setTemBolsaTermica(e.target.checked)}
              className="w-4 h-4 rounded border-slate-600 accent-emerald-500"
            />
            <span>Tenho bolsa ou caixa térmica para alimentos</span>
          </label>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingTrip}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors"
            >
              {savingTrip ? 'Salvando...' : 'Publicar Viagem na Rota'}
            </button>
          </div>
        </div>

        {tripFormError && (
          <div className="sm:col-span-2 lg:col-span-4 text-xs font-medium text-amber-400">
            {tripFormError}
          </div>
        )}
      </form>
    </section>
  );
};

export const NewTripForm = React.memo(NewTripFormInner);
