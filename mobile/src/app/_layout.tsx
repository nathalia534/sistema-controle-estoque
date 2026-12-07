import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ProvedorEstoque, useEstoque } from '@/estoque/contexto';
import { usePaleta } from '@/estoque/ui';

function NavegacaoEstoque() {
  const { usuario, altoContraste } = useEstoque();
  const cores = usePaleta();

  return (
    <>
      <StatusBar style={altoContraste ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }}>
        <Stack.Protected guard={usuario === null}>
          <Stack.Screen name="login" options={{ title: 'Entrar' }} />
        </Stack.Protected>
        <Stack.Protected guard={usuario !== null}>
          <Stack.Screen name="index" options={{ title: 'Controle de estoque' }} />
          <Stack.Screen name="movimentacao" options={{ title: 'Registrar movimentação' }} />
          <Stack.Screen name="resultado" options={{ title: 'Resultado da movimentação' }} />
          <Stack.Screen name="explore" />
          <Stack.Protected guard={usuario?.perfil === 'ADMIN'}>
            <Stack.Screen name="cadastro" options={{ title: 'Cadastrar produto' }} />
          </Stack.Protected>
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function LayoutEstoque() {
  return (
    <ProvedorEstoque>
      <NavegacaoEstoque />
    </ProvedorEstoque>
  );
}
