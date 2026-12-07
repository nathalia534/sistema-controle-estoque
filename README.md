# Sistema de Controle de Estoque para Pequenos Comércios

Projeto acadêmico desenvolvido no curso de Análise e Desenvolvimento de Sistemas.

## Objetivo

Desenvolver um sistema simples para auxiliar pequenos comércios no controle de mercadorias, reduzindo dificuldades causadas por anotações manuais e planilhas.

## Funcionalidades do MVP

- Login e logout com os perfis ADMIN e FUNCIONARIO
- Cadastro de produtos reservado ao administrador
- Consulta de saldos, pesquisa por nome ou código e filtro de estoque baixo
- Registro de entradas e saídas com bloqueio por saldo insuficiente
- Comprovante da movimentação com o saldo anterior e atualizado
- Alto contraste com preferência mantida após recarregar a página

## Tecnologias

- Angular 21 e TypeScript no frontend
- Node.js 22 e Express no backend
- PostgreSQL 16 no Docker

## Demonstração local

Use Node.js 22.17.0 e Docker Desktop com contêineres Linux. Em `backend/`, use `.env.example` como referência para seu `.env` local. Defina `NODE_ENV=development`, `API_HOST=127.0.0.1`, `PORT=3000` e `WEB_ORIGIN=http://localhost:4200`. Se já houver um `.env`, ajuste a origem mantendo as credenciais que você utiliza no PostgreSQL.

Para preparar uma demonstração nova, escolha uma senha exclusiva para `POSTGRES_PASSWORD` e use o mesmo valor em `PGPASSWORD`. Configure `PGHOST=127.0.0.1`, `PGPORT=5432`, `PGDATABASE=estoque_demo` e `PGUSER=postgres`. Aponte `DEMO_DATABASE_URL` e `DATABASE_URL` para `postgresql://postgres:SENHA@127.0.0.1:5432/estoque_demo`, codificando caracteres reservados da senha para uso na URL. Escolha senhas fictícias de 12 a 128 caracteres em `DEMO_ADMIN_PASSWORD` e `DEMO_FUNCIONARIO_PASSWORD`.

```powershell
Set-Location .\backend
npm.cmd ci
docker compose --env-file .env -f compose.demo.yml up -d --no-recreate --wait postgres
npm.cmd run demo:seed
npm.cmd run dev
```

O Compose publica o PostgreSQL em `127.0.0.1:5432` e guarda os dados no volume `estoque-demo_postgres-data`. O script aplica a migration quando o banco está vazio e cria os logins `demo_admin` e `demo_funcionario`. Em um ambiente já preparado, pule o comando `demo:seed` e use as contas existentes. A API fica disponível em `http://127.0.0.1:3000`.

Em outro terminal PowerShell, partindo da raiz do repositório, inicie o Angular.

```powershell
Set-Location .\frontend
npm.cmd ci
npm.cmd start
```

Abra `http://localhost:4200` e use uma das contas configuradas. A origem do navegador deve corresponder exatamente a `WEB_ORIGIN`. Durante o uso, mantenha a aba aberta para preservar a sessão em memória. Após recarregar, entre novamente com sua conta. A preferência de contraste é restaurada pelo navegador.

Para encerrar, pressione `Ctrl+C` nos terminais da API e do Angular. Em `backend/`, execute `docker compose --env-file .env -f compose.demo.yml stop postgres` para parar o banco preservando o contêiner e o volume.

### Capturas do MVP

1. Entre no aplicativo e capture a tela de estoque mostrando os três produtos e o aviso em **Açúcar 1 kg**.
2. Abra **Registrar movimentação**, selecione **Arroz 5 kg**, escolha **Saída**, informe **5** e confirme. Capture o resultado com o saldo anterior **20** e o novo saldo **15**.
3. Ative **Alto contraste** e capture o resultado ou volte ao estoque para mostrar a listagem com os dados atualizados. Use um banco de demonstração novo se precisar refazer a sequência com o saldo inicial.

## Validações

No diretório do Angular, execute `npm.cmd run typecheck`, `npm.cmd test` e `npm.cmd run build`. No backend, execute `npm.cmd run check` e `npm.cmd run build`. A partir de `backend/`, o comando `powershell -NoProfile -File .\scripts\test-coverage-docker.ps1` executa os testes do backend com cobertura em um PostgreSQL descartável.

O CI só aprova a verificação **Validações obrigatórias do MVP** quando os jobs do backend e do Angular passam. Para bloquear merges na branch principal quando o CI falhar, torne essa verificação obrigatória nas regras de proteção da branch no GitHub.

## Publicação na Hostinger

Em produção, o Express entrega o Angular compilado e a API em `/api` no mesmo domínio. O Angular usa essa URL relativa e o Express serve `index.html` ao atualizar uma rota interna. O processo de produção usa o PostgreSQL externo e a porta fornecida pela hospedagem.

### Configuração do aplicativo no hPanel

Use estas opções ao preparar o novo aplicativo na Hostinger Premium. A fonte prevista é a cópia privada do repositório oficial `nathalia534/sistema-controle-estoque` na conta `abnersoliveira`.

| Campo | Valor |
| --- | --- |
| Root directory | `./`, a raiz que contém `backend/` e `frontend/` |
| Framework preset | Express |
| Runtime e Build Node version | Node.js 22.x, a partir de 22.12 |
| Package manager | npm |
| Build command | `npm run build` |
| Entry file | `server.cjs`, na raiz |
| Output directory | Deixe o padrão do preset Express quando o campo estiver disponível. O Angular em `frontend/dist/estoque-frontend/browser/` é servido pelo Express. |
| Domínio previsto | `gentle-skyblue-sheep-19.hostingersite.com` |

