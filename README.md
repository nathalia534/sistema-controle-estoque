# Sistema de Controle de Estoque para Pequenos Comércios

Projeto acadêmico desenvolvido no curso de Análise e Desenvolvimento de Sistemas.

## Objetivo

Desenvolver um sistema simples para auxiliar pequenos comércios no controle de mercadorias, reduzindo dificuldades causadas por anotações manuais e planilhas.

## Funcionalidades previstas

- Cadastro de produtos
- Consulta de quantidades em estoque
- Registro de entradas de mercadorias
- Registro de saídas de mercadorias
- Alertas de estoque baixo

## Tecnologias

- Expo, React Native e TypeScript
- Node.js
- Express
- PostgreSQL

## Demonstração local

Crie um banco PostgreSQL local e exclusivo chamado `estoque_demo`. Em `backend/`, use `.env.example` como referência para o arquivo local `.env`. Aponte `DEMO_DATABASE_URL` e `DATABASE_URL` para esse banco, com uma URL no formato `postgresql://USUARIO:SENHA@127.0.0.1:5432/estoque_demo`. Escolha senhas fictícias de 12 a 128 caracteres em `DEMO_ADMIN_PASSWORD` e `DEMO_FUNCIONARIO_PASSWORD`.

```powershell
cd backend
npm ci
$env:NODE_ENV = 'development'
npm run demo:seed
npm run dev
```

O script aplica a migration quando o banco está vazio e cria os logins `demo_admin` e `demo_funcionario`. Uma repetição preserva contas, saldos e movimentações já registrados. O administrador pode cadastrar produtos e os dois perfis podem consultar e registrar movimentações.

Em outro terminal, partindo da raiz do repositório, use o endereço em `mobile/.env.example` para criar `mobile/.env.local` e inicie o Expo Web.

```powershell
cd mobile
npm ci
npm run web
```

Abra `http://localhost:8081`. Se o Expo usar outra porta ou origem, ajuste `WEB_ORIGIN` no backend. Para Expo Go em celular físico, mantenha os dois dispositivos na mesma rede privada, configure `API_HOST` no backend com o IPv4 privado do computador e use esse mesmo IP em `EXPO_PUBLIC_API_URL` no aplicativo. Inicie o Expo com `npm start` e leia o QR code. Use HTTP na rede privada somente com os dados fictícios da demonstração.

### Capturas do MVP

1. Entre no aplicativo e capture a tela de estoque mostrando os três produtos e o aviso em **Açúcar 1 kg**.
2. Abra **Registrar movimentação**, selecione **Arroz 5 kg**, escolha **Saída**, informe **5** e ative **Modo de alto contraste**. Capture o formulário antes de confirmar.
3. Confirme a saída e capture o resultado mostrando o saldo anterior **20**, o novo saldo **15** e os produtos com estoque baixo. Use um banco de demonstração novo se precisar refazer a sequência com o saldo inicial.

## Situação do projeto

Em desenvolvimento.

## ODS relacionado

ODS 8 — Trabalho Decente e Crescimento Econômico.
