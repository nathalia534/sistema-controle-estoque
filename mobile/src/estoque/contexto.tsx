import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useRef, useState } from 'react';

import {
  chamarApi, ErroApi, type ConfirmacaoMovimentacao, type DadosMovimentacao,
  type DadosProduto, type Produto, type Sessao, type Usuario,
} from './api';

const chaveContraste = 'estoque:alto-contraste';

interface FiltrosProduto {
  busca?: string;
  estoqueBaixo?: boolean;
}

interface EstoqueContexto {
  usuario: Usuario | null;
  entrar(login: string, senha: string): Promise<void>;
  sair(): Promise<void>;
  listarProdutos(filtros?: FiltrosProduto, signal?: AbortSignal): Promise<Produto[]>;
  cadastrarProduto(dados: DadosProduto): Promise<Produto>;
  movimentar(dados: DadosMovimentacao): Promise<ConfirmacaoMovimentacao>;
  confirmacao: ConfirmacaoMovimentacao | null;
  limparConfirmacao(): void;
  altoContraste: boolean;
  definirAltoContraste(valor: boolean): void;
}

const Contexto = createContext<EstoqueContexto | null>(null);

export function ProvedorEstoque({ children }: PropsWithChildren) {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const sessaoAtual = useRef<Sessao | null>(null);
  const [confirmacao, setConfirmacao] = useState<ConfirmacaoMovimentacao | null>(null);
  const [altoContraste, setAltoContraste] = useState(false);
  const alterouContraste = useRef(false);
  const gravacaoContraste = useRef(Promise.resolve());

  useEffect(() => {
    let montado = true;
    void AsyncStorage.getItem(chaveContraste).then((valor) => {
      if (montado && !alterouContraste.current) setAltoContraste(valor === 'true');
    }).catch(() => undefined);
    return () => { montado = false; };
  }, []);

  function definirAltoContraste(valor: boolean) {
    alterouContraste.current = true;
    setAltoContraste(valor);
    gravacaoContraste.current = gravacaoContraste.current
      .then(() => AsyncStorage.setItem(chaveContraste, String(valor)))
      .catch(() => undefined);
  }

  const atualizarSessao = useCallback((novaSessao: Sessao | null) => {
    sessaoAtual.current = novaSessao;
    setSessao(novaSessao);
    setConfirmacao(null);
  }, []);

  async function entrar(login: string, senha: string) {
    const autenticada = await chamarApi<Sessao>('/api/auth/login', {
      metodo: 'POST', corpo: { login, senha },
    });
    atualizarSessao(autenticada);
  }

  async function sair() {
    const token = sessaoAtual.current?.token;
    atualizarSessao(null);
    if (token) {
      await chamarApi<void>('/api/auth/logout', { metodo: 'POST', token }).catch(() => undefined);
    }
  }

  const comSessao = useCallback(async <T,>(
    rota: string, opcoes?: { metodo?: 'POST'; corpo?: object; signal?: AbortSignal },
  ): Promise<T> => {
    if (!sessao) throw new ErroApi('Entre novamente para continuar.', 401);
    try {
      return await chamarApi<T>(rota, { ...opcoes, token: sessao.token });
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 401 && sessaoAtual.current === sessao) {
        atualizarSessao(null);
      }
      throw erro;
    }
  }, [atualizarSessao, sessao]);

  const listarProdutos = useCallback((filtros: FiltrosProduto = {}, signal?: AbortSignal) => {
    const parametros = new URLSearchParams();
    if (filtros.busca?.trim()) parametros.set('busca', filtros.busca.trim());
    if (filtros.estoqueBaixo !== undefined) parametros.set('estoque_baixo', String(filtros.estoqueBaixo));
    const busca = parametros.toString();
    return comSessao<Produto[]>(`/api/produtos${busca ? `?${busca}` : ''}`, { signal });
  }, [comSessao]);

  function cadastrarProduto(dados: DadosProduto) {
    return comSessao<Produto>('/api/produtos', { metodo: 'POST', corpo: dados });
  }

  async function movimentar(dados: DadosMovimentacao) {
    const resultado = await comSessao<ConfirmacaoMovimentacao>('/api/movimentacoes', {
      metodo: 'POST', corpo: dados,
    });
    if (sessaoAtual.current === sessao) setConfirmacao(resultado);
    return resultado;
  }

  return (
    <Contexto.Provider value={{
      usuario: sessao?.usuario ?? null, entrar, sair, listarProdutos, cadastrarProduto, movimentar,
      confirmacao, limparConfirmacao: () => setConfirmacao(null), altoContraste, definirAltoContraste,
    }}>
      {children}
    </Contexto.Provider>
  );
}

export function useEstoque() {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('ProvedorEstoque ausente.');
  return contexto;
}
