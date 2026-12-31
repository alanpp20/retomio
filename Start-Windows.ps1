$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Get-Command node -ErrorAction SilentlyContinue)) { throw 'Instale o Node.js 24 LTS.' }
if (!(Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Instale e abra o Docker Desktop.' }
if (!(Test-Path .env)) {
  Copy-Item .env.example .env
  Write-Host 'Arquivo .env criado. Configure ADMIN_EMAIL, ADMIN_PASSWORD e o banco, depois execute novamente.'
  notepad .env
  exit 0
}
npm ci
if ($LASTEXITCODE -ne 0) { throw 'npm ci falhou.' }
npm run db:generate
if ($LASTEXITCODE -ne 0) { throw 'Prisma generate falhou.' }
docker compose up -d --wait
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose falhou.' }
npm run db:migrate
if ($LASTEXITCODE -ne 0) { throw 'Migração falhou.' }
npm run db:seed
if ($LASTEXITCODE -ne 0) { throw 'Seed falhou.' }
Write-Host 'Abra http://localhost:3000'
npm run dev -- --hostname 127.0.0.1
