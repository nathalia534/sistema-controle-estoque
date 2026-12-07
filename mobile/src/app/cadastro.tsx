import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi, type Produto } from '@/estoque/api';
import { useEstoque } from '@/estoque/contexto';
import { Botao, Campo, Cartao, Mensagem, Tela, Texto } from '@/estoque/ui';

const quantidadeMaxima = 2_147_483_647;

function textoValido(valor: string, limite: number) {
  return valor.length > 0 && [...valor].length <= limite && !valor.includes('\0') && !/\p{Surrogate}/u.test(valor);
}

function lerQuantidade(valor: string): number | null {
  const texto = valor.trim();
  const inteiro = Number(texto);
  return /^[0-9]+$/.test(texto) && inteiro <= quantidadeMaxima ? inteiro : null;
}

export default function CadastroScreen() {
  const { cadastrarProduto, usuario } = useEstoque();
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [quantidade, setQuantidade] = useState('0');
  const [estoqueMinimo, setEstoqueMinimo] = useState('0');
  const [erro, setErro] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [criado, setCriado] = useState<Produto>();
  const envioEmAndamento = useRef(false);
  const visivel = useRef(false);

  useFocusEffect(useCallback(() => {
    visivel.current = true;
    return () => { visivel.current = false; };
  }, []));

  async function salvarProduto() {
    if (envioEmAndamento.current || usuario?.perfil !== 'ADMIN') return;
    const nomeLimpo = nome.trim();
    const codigoLimpo = codigo.trim();
    const quantidadeInicial = lerQuantidade(quantidade);
    const minimo = lerQuantidade(estoqueMinimo);

    if (!textoValido(nomeLimpo, 150)) {
      setErro('Informe um nome válido com até 150 caracteres.');
      return;
    }
    if (!textoValido(codigoLimpo, 50)) {
      setErro('Informe um código válido com até 50 caracteres.');
      return;
    }
    if (quantidadeInicial === null || minimo === null) {
      setErro('A quantidade inicial e o estoque mínimo devem ser inteiros de 0 a 2.147.483.647.');
      return;
    }

    envioEmAndamento.current = true;
    setEnviando(true);
    setErro(undefined);
    try {
      const produto = await cadastrarProduto({
        nome: nomeLimpo,
        codigo: codigoLimpo,
        quantidade_inicial: quantidadeInicial,
        estoque_minimo: minimo,
      });
      if (visivel.current) setCriado(produto);
    } catch (falha) {
      if (visivel.current) {
        setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível cadastrar o produto.');
      }
    } finally {
      envioEmAndamento.current = false;
      if (visivel.current) setEnviando(false);
    }
  }

  function voltar() {
    router.dismissTo('/');
  }

  if (usuario?.perfil !== 'ADMIN') {
    return (
      <Tela titulo="Cadastrar produto">
        <Mensagem tipo="aviso">O cadastro de produtos é exclusivo de administradores.</Mensagem>
        <Botao titulo="Voltar ao estoque" onPress={voltar} />
      </Tela>
    );
  }

  if (criado) {
    return (
      <Tela titulo="Cadastrar produto">
        <Mensagem tipo="sucesso">Produto cadastrado com sucesso.</Mensagem>
        <Cartao>
          <Texto tipo="forte">{criado.nome}</Texto>
          <Texto tipo="muted">Código {criado.codigo} · Quantidade inicial {criado.quantidade_atual}</Texto>
        </Cartao>
        <Botao titulo="Voltar ao estoque" onPress={voltar} />
      </Tela>
    );
  }

  return (
    <Tela titulo="Cadastrar produto" subtitulo="Defina o saldo inicial e a quantidade mínima do produto.">
      <Cartao>
        <View style={styles.campos}>
          <Campo rotulo="Nome" value={nome} onChangeText={setNome} editable={!enviando} />
          <Campo
            rotulo="Código"
            value={codigo}
            onChangeText={setCodigo}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!enviando}
          />
          <Campo
            rotulo="Quantidade inicial"
            value={quantidade}
            onChangeText={setQuantidade}
            inputMode="numeric"
            selectTextOnFocus
            editable={!enviando}
          />
          <Campo
            rotulo="Estoque mínimo"
            value={estoqueMinimo}
            onChangeText={setEstoqueMinimo}
            inputMode="numeric"
            selectTextOnFocus
            editable={!enviando}
          />
        </View>
      </Cartao>

      {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
      <View style={styles.acoes}>
        <Botao titulo={enviando ? 'Salvando produto…' : 'Salvar produto'} desabilitado={enviando} onPress={salvarProduto} />
        <Botao titulo="Cancelar" variante="secundario" desabilitado={enviando} onPress={voltar} />
      </View>
    </Tela>
  );
}

const styles = StyleSheet.create({
  campos: { gap: 12 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
});
