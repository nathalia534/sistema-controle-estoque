import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '@/estoque/api';
import { useEstoque } from '@/estoque/contexto';
import { Botao, Campo, Cartao, Mensagem, Tela } from '@/estoque/ui';

export default function Login() {
  const { entrar } = useEstoque();
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const enviando = useRef(false);

  async function confirmar() {
    if (enviando.current) return;
    if (!login.trim() || !senha) {
      setErro('Informe o usuário e a senha.');
      return;
    }

    enviando.current = true;
    setCarregando(true);
    setErro('');
    try {
      await entrar(login.trim(), senha);
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível entrar. Tente novamente.');
    } finally {
      enviando.current = false;
      setCarregando(false);
    }
  }

  return (
    <Tela titulo="Entrar" subtitulo="Use sua conta para acessar o estoque e registrar movimentações.">
      <View style={estilos.formulario}>
        <Cartao>
          {erro !== '' && <Mensagem tipo="erro">{erro}</Mensagem>}
          <Campo rotulo="Usuário" value={login} onChangeText={setLogin} autoCapitalize="none"
            autoCorrect={false} autoComplete="username" editable={!carregando} />
          <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry
            autoComplete="current-password" returnKeyType="go" editable={!carregando} onSubmitEditing={() => void confirmar()} />
          <Botao titulo={carregando ? 'Entrando…' : 'Entrar'} desabilitado={carregando} onPress={() => void confirmar()} />
        </Cartao>
      </View>
    </Tela>
  );
}

const estilos = StyleSheet.create({ formulario: { width: '100%', maxWidth: 510 } });
