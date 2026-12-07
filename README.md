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

## Situação do projeto

MVP Angular disponível para demonstração local.

## ODS relacionado

ODS 8 — Trabalho Decente e Crescimento Econômico.
