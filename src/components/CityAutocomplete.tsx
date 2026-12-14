import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MapPin, X } from 'lucide-react';
import {
  FEATURED_CITIES_TOP10,
  normalizeCityText,
  searchCitiesInstant,
  useIbgeCities,
  type IbgeCity,
} from '../services/ibgeCities';

interface CityAutocompleteProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (cityLabel: string) => void;
  cities?: IbgeCity[];
  loading?: boolean;
  placeholder?: string;
  theme?: 'light' | 'dark';
  allowClear?: boolean;
  emptyClearText?: string;
}

const CityAutocompleteInner: React.FC<CityAutocompleteProps> = ({
  id,
  label,
  value,
  onChange,
  cities: externalCities,
  loading: externalLoading,
  placeholder = 'Digite 2+ letras (SC, PR, RS, SP, RJ)',
  theme = 'light',
  allowClear = false,
  emptyClearText = 'Todas as cidades',
}) => {
  const {
    cities: lazyCities,
    loading: lazyLoading,
    ensureLoaded,
  } = useIbgeCities();

  const cities = externalCities || lazyCities;
  const loading = externalLoading ?? lazyLoading;

  const [open, setOpen] = useState(false);
  const [inputText, setInputText] = useState(value);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isDark = theme === 'dark';

  useEffect(() => {
    if (!open) {
      setInputText(value);
    }
  }, [value, open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setInputText(value);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open, value]);

  const normalizedInput = normalizeCityText(inputText);
  const isUnchangedSelection =
    normalizedInput === '' || normalizedInput === normalizeCityText(value);
  const isQueryActive = !isUnchangedSelection && normalizedInput.length >= 2;

  // Lazy-fetch the 2.100 IBGE cities ONLY after clicking and typing >= 2 letters
  useEffect(() => {
    if (open && isQueryActive && !externalCities) {
      ensureLoaded();
    }
  }, [open, isQueryActive, externalCities, ensureLoaded]);

  const suggestions = useMemo(() => {
    if (!open) return [];
    if (!isQueryActive) {
      return FEATURED_CITIES_TOP10;
    }
    return searchCitiesInstant(inputText, cities, 10);
  }, [open, isQueryActive, inputText, cities]);

  const handleSelectCity = (cityLabel: string) => {
    onChange(cityLabel);
    setInputText(cityLabel);
    setOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(suggestions.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = suggestions[highlightIndex] || suggestions[0];
      if (target) {
        handleSelectCity(target.label);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setInputText(value);
      inputRef.current?.blur();
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label
          htmlFor={id}
          className={`block text-xs font-medium mb-1 ${
            isDark ? 'text-slate-300' : 'text-zinc-700'
          }`}
        >
          {label}
        </label>
      )}

      <div className="relative">
        <MapPin
          className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
            isDark ? 'text-emerald-400' : 'text-rose-600'
          }`}
        />

        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          autoComplete="off"
          value={inputText}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setHighlightIndex(0);
          }}
          onClick={() => {
            if (!open) setOpen(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setInputText(next);
            setOpen(true);
            setHighlightIndex(0);
            if (allowClear && next === '') {
              onChange('');
            }
          }}
          onKeyDown={handleKeyDown}
          className={`w-full h-11 pl-9 pr-14 rounded-xl border text-sm transition-colors focus:outline-none ${
            isDark
              ? 'bg-[#0B0F17] border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500'
              : 'bg-white border-zinc-300 text-zinc-900 placeholder:text-zinc-400 focus:border-rose-600'
          }`}
        />

        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {(inputText || value) && (allowClear || open) && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Limpar cidade"
              onMouseDown={(e) => {
                e.preventDefault();
                setInputText('');
                setHighlightIndex(0);
                setOpen(true);
                if (allowClear) {
                  onChange('');
                } else {
                  inputRef.current?.focus();
                }
              }}
              className={`p-1.5 rounded-md transition-colors ${
                isDark
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Abrir lista de cidades"
            onMouseDown={(e) => {
              e.preventDefault();
              if (open) {
                setOpen(false);
                setInputText(value);
              } else {
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
            className={`p-1.5 rounded-md transition-colors ${
              isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-zinc-400 hover:text-zinc-700'
            }`}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {open && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 mt-1.5 z-50 rounded-xl border overflow-hidden ${
            isDark
              ? 'bg-[#111827] border-slate-600 text-slate-100'
              : 'bg-white border-zinc-300 text-zinc-900'
          }`}
        >
          <div
            className={`px-3 py-2 text-[11px] font-semibold flex items-center justify-between border-b ${
              isDark
                ? 'bg-[#0B0F17] border-slate-800 text-slate-400'
                : 'bg-zinc-50 border-zinc-100 text-zinc-500'
            }`}
          >
            <span>
              {!isQueryActive
                ? 'Sugestões principais · digite 2+ letras para buscar todas'
                : `Top ${suggestions.length} resultado(s) em SC, PR, RS, SP, RJ`}
            </span>
            {loading && <span className="text-[10px]">Carregando...</span>}
          </div>

          <div className="max-h-60 overflow-y-auto overscroll-contain py-1">
            {allowClear && (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectCity('');
                }}
                className={`w-full text-left px-3.5 py-2.5 text-xs font-medium flex items-center justify-between transition-colors ${
                  value === ''
                    ? isDark
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-rose-50 text-rose-700'
                    : isDark
                    ? 'hover:bg-slate-800 text-slate-300'
                    : 'hover:bg-zinc-50 text-zinc-600'
                }`}
              >
                <span>{emptyClearText}</span>
                <span className="text-[10px] opacity-70">Sem filtro</span>
              </button>
            )}

            {suggestions.length === 0 ? (
              <div
                className={`px-4 py-4 text-xs text-center ${
                  isDark ? 'text-slate-400' : 'text-zinc-500'
                }`}
              >
                Nenhuma cidade encontrada em SC, PR, RS, SP ou RJ para "{inputText}".
              </div>
            ) : (
              suggestions.map((city, idx) => {
                const isSelected =
                  normalizeCityText(city.label) === normalizeCityText(value);
                const isHighlighted = idx === highlightIndex;

                return (
                  <button
                    key={city.label}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectCity(city.label);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 min-h-[42px] text-sm flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? isDark
                          ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                          : 'bg-rose-50 text-rose-700 font-semibold'
                        : isHighlighted
                        ? isDark
                          ? 'bg-slate-800 text-white'
                          : 'bg-zinc-100 text-zinc-950'
                        : isDark
                        ? 'text-slate-200 hover:bg-slate-800/80'
                        : 'text-zinc-800 hover:bg-zinc-50'
                    }`}
                  >
                    <span className="truncate">{city.name}</span>
                    <span
                      className={`text-xs font-mono-tabular font-semibold shrink-0 ${
                        isDark ? 'text-slate-400' : 'text-zinc-500'
                      }`}
                    >
                      {city.uf}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const CityAutocomplete = React.memo(CityAutocompleteInner);
