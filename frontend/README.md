# Frontend do Sistema de Controle de Estoque

Aplicação Angular 21 validada no Node.js 22.17.0. O frontend usa a API Express do projeto para autenticação, cadastro, consulta e movimentação de estoque. O tema de alto contraste é restaurado ao recarregar o navegador.

## Desenvolvimento

Suba a API em `http://127.0.0.1:3000` conforme o README principal. No PowerShell, a partir da raiz do repositório, execute os comandos abaixo e abra [http://localhost:4200](http://localhost:4200).

```powershell
Set-Location .\frontend
npm.cmd ci
npm.cmd start
```

## Android por USB

Use a porta definida em `PORT` no `backend/.env` e a porta web correspondente a `WEB_ORIGIN`. Na configuração local com API em `3802` e origem `http://localhost:8085`, inicie a API com `npm.cmd run dev` em `backend/`. Use o PostgreSQL e as contas já configuradas.

No diretório `frontend/`, com a porta 8085 livre, execute:

```powershell
node .\node_modules\@angular\cli\bin\ng.js serve --host 127.0.0.1 --port 8085 --define "ESTOQUE_API_BASE_URL='http://127.0.0.1:3802/api'"
```

No Windows, confira se `adb devices` lista o celular como `device` e encaminhe as duas portas pelo USB.

```powershell
adb devices -l
adb reverse tcp:8085 tcp:8085
adb reverse tcp:3802 tcp:3802
adb reverse --list
```

Abra `http://localhost:8085` no Chrome do celular ou do computador. Use `localhost` na página para corresponder à origem autorizada pela API. Se houver mais de um dispositivo, acrescente `-s SERIAL` antes de `reverse`. O parâmetro `--define` seleciona o endereço da API para essa execução do Angular.

## Validações

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

O build de produção gera os arquivos em `dist/estoque-frontend/browser/`.

## Organização

- `src/app/core/` reúne a autenticação, a comunicação com a API e a preferência de tema.
- `src/app/features/auth/` contém o login.
- `src/app/features/stock/` reúne consulta, cadastro, movimentação e resultado.
- `src/app/shared/` reúne componentes de uso comum, como o controle de alto contraste.
- `src/app/app.routes.ts` define as rotas.
- `src/styles.css` concentra a paleta, os controles e os estilos globais de foco.
