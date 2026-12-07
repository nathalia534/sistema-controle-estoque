#Requires -Version 5.1

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

$backend = Split-Path -Parent $PSScriptRoot
$arquivoCompose = Join-Path $backend 'compose.test.yml'
$projeto = "estoque-test-$([Guid]::NewGuid().ToString('N'))"
$urlAnterior = [Environment]::GetEnvironmentVariable('TEST_DATABASE_URL', 'Process')
$deveLimpar = $false
$codigoSaida = 1

try {
    $docker = (Get-Command docker.exe -CommandType Application).Source
    $npm = (Get-Command npm.cmd -CommandType Application).Source

    $contexto = (& $docker context show | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or -not $contexto) {
        throw 'O contexto do Docker Desktop deve estar ativo para executar os testes.'
    }

    $endpoint = (& $docker context inspect $contexto --format '{{.Endpoints.docker.Host}}' | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or $endpoint -notmatch '^npipe:////\./pipe/(dockerDesktopLinuxEngine|docker_engine)$') {
        throw 'Selecione um contexto local do Docker Desktop para executar os testes.'
    }

    $sistemaDocker = (& $docker --context $contexto version --format '{{.Server.Os}}' | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) {
        throw 'O Docker Desktop local falhou na consulta ao Engine. Confira a mensagem do Docker.'
    }
    if ($sistemaDocker -ne 'linux') {
        throw 'Inicie o Docker Desktop no modo Linux.'
    }

    $compose = @('--context', $contexto, 'compose', '--project-name', $projeto, '--file', $arquivoCompose)
    $configuracao = (& $docker @compose config --format json | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) {
        throw 'O Docker Compose v2 precisa ler o arquivo compose.test.yml.'
    }
    $variaveisPostgres = ($configuracao | ConvertFrom-Json).services.postgres.environment
    $usuario = [Uri]::EscapeDataString($variaveisPostgres.POSTGRES_USER)
    $senha = [Uri]::EscapeDataString($variaveisPostgres.POSTGRES_PASSWORD)
    $banco = [Uri]::EscapeDataString($variaveisPostgres.POSTGRES_DB)

    Write-Host "Projeto Docker Compose $projeto"
    $deveLimpar = $true
    & $docker @compose up --detach --no-deps --wait --wait-timeout 120 postgres
    if ($LASTEXITCODE -ne 0) {
        throw "O PostgreSQL de testes falhou ao iniciar. Status do Docker $LASTEXITCODE."
    }

    $endereco = (& $docker @compose port postgres 5432 | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or $endereco -notmatch '^127\.0\.0\.1:([1-9][0-9]{0,4})$') {
        throw 'O PostgreSQL de testes deve publicar a porta somente em 127.0.0.1.'
    }
    $porta = [int]$Matches[1]
    if ($porta -gt 65535) {
        throw 'O Docker Compose informou uma porta fora do intervalo permitido.'
    }

    $env:TEST_DATABASE_URL = "postgresql://${usuario}:${senha}@127.0.0.1:${porta}/${banco}?sslmode=disable"

    Push-Location -LiteralPath $backend
    try {
        & $npm run test:coverage
        $codigoSaida = $LASTEXITCODE
        Write-Host "O npm terminou com status $codigoSaida."
    } finally {
        Pop-Location
    }
} catch {
    Write-Warning $_.Exception.Message
} finally {
    try {
        if ($null -eq $urlAnterior) {
            Remove-Item -LiteralPath Env:TEST_DATABASE_URL -ErrorAction SilentlyContinue
        } else {
            [Environment]::SetEnvironmentVariable('TEST_DATABASE_URL', $urlAnterior, 'Process')
        }
    } finally {
        if ($deveLimpar) {
            try {
                & $docker @compose down --volumes
                if ($LASTEXITCODE -ne 0) {
                    throw "O Docker retornou status $LASTEXITCODE."
                }
            } catch {
                Write-Warning "Falha na limpeza do projeto $projeto. $($_.Exception.Message)"
                if ($codigoSaida -eq 0) {
                    $codigoSaida = 1
                }
            }
        }
    }
}

exit $codigoSaida
