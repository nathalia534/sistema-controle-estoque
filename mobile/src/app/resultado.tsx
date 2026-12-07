import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErroApi, type Produto } from '@/estoque/api';
import { useEstoque } from '@/estoque/contexto';
import { Botao, Cartao, Mensagem, Tela, Texto, usePaleta } from '@/estoque/ui';

type Consulta =
  | { estado: 'carregando'; atualizando?: boolean }
  | { estado: 'erro'; mensagem: string }
  | { estado: 'pronta'; produtos: Produto[] };

export default function ResultadoScreen() {
  const { confirmacao, limparConfirmacao, listarProdutos } = useEstoque();
  const paleta = usePaleta();
  const [consulta, setConsulta] = useState<Consulta>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!confirmacao) return;
      const controle = new AbortController();
      setConsulta({ estado: 'carregando', atualizando: tentativa > 0 });

      async function carregarAlertas() {
        try {
          const produtos = await listarProdutos({ estoqueBaixo: true }, controle.signal);
          if (!controle.signal.aborted) setConsulta({ estado: 'pronta', produtos });
        } catch (falha) {
          if (!controle.signal.aborted) {
            setConsulta({
              estado: 'erro',
              mensagem: falha instanceof ErroApi ? falha.message : 'Não foi possível consultar os alertas de estoque.',
            });
          }
        }
      }

      void carregarAlertas();
      return () => controle.abort();
    }, [confirmacao, listarProdutos, tentativa]),
  );

  function novaMovimentacao() {
    limparConfirmacao();
    router.replace('/movimentacao');
  }

  function voltarAoEstoque() {
    limparConfirmacao();
    router.dismissTo('/');
  }

  if (!confirmacao) {
    return (
      <Tela titulo="Resultado da movimentação">
        <Mensagem tipo="info">Nenhuma movimentação foi confirmada nesta tela.</Mensagem>
        <View style={styles.acoes}>
          <Botao titulo="Nova movimentação" onPress={novaMovimentacao} />
          <Botao titulo="Voltar ao estoque" variante="secundario" onPress={voltarAoEstoque} />
        </View>
      </Tela>
    );
  }

  return (
    <Tela titulo="Resultado da movimentação">
      <Mensagem tipo="sucesso">Movimentação registrada com sucesso.</Mensagem>
      <Cartao>
        <View style={styles.detalhes}>
          <View style={styles.identificacao}>
            <Texto tipo="titulo" accessibilityRole="header">{confirmacao.produto.nome}</Texto>
            <Texto tipo="muted">Código {confirmacao.produto.codigo}</Texto>
          </View>
          <View style={styles.metricas}>
            <View style={styles.metrica}>
              <Texto tipo="muted">Tipo da operação</Texto>
              <Texto tipo="forte">{confirmacao.tipo === 'ENTRADA' ? 'Entrada' : 'Saída'}</Texto>
            </View>
            <View style={styles.metrica}>
              <Texto tipo="muted">Quantidade registrada</Texto>
              <Texto tipo="forte">{confirmacao.quantidade}</Texto>
            </View>
            <View style={styles.metrica}>
              <Texto tipo="muted">Estoque anterior</Texto>
              <Texto tipo="forte" style={styles.quantidade}>{confirmacao.estoque_anterior}</Texto>
            </View>
            <View style={styles.metrica}>
              <Texto tipo="muted">Estoque atualizado</Texto>
              <Texto tipo="forte" style={styles.quantidade}>{confirmacao.estoque_atualizado}</Texto>
            </View>
          </View>
        </View>
      </Cartao>

      <View style={styles.alertas}>
        <Texto tipo="forte" accessibilityRole="header">Produtos com estoque baixo</Texto>
        {consulta.estado === 'carregando' && (
          <View style={styles.carregando} accessibilityLiveRegion="polite">
            <ActivityIndicator color={paleta.primaria} />
            <Texto>{consulta.atualizando ? 'Atualizando alertas…' : 'Consultando alertas…'}</Texto>
          </View>
        )}
        {consulta.estado === 'erro' && (
          <>
            <Mensagem tipo="erro">{consulta.mensagem}</Mensagem>
            <Botao titulo="Tentar consultar novamente" variante="secundario" onPress={() => setTentativa((valor) => valor + 1)} />
          </>
        )}
        {consulta.estado === 'pronta' && (consulta.produtos.length === 0 ? (
          <Mensagem tipo="info">Nenhum produto está com estoque baixo.</Mensagem>
        ) : consulta.produtos.map((produto) => (
          <Cartao key={produto.id_produto}>
            <View style={styles.alertaLinha}>
              <View style={styles.identificacao}>
                <Texto tipo="forte">{produto.nome}</Texto>
                <Texto tipo="muted">Código {produto.codigo} · Atual {produto.quantidade_atual} · Mínimo {produto.estoque_minimo}</Texto>
              </View>
              <Texto
                accessibilityLabel="Atenção, estoque baixo"
                style={[styles.aviso, { color: paleta.alertaTexto, backgroundColor: paleta.alertaFundo }]}
              >
                ⚠ Estoque baixo
              </Texto>
            </View>
          </Cartao>
        )))}
      </View>

      <View style={styles.acoes}>
        <Botao titulo="Nova movimentação" onPress={novaMovimentacao} />
        <Botao titulo="Voltar ao estoque" variante="secundario" onPress={voltarAoEstoque} />
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  detalhes: { gap: 14 },
  identificacao: { gap: 4, flexShrink: 1 },
  metricas: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metrica: { minWidth: 130, flexGrow: 1, gap: 3 },
  quantidade: { fontSize: 26, lineHeight: 32, fontVariant: ['tabular-nums'] },
  alertas: { gap: 10 },
  carregando: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  alertaLinha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  aviso: { borderRadius: 6, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 3, fontWeight: '700' },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
});
