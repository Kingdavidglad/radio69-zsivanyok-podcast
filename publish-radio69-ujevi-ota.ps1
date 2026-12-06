$ErrorActionPreference = 'Stop'

function Stop-WithMessage([string]$Message) {
    Write-Host "`nHIBA: $Message" -ForegroundColor Red
    exit 1
}

# Always resolve paths from the project folder containing this script.
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

$AppJsonPath = Join-Path $ProjectRoot 'app.json'
$EasJsonPath = Join-Path $ProjectRoot 'eas.json'
$SourcePath = Join-Path $ProjectRoot 'src\components\animated-icon.tsx'
$SeasonPath = Join-Path $ProjectRoot 'src\lib\seasonal-splash.ts'

foreach ($Item in @(
    @{ Path = $AppJsonPath; Message = 'app.json is missing. Run this from the radio69-app project.' },
    @{ Path = $EasJsonPath; Message = 'eas.json is missing.' },
    @{ Path = $SourcePath; Message = 'src\components\animated-icon.tsx is missing.' },
    @{ Path = $SeasonPath; Message = 'src\lib\seasonal-splash.ts is missing.' }
)) {
    if (-not (Test-Path -LiteralPath $Item.Path)) { Stop-WithMessage $Item.Message }
}

try {
    $App = Get-Content -LiteralPath $AppJsonPath -Raw | ConvertFrom-Json
    $Eas = Get-Content -LiteralPath $EasJsonPath -Raw | ConvertFrom-Json
} catch {
    Stop-WithMessage 'app.json or eas.json is not valid JSON.'
}

if ($App.expo.version -ne '1.0.5') {
    Stop-WithMessage "Application version is not 1.0.5. Current: $($App.expo.version)."
}
if ($App.expo.runtimeVersion -ne '1.0.5') {
    Stop-WithMessage "Runtime version is not 1.0.5. Current: $($App.expo.runtimeVersion)."
}
if ($Eas.build.production.channel -ne 'production') {
    Stop-WithMessage 'The production build channel in eas.json is not production.'
}

$Utf8 = New-Object System.Text.UTF8Encoding($false)
$Source = [System.IO.File]::ReadAllText($SourcePath, $Utf8)
$Season = [System.IO.File]::ReadAllText($SeasonPath, $Utf8)

# Support both component names used by the RAdio69 source variants.
if ($Source -notmatch 'NewYearFireworkBurst|FireworkBurst') {
    Stop-WithMessage 'The new-year firework burst component was not found in animated-icon.tsx.'
}
if ($Source -notmatch 'NewYearFireworks') {
    Stop-WithMessage 'The NewYearFireworks layer was not found in animated-icon.tsx.'
}
if ($Source -notmatch 'FIREWORK_BURSTS') {
    Stop-WithMessage 'The FIREWORK_BURSTS configuration was not found in animated-icon.tsx.'
}
if ($Source -notmatch 'BOLDOG\s+\u00DAJ\s+\u00C9VET!') {
    Stop-WithMessage 'The BOLDOG UJ EVET greeting was not found in animated-icon.tsx.'
}
if ($Source -notmatch 'getNewYearSplashDay') {
    Stop-WithMessage 'The getNewYearSplashDay date function is not used in animated-icon.tsx.'
}
if ($Season -notmatch 'month\s*===\s*11\s*&&\s*day\s*===\s*31') {
    Stop-WithMessage 'The December 31 date condition is missing from seasonal-splash.ts.'
}
if ($Season -notmatch 'month\s*===\s*0\s*&&\s*day\s*===\s*1') {
    Stop-WithMessage 'The January 1 date condition is missing from seasonal-splash.ts.'
}

Write-Host 'Local project checks passed: app 1.0.5, runtime 1.0.5, new-year splash source found.' -ForegroundColor Green
Write-Host "`n1/3 - Checking EAS production environment..." -ForegroundColor Cyan
$EnvOutput = & npx.cmd eas-cli env:list --environment production 2>&1
if ($LASTEXITCODE -ne 0) {
    Stop-WithMessage 'Could not read EAS production environment. Check Expo login.'
}
$EnvText = $EnvOutput | Out-String
foreach ($Name in @('EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY')) {
    if ($EnvText -notmatch [regex]::Escape($Name)) {
        Stop-WithMessage "Missing EAS production variable: $Name. Nothing was published."
    }
}
Write-Host 'Required Supabase variable names found. Values are not displayed.' -ForegroundColor Green

Write-Host "`n2/3 - Running Android export check..." -ForegroundColor Cyan
& npx.cmd expo export --platform android
if ($LASTEXITCODE -ne 0) {
    Stop-WithMessage 'Android export check failed. No OTA update was published.'
}

Write-Host "`n3/3 - All static checks passed." -ForegroundColor Green
Write-Host 'Target: Radio69 1.0.5 / runtime 1.0.5 / Android production OTA.' -ForegroundColor Cyan
Write-Host 'Note: export validates bundling; it does not replace a real-device launch test.' -ForegroundColor Yellow
$Answer = Read-Host 'Publish this production OTA update now? Type exactly IGEN'
if ($Answer -cne 'IGEN') {
    Write-Host 'Not published. No production update was sent.' -ForegroundColor Yellow
    exit 0
}

& npx.cmd eas-cli update --channel production --message 'Radio69 1.0.5 - szilveszteri es ujevi tuzijatek' --environment production --platform android
if ($LASTEXITCODE -ne 0) {
    Stop-WithMessage 'OTA publish failed. Send the complete error output.'
}
Write-Host "`nOTA publish command completed. Check the EAS dashboard and test on the phone." -ForegroundColor Green