O build instala os dois projetos pelos respectivos lockfiles e compila o Angular e o backend. Para reproduzi-lo, execute na raiz `npm ci` e `npm run build`. Com as variáveis abaixo, `npm start` executa `server.cjs`. Esse arquivo faz parte do código-fonte e carrega `backend/dist/server.js` após o build. Se o hPanel identificar o projeto como **Other**, selecione Express manualmente. Se o painel exigir uma pasta de saída isolada que exclua os dois projetos, confirme o formato de empacotamento antes de publicar. [Instalação de aplicativos Node.js na Hostinger](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) · [Monorepos na Hostinger](https://www.hostinger.com/support/how-to-deploy-monorepos-with-npm-yarn-or-pnpm-on-hostinger/)

| Variável | Configuração |
| --- | --- |
| `NODE_ENV` | `production` |
| `WEB_ORIGIN` | `https://gentle-skyblue-sheep-19.hostingersite.com`, enquanto esse for o domínio, sem barra final |
| `DATABASE_URL` | URL privada do PostgreSQL externo, com banco e usuário definidos. Use o nome DNS do provedor e `sslmode=verify-full`. Codifique caracteres reservados na senha. |
| `DATABASE_CA_PEM` | Opcional. Certificado CA em PEM fornecido pelo provedor, com quebras de linha reais, caso ele use uma CA privada. |
| `PORT` | Valor injetado pela hospedagem. Em teste local, defina uma porta livre. |
| `API_HOST` | Opcional. O padrão de produção é `0.0.0.0`. Use `127.0.0.1` em teste local. |
| `TRUST_PROXY_ONE_HOP` | Opcional. Habilite com `true` somente após confirmar que todas as requisições chegam por um único proxy confiável, que controla o cabeçalho de IP e impede acesso direto ao processo. |

O PostgreSQL externo usa TLS com verificação de certificado e nome do servidor. Use o painel de ambiente para os segredos. A borda da Hostinger termina o HTTPS. Confirme o certificado e o redirecionamento de HTTP para HTTPS antes de testar as contas. [TLS no node-postgres](https://node-postgres.com/features/ssl) · [HTTPS na Hostinger](https://www.hostinger.com/support/1583201-how-to-enable-or-disable-https-for-your-website-at-hostinger/) · [Express atrás de proxies](https://expressjs.com/en/guide/behind-proxies/)

### Inicialização do PostgreSQL externo

1. No banco dedicado, aplique [a migration inicial](backend/db/migrations/001_criar_tabelas_estoque.sql) uma vez, no schema `public`, pelo editor SQL do provedor. Ela cria `usuarios`, `produtos`, `movimentacoes_estoque` e seus índices em uma transação. Preserve os bancos de demonstração e de testes locais para seus respectivos usos.
2. Configure a conexão de execução com uma conta dedicada ao aplicativo. Ela precisa de leitura de usuários, leitura e gravação dos produtos e inserção de movimentações. O bloqueio `FOR SHARE` sobre usuários requer também permissão de `UPDATE` em pelo menos uma coluna dessa tabela. Se usar uma conta separada para provisionamento, reserve a ela a inserção de usuários.
3. Na raiz do repositório, após o build, use PowerShell 7 para cadastrar uma conta com nome funcional, login privado e senha exclusiva. Repita com `FUNCIONARIO` se precisar desse perfil. A senha é lida por um prompt oculto e armazenada como hash Argon2id. A operação preserva contas já cadastradas.

```powershell
$env:DATABASE_URL = Read-Host -MaskInput 'URL privada de provisionamento do PostgreSQL'
$env:ESTOQUE_USUARIO_NOME = Read-Host 'Nome funcional da conta'
$env:ESTOQUE_USUARIO_LOGIN = Read-Host 'Login'
$env:ESTOQUE_USUARIO_PERFIL = 'ADMIN'
Read-Host -MaskInput 'Senha exclusiva de pelo menos 16 caracteres' | node .\backend\dist\criar-usuario.js
Remove-Item Env:DATABASE_URL
```

Se o provedor exigir uma CA privada, defina `DATABASE_CA_PEM` também nesse terminal. A aplicação carrega as contas já cadastradas. Para a hospedagem, mantenha as contas de demonstração e o script `demo:seed` reservados ao ambiente local.

### Verificações após a publicação

1. Confirme HTTPS e valide `GET /api/health`, que deve devolver `200` quando o processo responde, e `GET /api/health/ready`, que executa `SELECT 1` e devolve `503` se a conexão falhar. Use o primeiro para disponibilidade do processo e o segundo para monitorar a dependência do banco. Readiness confirma conectividade. O login e a consulta verificam as tabelas da migration.
2. Abra `/login` diretamente e atualize a página após entrar nas rotas internas. A sessão fica em memória no navegador e a atualização pode pedir novo login. A preferência de alto contraste deve persistir.
3. Com dados sintéticos autorizados, confira cadastro com ADMIN, acesso restrito com FUNCIONARIO, pesquisa, entrada e saída, saldo insuficiente e logout.
4. Confirme nos logs da hospedagem que a porta de execução foi injetada, que o proxy entrega o host público e que a limitação de login identifica cada cliente como esperado. Ela aplica 10 tentativas por minuto por IP. Sem confiança no proxy, clientes atrás dele podem compartilhar o mesmo limite. As sessões e o contador de tentativas ficam em memória por processo e reiniciam a cada nova execução do Node.

## Situação do projeto

MVP Angular disponível para demonstração local.

## ODS relacionado

ODS 8 — Trabalho Decente e Crescimento Econômico.
