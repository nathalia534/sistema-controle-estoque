import type { PropsWithChildren } from 'react';
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type TextProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useEstoque } from './contexto';

const padrao = {
  fundo: '#F4F3EA', superficie: '#FFFFFF', texto: '#14261F', secundario: '#43574D',
  borda: '#A6B5AA', primaria: '#174C38', sobrePrimaria: '#FFFFFF',
  alertaFundo: '#FFF4CC', alertaTexto: '#594000', erroFundo: '#FEEBE7', erroTexto: '#842416',
  sucessoFundo: '#E3F3E8', sucessoTexto: '#1D5130',
};
const contraste = {
  fundo: '#000000', superficie: '#141414', texto: '#FFFFFF', secundario: '#FFFFFF',
  borda: '#FFFFFF', primaria: '#FFEB00', sobrePrimaria: '#000000',
  alertaFundo: '#171717', alertaTexto: '#FFEB00', erroFundo: '#171717', erroTexto: '#FFFFFF',
  sucessoFundo: '#171717', sucessoTexto: '#FFEB00',
};

export function usePaleta() {
  return useEstoque().altoContraste ? contraste : padrao;
}

interface TelaProps extends PropsWithChildren {
  titulo: string;
  subtitulo?: string;
}

export function Tela({ titulo, subtitulo, children }: TelaProps) {
  const cores = usePaleta();
  const { usuario, sair, altoContraste, definirAltoContraste } = useEstoque();

  return (
    <SafeAreaView style={[estilos.pagina, { backgroundColor: cores.fundo }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={estilos.rolagem}>
        <View style={estilos.coluna}>
          <View style={[estilos.barra, { borderColor: cores.borda }]}>
            <View style={estilos.marca}>
              <View accessible={false} style={[estilos.marcaIcone, { backgroundColor: cores.primaria }]}>
                <Text aria-hidden style={[estilos.marcaLetra, { color: cores.sobrePrimaria }]}>CE</Text>
              </View>
              <Texto tipo="forte" style={estilos.marcaTexto}>Sistema de Controle de Estoque</Texto>
            </View>
            <View style={estilos.acoesBarra}>
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel="Modo de alto contraste"
                accessibilityState={{ checked: altoContraste }}
                aria-checked={altoContraste}
                onPress={() => definirAltoContraste(!altoContraste)}
                onKeyDown={Platform.OS === 'web' ? (evento) => {
                  if (evento.nativeEvent.key !== ' ') return;
                  evento.preventDefault();
                  if (!evento.nativeEvent.repeat) definirAltoContraste(!altoContraste);
                } : undefined}
                style={estilos.contraste}>
                <Texto style={estilos.rotuloContraste}>Modo de alto contraste</Texto>
                <View pointerEvents="none" style={[estilos.chaveContraste, {
                  alignItems: altoContraste ? 'flex-end' : 'flex-start',
                  backgroundColor: altoContraste ? cores.primaria : '#64796D',
                }]}>
                  <View style={[estilos.indicadorContraste, { backgroundColor: altoContraste ? '#000000' : '#FFFFFF' }]} />
                </View>
              </Pressable>
              {usuario && <Botao titulo="Sair" variante="secundario" onPress={() => void sair()} />}
            </View>
          </View>
          <View style={estilos.cabecalho}>
            <Texto tipo="titulo" accessibilityRole="header">{titulo}</Texto>
            {subtitulo && <Texto tipo="muted">{subtitulo}</Texto>}
          </View>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Texto({ tipo = 'normal', style, ...props }: TextProps & {
  tipo?: 'normal' | 'muted' | 'forte' | 'titulo';
}) {
  const cores = usePaleta();
  return (
    <Text {...props} style={[
      estilos.texto,
      { color: tipo === 'muted' ? cores.secundario : cores.texto },
      tipo === 'forte' && estilos.forte,
      tipo === 'titulo' && estilos.titulo,
      style,
    ]} />
  );
}

interface BotaoProps {
  titulo: string;
  onPress(): void;
  desabilitado?: boolean;
  variante?: 'primario' | 'secundario';
  selecionado?: boolean;
}

export function Botao({ titulo, onPress, desabilitado, variante = 'primario', selecionado }: BotaoProps) {
  const cores = usePaleta();
  const preenchido = variante === 'primario' || selecionado === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: desabilitado, selected: selecionado }}
      disabled={desabilitado}
      onPress={onPress}
      style={({ pressed }) => [estilos.botao, {
        backgroundColor: preenchido ? cores.primaria : cores.superficie,
        borderColor: preenchido ? cores.primaria : cores.borda,
        opacity: desabilitado ? 0.6 : pressed ? 0.8 : 1,
      }]}>
      <Text style={[estilos.textoBotao, { color: preenchido ? cores.sobrePrimaria : cores.texto }]}>
        {selecionado ? `✓ ${titulo}` : titulo}
      </Text>
    </Pressable>
  );
}

export function Campo({ rotulo, style, ...props }: TextInputProps & { rotulo: string }) {
  const cores = usePaleta();
  return (
    <View style={estilos.campoGrupo}>
      <Texto tipo="forte">{rotulo}</Texto>
      <TextInput
        accessibilityLabel={rotulo}
        placeholderTextColor={cores.secundario}
        selectionColor={cores.primaria}
        {...props}
        style={[estilos.campo, {
          color: cores.texto, backgroundColor: cores.superficie, borderColor: cores.borda,
        }, style]}
      />
    </View>
  );
}

export function Cartao({ children }: PropsWithChildren) {
  const cores = usePaleta();
  return <View style={[estilos.cartao, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>{children}</View>;
}

const rotulosMensagem = { erro: '× Erro', aviso: '! Atenção', sucesso: '✓ Sucesso', info: 'ℹ Informação' };

export function Mensagem({ tipo, children }: { tipo: keyof typeof rotulosMensagem; children: string }) {
  const cores = usePaleta();
  const variacao = {
    erro: [cores.erroFundo, cores.erroTexto], aviso: [cores.alertaFundo, cores.alertaTexto],
    sucesso: [cores.sucessoFundo, cores.sucessoTexto], info: [cores.superficie, cores.texto],
  }[tipo];
  const [fundo, texto] = variacao;
  return (
    <View style={[estilos.mensagem, { backgroundColor: fundo, borderColor: texto }]}
      accessibilityRole={tipo === 'erro' ? 'alert' : undefined}
      accessibilityLiveRegion={tipo === 'erro' ? 'assertive' : 'polite'}>
      <Texto tipo="forte" style={{ color: texto }}>{rotulosMensagem[tipo]}</Texto>
      <Texto style={{ color: texto }}>{children}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  pagina: { flex: 1 },
  rolagem: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 36 },
  coluna: { width: '100%', maxWidth: 900, gap: 20 },
  barra: {
    paddingVertical: 16, borderBottomWidth: 1, flexDirection: 'row', flexWrap: 'wrap',
    alignItems: 'center', justifyContent: 'space-between', gap: 12,
  },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  marcaIcone: { borderRadius: 9, width: 42, height: 42, justifyContent: 'center', alignItems: 'center' },
  marcaLetra: { fontSize: 14, fontWeight: '800' },
  marcaTexto: { flexShrink: 1 },
  acoesBarra: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  contraste: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chaveContraste: { width: 44, height: 26, borderRadius: 13, paddingHorizontal: 4, justifyContent: 'center' },
  indicadorContraste: { width: 18, height: 18, borderRadius: 9 },
  rotuloContraste: { fontSize: 14 },
  cabecalho: { gap: 5, paddingTop: 4 },
  texto: { fontSize: 16, lineHeight: 23 },
  forte: { fontWeight: '700' },
  titulo: { fontSize: 34, lineHeight: 41, fontWeight: '800' },
  botao: {
    minHeight: 48, borderRadius: 8, borderWidth: 1, paddingVertical: 10,
    paddingHorizontal: 17, justifyContent: 'center', alignItems: 'center',
  },
  textoBotao: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  campoGrupo: { gap: 6 },
  campo: { minHeight: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  cartao: { padding: 16, borderWidth: 1, borderRadius: 14, gap: 12 },
  mensagem: { padding: 12, borderWidth: 1, borderRadius: 8, gap: 3 },
});
