# Start localtunnel, capture URL, then start server with correct BASE_URL
Write-Host "Starting tunnel..."

$ltJob = Start-Job -ScriptBlock {
    Set-Location "W:\claude\JAR\Status Colors"
    npx localtunnel --port 3000 2>&1
}

# Wait for URL to appear
$tunnelUrl = $null
$timeout = 30
$elapsed = 0
while (-not $tunnelUrl -and $elapsed -lt $timeout) {
    Start-Sleep 1
    $elapsed++
    $output = Receive-Job $ltJob
    if ($output -match 'https://[a-z0-9\-]+\.loca\.lt') {
        $tunnelUrl = $Matches[0]
    }
}

if (-not $tunnelUrl) {
    Write-Host "ERROR: Could not get tunnel URL" -ForegroundColor Red
    Stop-Job $ltJob
    exit 1
}

Write-Host "Tunnel URL: $tunnelUrl" -ForegroundColor Green

# Kill any existing server
Get-Process node -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -like "*server.js*"
} | Stop-Process -Force

Start-Sleep 1

# Start server with tunnel URL
Write-Host "Starting server with BASE_URL=$tunnelUrl"
$env:BASE_URL = $tunnelUrl
$serverJob = Start-Job -ScriptBlock {
    param($url)
    $env:BASE_URL = $url
    Set-Location "W:\claude\JAR\Status Colors"
    node server.js 2>&1
} -ArgumentList $tunnelUrl

Start-Sleep 2
$serverOutput = Receive-Job $serverJob
Write-Host $serverOutput

Write-Host ""
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "Server running at: $tunnelUrl" -ForegroundColor Cyan
Write-Host "Descriptor: $tunnelUrl/atlassian-connect.json" -ForegroundColor Cyan
Write-Host "Install on Jira Cloud via UPM with this URL ^" -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press Ctrl+C to stop"

try {
    while ($true) {
        $ltOut = Receive-Job $ltJob
        $srvOut = Receive-Job $serverJob
        if ($ltOut) { Write-Host "[tunnel] $ltOut" }
        if ($srvOut) { Write-Host "[server] $srvOut" }
        Start-Sleep 2
    }
} finally {
    Stop-Job $ltJob, $serverJob -ErrorAction SilentlyContinue
    Remove-Job $ltJob, $serverJob -ErrorAction SilentlyContinue
    Write-Host "Stopped."
}
