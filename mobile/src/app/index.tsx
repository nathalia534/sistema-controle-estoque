import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErroApi, type Produto } from '@/estoque/api';
import { useEstoque } from '@/estoque/contexto';
import { Botao, Campo, Cartao, Mensagem, Tela, Texto, usePaleta } from '@/estoque/ui';

type Consulta =
  | { estado: 'carregando'; atualizando?: boolean }
  | { estado: 'erro'; mensagem: string }
  | { estado: 'pronta'; produtos: Produto[] };

export default function EstoqueScreen() {
  const { listarProdutos, usuario } = useEstoque();
  const paleta = usePaleta();
  const [busca, setBusca] = useState('');
  const [somenteBaixo, setSomenteBaixo] = useState(false);
  const [consulta, setConsulta] = useState<Consulta>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);

  useFocusEffect(
    useCallback(() => {
      const controle = new AbortController();
      const termo = busca.trim();
      setConsulta({ estado: 'carregando', atualizando: tentativa > 0 });
      const espera = setTimeout(async () => {
        try {
          const produtos = await listarProdutos(
            { busca: termo || undefined, estoqueBaixo: somenteBaixo || undefined },
            controle.signal,
          );
          if (!controle.signal.aborted) setConsulta({ estado: 'pronta', produtos });
        } catch (erro) {
          if (!controle.signal.aborted) {
            setConsulta({
              estado: 'erro',
              mensagem: erro instanceof ErroApi ? erro.message : 'Não foi possível consultar o estoque.',
            });
          }
        }
      }, termo ? 300 : 0);

      return () => {
        clearTimeout(espera);
        controle.abort();
      };
    }, [busca, listarProdutos, somenteBaixo, tentativa]),
  );

  return (
    <Tela titulo="Controle de estoque" subtitulo="Consulte as quantidades disponíveis e registre entradas e saídas.">
      <View style={styles.linhaAcoes}>
        <Botao titulo="Registrar movimentação" onPress={() => router.push('/movimentacao')} />
        {usuario?.perfil === 'ADMIN' && (
          <Botao titulo="Cadastrar produto" variante="secundario" onPress={() => router.push('/cadastro')} />
        )}
      </View>

      <View style={[styles.ferramentas, { borderColor: paleta.borda, backgroundColor: paleta.superficie }]}>
        <Campo
          rotulo="Pesquisar por nome ou código"
          value={busca}
          onChangeText={setBusca}
          placeholder="Ex. Arroz ou 001"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        <View style={styles.linhaAcoes}>
          <Botao
            titulo="Somente estoque baixo"
            variante="secundario"
            selecionado={somenteBaixo}
            onPress={() => setSomenteBaixo((atual) => !atual)}
          />
          {(busca.length > 0 || somenteBaixo) && (
            <Botao
              titulo="Limpar filtros"
              variante="secundario"
              onPress={() => {
                setBusca('');
                setSomenteBaixo(false);
              }}
            />
          )}
        </View>
      </View>

      {consulta.estado === 'carregando' && (
        <View style={styles.estadoCarregando} accessibilityLiveRegion="polite">
          <ActivityIndicator color={paleta.primaria} />
          <Texto>{consulta.atualizando ? 'Atualizando produtos…' : 'Carregando produtos…'}</Texto>
        </View>
      )}

      {consulta.estado === 'erro' && (
        <View style={styles.lista}>
          <Mensagem tipo="erro">{consulta.mensagem}</Mensagem>
          <Botao titulo="Tentar novamente" variante="secundario" onPress={() => setTentativa((valor) => valor + 1)} />
        </View>
      )}

      {consulta.estado === 'pronta' && (
        <View style={styles.lista}>
          <Texto tipo="forte" accessibilityRole="header">Produtos em estoque</Texto>
          {consulta.produtos.length === 0 ? (
            <Mensagem tipo="info">
              {busca.trim() || somenteBaixo ? 'Nenhum produto corresponde aos filtros.' : 'Nenhum produto cadastrado.'}
            </Mensagem>
          ) : consulta.produtos.map((produto) => (
            <Cartao key={produto.id_produto}>
              <View style={styles.produtoLinha}>
                <View style={styles.identificacao}>
                  <Texto tipo="forte">{produto.nome}</Texto>
                  <Texto tipo="muted">Código {produto.codigo} · Mínimo {produto.estoque_minimo}</Texto>
                  {produto.estoque_baixo && (
                    <Texto
                      accessibilityLabel="Atenção, estoque baixo"
                      style={[styles.alerta, { color: paleta.alertaTexto, backgroundColor: paleta.alertaFundo }]}
                    >
                      ⚠ Estoque baixo
                    </Texto>
                  )}
                </View>
                <View style={styles.saldo}>
                  <Texto tipo="muted">Quantidade disponível</Texto>
                  <Texto tipo="titulo" style={styles.quantidade}>{produto.quantidade_atual}</Texto>
                </View>
              </View>
            </Cartao>
          ))}
        </View>
      )}
    </Tela>
  );
}

const styles = StyleSheet.create({
  linhaAcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  ferramentas: { gap: 11, padding: 14, borderWidth: 1, borderRadius: 12 },
  lista: { gap: 10 },
  estadoCarregando: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  produtoLinha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  identificacao: { flexGrow: 1, flexBasis: 210, minWidth: 0, gap: 4 },
  saldo: { alignItems: 'flex-start', gap: 2 },
  quantidade: { fontSize: 28, lineHeight: 34, fontVariant: ['tabular-nums'] },
  alerta: { alignSelf: 'flex-start', borderRadius: 6, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 3, fontWeight: '700' },
});
