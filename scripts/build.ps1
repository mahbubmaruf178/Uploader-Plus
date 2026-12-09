# Build script for Uploader Plus (Windows Native Desktop + Linux Headless Multi-Arch)
# Supported architectures: amd64 (x64), arm64, 386 (x86 32-bit)
param(
    [ValidateSet("windows", "linux", "all")]
    [string]$Target = "all",
    [ValidateSet("all", "amd64", "x64", "arm64", "386", "x86")]
    [string]$Arch = "all",
    [string]$Version = "1.0.0-beta",
    [switch]$SkipFrontend
)

$ErrorActionPreference = "Stop"

if (-not $SkipFrontend) {
    Write-Host "[Frontend] Building SolidJS + Tailwind CSS v4 bundle -> assets/dist..." -ForegroundColor Cyan
    if (-not (Test-Path "node_modules")) {
        npm ci
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

New-Item -ItemType Directory -Force -Path "dist" | Out-Null
$ldflags = "-s -w -X uploaderplus/internal/version.Current=$Version -X uploaderplus/internal/cli.Version=$Version"
$winLdflags = "$ldflags -H=windowsgui"

switch ($Arch) {
    "all"   { $archList = @("amd64", "arm64", "386") }
    "x64"   { $archList = @("amd64") }
    "x86"   { $archList = @("386") }
    default { $archList = @($Arch) }
}

$archLabels = @{
    "amd64" = "x64 / 64-bit Intel & AMD"
    "arm64" = "ARM64"
    "386"   = "x86 / 32-bit"
}

if ($Target -eq "windows" -or $Target -eq "all") {
    Write-Host "[Windows] Building Wails v3 Native Desktop Apps ($($archList -join ', '))..." -ForegroundColor Cyan

    # Generate Windows COFF icon resources (.syso) for each target architecture
    Remove-Item Env:GOOS -ErrorAction SilentlyContinue
    Remove-Item Env:GOARCH -ErrorAction SilentlyContinue
    Remove-Item Env:CGO_ENABLED -ErrorAction SilentlyContinue
    foreach ($a in $archList) {
        $icoArg = @()
        if ($a -eq "amd64") {
            $icoArg = @("-ico", "dist/uploaderplus.ico")
        }
        go run ./scripts/genicon -arch $a -out "rsrc_windows_$a.syso" @icoArg
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }

    $env:GOOS = "windows"
    $env:CGO_ENABLED = "0"
    foreach ($a in $archList) {
        $env:GOARCH = $a
        $outPath = "dist/uploaderplus-windows-$a.exe"
        Write-Host "  -> Building $outPath ($($archLabels[$a]))..." -ForegroundColor Gray
        go build -trimpath -ldflags "$winLdflags" -o "$outPath" .
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        if ($a -eq "amd64") {
            try {
                Copy-Item "$outPath" "uploaderplus.exe" -Force -ErrorAction Stop
            } catch {
                Write-Host "  [WARN] Could not overwrite root uploaderplus.exe (currently running). Updated $outPath instead." -ForegroundColor Yellow
            }
        }
        Write-Host "  -> Built $outPath (with embedded logo icon)" -ForegroundColor Green
    }
}

if ($Target -eq "linux" -or $Target -eq "all") {
    Write-Host "[Linux] Cross-compiling Headless/Server binaries ($($archList -join ', '))..." -ForegroundColor Cyan
    $env:GOOS = "linux"
    $env:CGO_ENABLED = "0"
    foreach ($a in $archList) {
        $env:GOARCH = $a
        $outPath = "dist/uploaderplus-linux-$a"
        Write-Host "  -> Building $outPath ($($archLabels[$a]))..." -ForegroundColor Gray
        go build -trimpath -tags headless -ldflags "$ldflags" -o "$outPath" .
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        Write-Host "  -> Built $outPath (pure Go, zero CGO; auto-runs server mode)" -ForegroundColor Green
    }
    Write-Host "  Tip: For a Linux native WebView desktop build, run ./scripts/build-linux.sh desktop on a Linux machine with GTK3 + WebKit2GTK." -ForegroundColor Yellow
}

Remove-Item Env:GOOS -ErrorAction SilentlyContinue
Remove-Item Env:GOARCH -ErrorAction SilentlyContinue
Remove-Item Env:CGO_ENABLED -ErrorAction SilentlyContinue
Write-Host "Done." -ForegroundColor Green
