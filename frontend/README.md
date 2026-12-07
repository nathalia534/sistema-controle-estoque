# Frontend do Sistema de Controle de Estoque

Aplicação Angular 21 validada no Node.js 22.17.0. O frontend usa a API Express do projeto para autenticação, cadastro, consulta e movimentação de estoque. O tema de alto contraste é restaurado ao recarregar o navegador.

## Desenvolvimento

Suba a API em `http://127.0.0.1:3000` conforme o README principal. No PowerShell, a partir da raiz do repositório, execute os comandos abaixo e abra [http://localhost:4200](http://localhost:4200).

```powershell
Set-Location .\frontend
npm.cmd ci
npm.cmd start
```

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
