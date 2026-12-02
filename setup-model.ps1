$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$target = New-Item -ItemType Directory -Path '.realkyc/model' -Force

function Get-VerifiedFile {
    param([string]$Url, [string]$Destination, [string]$Expected)
    if ((Test-Path -LiteralPath $Destination) -and (Get-FileHash -LiteralPath $Destination).Hash -eq $Expected) {
        return
    }
    $partial = "$Destination.part"
    curl.exe -fLsS --retry 2 $Url -o $partial
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath $partial).Hash -ne $Expected) {
        throw "Download failed or the SHA-256 checksum did not match for $Destination."
    }
    Move-Item -LiteralPath $partial -Destination $Destination -Force
}

$model = Join-Path $target 'qwen2.5-0.5b-instruct-q4_k_m.gguf'
$archive = Join-Path $target 'llama-b12855-bin-win-cpu-x64.zip'
Get-VerifiedFile 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf' $model '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db'
Get-VerifiedFile 'https://github.com/ggml-org/llama.cpp/releases/download/b12855/llama-b12855-bin-win-cpu-x64.zip' $archive '1779f4a2536035a2e0e83d8c405705dc335e656962da28ad0e2696563c4d9959'
$runtime = Join-Path $target 'llama'
if (-not (Test-Path -LiteralPath (Join-Path $runtime 'llama-server.exe'))) {
    Expand-Archive -LiteralPath $archive -DestinationPath $runtime -Force
}
Write-Host 'Local model ready. Run .\start.ps1.'
