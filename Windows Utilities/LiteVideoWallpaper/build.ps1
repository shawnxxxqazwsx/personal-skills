$ErrorActionPreference = 'Stop'
$dir = $PSScriptRoot
$csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
    throw "Built-in .NET Framework 4.x C# compiler not found: $csc"
}

$distDir = Join-Path $dir "dist"
New-Item -ItemType Directory -Path $distDir -Force | Out-Null
$out = Join-Path $distDir "LiteVideoWallpaper.exe"
$iconArgs = @()
if (Test-Path (Join-Path $dir "app.ico")) {
    $iconArgs = @("/win32icon:$dir\app.ico")
}

& $csc /nologo /platform:x64 /target:winexe /optimize+ `
    /win32manifest:"$dir\app.manifest" `
    @iconArgs `
    /out:"$out" `
    /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll `
    "$dir\Program.cs" "$dir\DirectDxvaPlayer.cs" "$dir\SettingsForm.cs" "$dir\VideoBaker.cs"

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$sha256 = (Get-FileHash -Path $out -Algorithm SHA256).Hash.ToLowerInvariant()
$shaFile = Join-Path $distDir "LiteVideoWallpaper.exe.sha256"
Set-Content -Path $shaFile -Value "$sha256  LiteVideoWallpaper.exe" -Encoding Ascii

Write-Output "Built: $out ($([Math]::Round((Get-Item $out).Length / 1KB, 1)) KB)"
Write-Output "SHA-256: $sha256 ($shaFile)"
