param([switch]$PolicyOnly)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:PYTHONDONTWRITEBYTECODE = '1'
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'

function Run {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with code $LASTEXITCODE" }
}

if (-not (Test-Path -LiteralPath $python)) {
    Run 'python' @('-m','venv','.venv')
}
$hash = (Get-FileHash -LiteralPath 'backend/requirements.txt').Hash
$marker = '.venv/realkyc-requirements.sha256'
if (-not (Test-Path -LiteralPath $marker) -or (Get-Content -LiteralPath $marker -Raw).Trim() -ne $hash) {
    Run $python @('-m','pip','install','-r','backend/requirements.txt')
    Set-Content -LiteralPath $marker -Value $hash -Encoding ascii
}
if (-not (Test-Path -LiteralPath '.realkyc/identity-models/face-landmarker.task')) {
    Run $python @('setup_identity_models.py','--camera-only')
}
if (-not (Test-Path -LiteralPath 'frontend/node_modules/.bin/vite.cmd') -or
    -not (Test-Path -LiteralPath 'frontend/node_modules/@clerk/react/package.json') -or
    -not (Test-Path -LiteralPath 'frontend/node_modules/@clerk/ui/package.json')) {
    Run 'npm.cmd' @('--prefix','frontend','ci')
}
Run 'npm.cmd' @('--prefix','frontend','run','build')

$modelDir = Join-Path $PSScriptRoot '.realkyc\model'
$weights = Join-Path $modelDir 'qwen2.5-0.5b-instruct-q4_k_m.gguf'
$server = Join-Path $modelDir 'llama\llama-server.exe'
$localModel = $null
$previousPolicyOnly = $env:REALKYC_POLICY_ONLY
try {
    if ($PolicyOnly) {
        $env:REALKYC_POLICY_ONLY = '1'
        Write-Host 'Using local policy rules for audit review.'
    } elseif ((Test-Path -LiteralPath $weights) -and (Test-Path -LiteralPath $server)) {
        $listener = Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
        if (-not $listener) {
            $env:REALKYC_SLM_KEY = [Guid]::NewGuid().ToString('N') + [Guid]::NewGuid().ToString('N')
            $env:LLAMA_API_KEY = $env:REALKYC_SLM_KEY
            $modelArgs = @('--host','127.0.0.1','--port','8081','--model',('"' + $weights + '"'),
                '--alias','qwen2.5-0.5b-instruct','--no-ui','--ctx-size','1024',
                '--n-gpu-layers','0','--parallel','1','--threads','4')
            $localModel = Start-Process -FilePath $server -ArgumentList $modelArgs -PassThru -WindowStyle Hidden
        }
    } else {
        Write-Host 'Optional SLM setup on Windows x64: .\setup-model.ps1'
    }
    Write-Host 'Open RealKYC at http://127.0.0.1:8000'
    Run $python @('backend/main.py')
} finally {
    $env:REALKYC_POLICY_ONLY = $previousPolicyOnly
    if ($localModel -and -not $localModel.HasExited) {
        Stop-Process -Id $localModel.Id
    }
}
