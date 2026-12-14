import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Lock,
  Mail,
  Phone,
  User,
} from 'lucide-react';
import { HERO_SPREAD_IMAGE } from '../data/corridors';
import {
  isSupabaseConfigured,
  signInWithEmail,
  signUpWithEmail,
} from '../lib/supabase';
import { ResilientImage } from './ResilientImage';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

import type { Session } from '@supabase/supabase-js';

interface AuthScreenProps {
  onAuthenticated?: (session: Session) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nome, setNome] = useState('');
  const [telefoneWhatsapp, setTelefoneWhatsapp] = useState('');
  const [veiculo, setVeiculo] = useState('');
  const [temBolsaTermica, setTemBolsaTermica] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim() || !password.trim()) {
      setErrorMsg('Preencha e-mail e senha para continuar.');
      return;
    }

    if (mode === 'signup') {
      if (!nome.trim()) {
        setErrorMsg('Informe seu nome completo.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await signInWithEmail(email.trim(), password);
        if (res.session) {
          onAuthenticated?.(res.session);
        } else {
          setErrorMsg(
            'Não foi possível iniciar a sessão. Verifique se o e-mail foi confirmado.'
          );
        }
      } else {
        const result = await signUpWithEmail({
          email: email.trim(),
          password,
          nome: nome.trim(),
          telefoneWhatsapp: telefoneWhatsapp.trim(),
          temBolsaTermica,
          veiculo: veiculo.trim(),
        });

        if (result.session) {
          onAuthenticated?.(result.session);
        } else {
          setSuccessMsg(
            'Conta criada com sucesso! Faça login com seu e-mail e senha.'
          );
          setMode('login');
        }
      }
    } catch (err) {
      const rawMessage =
        err instanceof Error ? err.message : 'Erro ao autenticar.';
      if (rawMessage.toLowerCase().includes('invalid login credentials')) {
        setErrorMsg('E-mail ou senha incorretos.');
      } else if (rawMessage.toLowerCase().includes('already registered')) {
        setErrorMsg('Este e-mail já está cadastrado. Tente entrar.');
      } else {
        setErrorMsg(rawMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f7f8] flex flex-col">
      <header className="border-b border-zinc-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <span className="text-lg font-extrabold tracking-tight font-display text-zinc-950 whitespace-nowrap shrink-0">
            RotaSabores
          </span>
          <div className="flex items-center gap-3">
            <span className="text-xs text-zinc-500 hidden sm:inline">
              Entregas gastronômicas intermunicipais na estrada
            </span>
            <PWAInstallButton />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-[1040px] w-full rounded-2xl bg-white border border-zinc-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 relative min-h-[240px] lg:min-h-[560px] bg-zinc-900">
            <ResilientImage
              src={HERO_SPREAD_IMAGE}
              alt="Sabores regionais embalados para viagem"
              className="w-full h-full object-cover"
              fallbackLabel="RotaSabores"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15 p-6 sm:p-8 flex flex-col justify-end text-white">
              <p className="text-xs font-semibold text-rose-300">
                Comprador & Viajante em uma só conta
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance mt-1.5">
                Comida típica de outra cidade trazida por quem já está na estrada
              </h1>
              <p className="text-xs sm:text-sm text-zinc-200 mt-2.5 leading-relaxed max-w-md">
                Entre com seu e-mail e senha para cadastrar viagens reais, pedir iguarias regionais com cálculo transparente e acompanhar o trajeto por GPS em tempo real.
              </p>
            </div>
          </div>

          {/* Right Auth Column */}
          <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
            {!isSupabaseConfigured ? (
              <div className="space-y-4">
                <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                  <Database className="w-5 h-5" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-xl font-bold text-zinc-950">
                    Conecte o projeto ao Supabase
                  </h2>
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    As credenciais do Supabase ainda não estão configuradas no ambiente. Para ativar o login, cadastro e banco de dados em nuvem:
                  </p>
                </div>
                <ol className="text-xs text-zinc-700 space-y-2 bg-zinc-50 border border-zinc-200 rounded-xl p-4 list-decimal list-inside leading-relaxed">
                  <li>
                    <code className="font-mono-tabular font-semibold">
                      VITE_SUPABASE_URL
                    </code>{' '}
                    ({import.meta.env.VITE_SUPABASE_URL ? 'configurada' : 'pendente'}) e{' '}
                    <code className="font-mono-tabular font-semibold">
                      VITE_SUPABASE_ANON_KEY
                    </code>{' '}
                    ({import.meta.env.VITE_SUPABASE_ANON_KEY ? 'configurada' : 'pendente'}) nos segredos (Secrets) ou no arquivo{' '}
                    <code className="font-mono-tabular">.env</code>.
                  </li>
                  <li>
                    Execute o script SQL de criação das tabelas{' '}
                    <code className="font-mono-tabular">usuarios</code>,{' '}
                    <code className="font-mono-tabular">viagens</code> e{' '}
                    <code className="font-mono-tabular">pedidos</code> no SQL Editor do Supabase.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="space-y-1">
                  <h2 className="text-2xl font-bold text-zinc-950">
                    {mode === 'login' ? 'Entrar na sua conta' : 'Criar nova conta'}
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-500">
                    {mode === 'login'
                      ? 'Use seu e-mail e senha para acessar pedidos e viagens.'
                      : 'Cadastre-se para pedir de outras cidades ou entregar na sua rota.'}
                  </p>
                </div>

                {/* Mode Tabs */}
                <div
                  className="grid grid-cols-2 p-1 rounded-xl bg-zinc-100 border border-zinc-200"
                  role="tablist"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                      mode === 'login'
                        ? 'bg-white text-zinc-950 border border-zinc-200'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Entrar
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signup'}
                    onClick={() => {
                      setMode('signup');
                      setErrorMsg(null);
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                      mode === 'signup'
                        ? 'bg-white text-zinc-950 border border-zinc-200'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3.5">
                  {mode === 'signup' && (
                    <>
                      <div>
                        <label
                          htmlFor="auth-nome"
                          className="block text-xs font-medium text-zinc-700 mb-1"
                        >
                          Nome completo
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-zinc-400 absolute left-3 top-3 pointer-events-none" />
                          <input
                            id="auth-nome"
                            type="text"
                            value={nome}
                            onChange={(e) => setNome(e.target.value)}
                            placeholder="Como você quer ser chamado"
                            className="w-full h-10 pl-9 pr-3 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="auth-phone"
                            className="block text-xs font-medium text-zinc-700 mb-1"
                          >
                            Telefone / WhatsApp
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-3 pointer-events-none" />
                            <input
                              id="auth-phone"
                              type="tel"
                              value={telefoneWhatsapp}
                              onChange={(e) => setTelefoneWhatsapp(e.target.value)}
                              placeholder="(11) 99999-9999"
                              className="w-full h-10 pl-9 pr-3 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="auth-vehicle"
                            className="block text-xs font-medium text-zinc-700 mb-1"
                          >
                            Veículo (opcional)
                          </label>
                          <input
                            id="auth-vehicle"
                            type="text"
                            value={veiculo}
                            onChange={(e) => setVeiculo(e.target.value)}
                            placeholder="Ex: Onix Prata"
                            className="w-full h-10 px-3 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2.5 text-xs text-zinc-700 cursor-pointer pt-0.5">
                        <input
                          type="checkbox"
                          checked={temBolsaTermica}
                          onChange={(e) => setTemBolsaTermica(e.target.checked)}
                          className="w-4 h-4 rounded border-zinc-300 accent-rose-600"
                        />
                        <span>
                          Possuo bolsa ou caixa térmica para transportar alimentos
                        </span>
                      </label>
                    </>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      E-mail
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-3 pointer-events-none" />
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="voce@exemplo.com"
                        className="w-full h-10 pl-9 pr-3 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      Senha
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-3 pointer-events-none" />
                      <input
                        id="auth-password"
                        type="password"
                        autoComplete={
                          mode === 'login' ? 'current-password' : 'new-password'
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo de 6 caracteres"
                        className="w-full h-10 pl-9 pr-3 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div
                      className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2.5 flex items-start gap-2 text-xs text-rose-700"
                      role="alert"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {successMsg && (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2.5 flex items-start gap-2 text-xs text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                  >
                    {loading
                      ? 'Aguarde...'
                      : mode === 'login'
                      ? 'Entrar no RotaSabores'
                      : 'Criar minha conta'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
};
