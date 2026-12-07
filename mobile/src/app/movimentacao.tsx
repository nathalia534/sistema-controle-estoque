import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErroApi, type Produto, type TipoMovimentacao } from '@/estoque/api';
import { useEstoque } from '@/estoque/contexto';
import { Botao, Campo, Cartao, Mensagem, Tela, Texto, usePaleta } from '@/estoque/ui';

type Consulta =
  | { estado: 'carregando'; atualizando?: boolean }
  | { estado: 'erro'; mensagem: string }
  | { estado: 'pronta'; produtos: Produto[] };

export default function MovimentacaoScreen() {
  const { listarProdutos, movimentar } = useEstoque();
  const { produto: produtoParam } = useLocalSearchParams<{ produto?: string }>();
  const paleta = usePaleta();
  const [consulta, setConsulta] = useState<Consulta>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  const [idProduto, setIdProduto] = useState<number | null>(() => {
    const id = Number(produtoParam);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  });
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<TipoMovimentacao>('ENTRADA');
  const [quantidade, setQuantidade] = useState('');
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const envioEmAndamento = useRef(false);
  const visivel = useRef(false);

  useFocusEffect(
    useCallback(() => {
      const controle = new AbortController();
      visivel.current = true;
      setConsulta({ estado: 'carregando', atualizando: tentativa > 0 });

      async function carregarProdutos() {
        try {
          const produtos = await listarProdutos(undefined, controle.signal);
          if (!controle.signal.aborted) setConsulta({ estado: 'pronta', produtos });
        } catch (falha) {
          if (!controle.signal.aborted) {
            setConsulta({
              estado: 'erro',
              mensagem: falha instanceof ErroApi ? falha.message : 'Não foi possível carregar os produtos.',
            });
          }
        }
      }

      void carregarProdutos();
      return () => {
        visivel.current = false;
        controle.abort();
      };
    }, [listarProdutos, tentativa]),
  );

  const produtos = consulta.estado === 'pronta' ? consulta.produtos : [];
  const produto = produtos.find((item) => item.id_produto === idProduto);
  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const opcoes = produto ? [] : produtos.filter((item) =>
    item.nome.toLocaleLowerCase('pt-BR').includes(termo) || item.codigo.toLocaleLowerCase('pt-BR').includes(termo),
  );

  function escolherTipo(opcao: TipoMovimentacao) {
    setTipo(opcao);
    setErro(undefined);
  }

  async function confirmar() {
    if (envioEmAndamento.current) return;
    if (!produto) {
      setErro('Selecione o produto que será movimentado.');
      return;
    }
    const textoQuantidade = quantidade.trim();
    const inteiro = Number(textoQuantidade);
    if (!/^[0-9]+$/.test(textoQuantidade) || inteiro <= 0 || inteiro > 2_147_483_647) {
      setErro('Informe uma quantidade inteira de 1 a 2.147.483.647.');
      return;
    }

    envioEmAndamento.current = true;
    setEnviando(true);
    setErro(undefined);
    try {
      await movimentar({ id_produto: produto.id_produto, tipo, quantidade: inteiro });
      if (visivel.current) router.replace('/resultado');
    } catch (falha) {
      if (!visivel.current) return;
      if (falha instanceof ErroApi && falha.codigo === 'ESTOQUE_INSUFICIENTE') {
        setErro('Estoque insuficiente para esta saída. Confira a quantidade atual e ajuste o valor informado.');
        setTentativa((valor) => valor + 1);
      } else {
        setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível confirmar a movimentação.');
      }
    } finally {
      envioEmAndamento.current = false;
      if (visivel.current) setEnviando(false);
    }
  }

  return (
    <Tela titulo="Registrar movimentação" subtitulo="Selecione o produto e informe a operação e a quantidade.">
      <Cartao>
        <View style={styles.campos}>
          <Texto tipo="forte" accessibilityRole="header">Produto</Texto>
          {consulta.estado === 'carregando' && (
            <View style={styles.carregando} accessibilityLiveRegion="polite">
              <ActivityIndicator color={paleta.primaria} />
              <Texto>{consulta.atualizando ? 'Atualizando produtos…' : 'Carregando produtos…'}</Texto>
            </View>
          )}
          {consulta.estado === 'erro' && (
            <>
              <Mensagem tipo="erro">{consulta.mensagem}</Mensagem>
              <Botao titulo="Tentar novamente" variante="secundario" onPress={() => setTentativa((valor) => valor + 1)} />
            </>
          )}
          {consulta.estado === 'pronta' && (produto ? (
            <View style={styles.produtoLinha}>
              <View style={styles.produtoInfo}>
                <Texto tipo="forte">{produto.nome}</Texto>
                <Texto tipo="muted">Código {produto.codigo}</Texto>
                <Texto>Quantidade atual <Texto tipo="forte">{produto.quantidade_atual}</Texto></Texto>
              </View>
              <Botao
                titulo="Alterar produto"
                variante="secundario"
                desabilitado={enviando}
                onPress={() => {
                  setIdProduto(null);
                  setBusca('');
                  setErro(undefined);
                }}
              />
            </View>
          ) : (
            <>
              {produtos.length > 0 && (
                <Campo
                  rotulo="Selecionar produto"
                  placeholder="Pesquise por nome ou código"
                  value={busca}
                  onChangeText={setBusca}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              )}
              {opcoes.length === 0 ? (
                <Mensagem tipo="info">
                  {produtos.length === 0 ? 'Nenhum produto disponível.' : 'Nenhum produto corresponde à busca.'}
                </Mensagem>
              ) : (
                <View style={styles.acoes}>
                  {opcoes.map((item) => (
                    <Botao
                      key={item.id_produto}
                      titulo={`${item.nome} · Código ${item.codigo}`}
                      variante="secundario"
                      onPress={() => {
                        setIdProduto(item.id_produto);
                        setErro(undefined);
                      }}
                    />
                  ))}
                </View>
              )}
            </>
          ))}
        </View>
      </Cartao>

      <Cartao>
        <View style={styles.campos}>
          <Texto tipo="forte" accessibilityRole="header">Tipo de operação</Texto>
          <View style={styles.acoes}>
            <Botao
              titulo="Entrada"
              variante="secundario"
              selecionado={tipo === 'ENTRADA'}
              desabilitado={enviando}
              onPress={() => escolherTipo('ENTRADA')}
            />
            <Botao
              titulo="Saída"
              variante="secundario"
              selecionado={tipo === 'SAIDA'}
              desabilitado={enviando}
              onPress={() => escolherTipo('SAIDA')}
            />
          </View>
          <Campo
            rotulo="Quantidade"
            placeholder="Ex. 5"
            value={quantidade}
            onChangeText={(valor) => {
              setQuantidade(valor);
              setErro(undefined);
            }}
            inputMode="numeric"
            editable={!enviando}
          />
        </View>
      </Cartao>

      {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
      <View style={styles.acoes}>
        <Botao titulo={enviando ? 'Confirmando…' : 'Confirmar'} desabilitado={enviando} onPress={confirmar} />
        <Botao
          titulo="Cancelar"
          variante="secundario"
          desabilitado={enviando}
          onPress={() => router.dismissTo('/')}
        />
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  campos: { gap: 10 },
  carregando: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  produtoLinha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  produtoInfo: { flexGrow: 1, minWidth: 0, flexBasis: 170, gap: 4 },
});
