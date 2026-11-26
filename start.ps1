Write-Host "🚀 Starting RealKYC – Real-Time Video KYC Engine" -ForegroundColor Cyan
Write-Host ""

# Start backend
Write-Host "▶ Starting FastAPI backend on http://localhost:8000 ..." -ForegroundColor Green
$backend = Start-Process -FilePath "python" -ArgumentList "main.py" `
    -WorkingDirectory "$PSScriptRoot\backend" -PassThru -WindowStyle Minimized

Start-Sleep -Seconds 3

# Start frontend
Write-Host "▶ Starting React frontend on http://localhost:5173 ..." -ForegroundColor Blue
$frontend = Start-Process -FilePath "npm" -ArgumentList "run dev" `
    -WorkingDirectory "$PSScriptRoot\frontend" -PassThru -WindowStyle Minimized

Start-Sleep -Seconds 4

Write-Host ""
Write-Host "✅ RealKYC is running!" -ForegroundColor Green
Write-Host "   Frontend : http://localhost:5173" -ForegroundColor White
Write-Host "   API Docs : http://localhost:8000/api/docs" -ForegroundColor White
Write-Host ""
Write-Host "Press Ctrl+C or close this window to stop." -ForegroundColor Gray

# Open browser
Start-Process "http://localhost:5173"

# Wait
Wait-Process -Id $backend.Id, $frontend.Id
