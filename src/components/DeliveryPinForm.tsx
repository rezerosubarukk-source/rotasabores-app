import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';

interface DeliveryPinFormProps {
  orderId: string;
  destinationCity: string;
  hasPin: boolean;
  onVerifyDeliveryPin: (
    orderId: string,
    pinInput: string
  ) => Promise<{ ok: boolean; message: string }>;
}

const DeliveryPinFormInner: React.FC<DeliveryPinFormProps> = ({
  orderId,
  destinationCity,
  hasPin,
  onVerifyDeliveryPin,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinFeedback, setPinFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await onVerifyDeliveryPin(orderId, pinInput);
    setPinFeedback({
      type: result.ok ? 'success' : 'error',
      text: result.message,
    });
    if (result.ok) {
      setPinInput('');
    }
  };

  return (
    <form
      onSubmit={handlePinSubmit}
      className="rounded-xl bg-[#0B0F17] border border-slate-800 p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        <KeyRound className="w-4 h-4 text-emerald-400" />
        <h3 className="text-sm font-semibold text-white">
          Confirmar entrega com PIN
        </h3>
      </div>

      {hasPin ? (
        <>
          <p className="text-xs text-slate-400 leading-relaxed">
            Ao chegar em {destinationCity}, solicite ao comprador o código de 4 dígitos para liberar o repasse.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) =>
                setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="0000"
              aria-label="Código de 4 dígitos do cliente"
              className="w-full h-11 px-3 rounded-lg bg-[#111827] border border-slate-700 text-center font-mono-tabular text-lg font-bold tracking-[0.35em] text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="px-4 h-11 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            >
              Finalizar
            </button>
          </div>

          {pinFeedback && (
            <p
              className={`text-xs font-medium ${
                pinFeedback.type === 'success'
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {pinFeedback.text}
            </p>
          )}
        </>
      ) : (
        <p className="text-xs text-slate-400 leading-relaxed">
          Clique em{' '}
          <strong className="text-slate-200">
            &quot;Abrir Rota no GPS / Iniciar Viagem&quot;
          </strong>{' '}
          para ativar o trajeto e gerar o código de 4 dígitos do cliente.
        </p>
      )}
    </form>
  );
};

export const DeliveryPinForm = React.memo(DeliveryPinFormInner);
