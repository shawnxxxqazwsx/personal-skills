$ErrorActionPreference = 'Stop'
$appDir  = $PSScriptRoot
$distDir = Join-Path $appDir "dist"
$exePath = Join-Path $distDir "LiteVideoWallpaper.exe"
$icoPath = Join-Path $appDir "app.ico"

if (-not (Test-Path $exePath)) {
    Write-Output "dist\LiteVideoWallpaper.exe not found; building first..."
    & (Join-Path $appDir "build.ps1")
}

if (-not (Test-Path $exePath)) {
    throw "Built executable not found at $exePath"
}

# 1. Start Menu shortcut
$startMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$lnkPath = Join-Path $startMenuDir "LiteVideoWallpaper.lnk"
$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($lnkPath)
$sc.TargetPath = $exePath
$sc.WorkingDirectory = $distDir
if (Test-Path $icoPath) { $sc.IconLocation = "$icoPath,0" }
$sc.Description = "LiteVideoWallpaper 轻量动态壁纸播放器"
$sc.Save()

# 2. HKCU App Paths (Win+R -> LiteVideoWallpaper)
$appPathKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\LiteVideoWallpaper.exe"
New-Item -Path $appPathKey -Force | Out-Null
Set-ItemProperty -Path $appPathKey -Name "(default)" -Value $exePath
Set-ItemProperty -Path $appPathKey -Name "Path" -Value $distDir

# 3. HKCU Installed Apps entry
$uninstKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\LiteVideoWallpaper"
New-Item -Path $uninstKey -Force | Out-Null
Set-ItemProperty -Path $uninstKey -Name "DisplayName" -Value "LiteVideoWallpaper"
Set-ItemProperty -Path $uninstKey -Name "DisplayVersion" -Value "1.0.0"
Set-ItemProperty -Path $uninstKey -Name "Publisher" -Value "Local Custom Build"
if (Test-Path $icoPath) { Set-ItemProperty -Path $uninstKey -Name "DisplayIcon" -Value $icoPath }
Set-ItemProperty -Path $uninstKey -Name "InstallLocation" -Value $distDir
Set-ItemProperty -Path $uninstKey -Name "NoModify" -Type DWord -Value 1
Set-ItemProperty -Path $uninstKey -Name "NoRepair" -Type DWord -Value 1

Write-Output "Registered in Start Menu: $lnkPath"
