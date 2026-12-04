$ErrorActionPreference = 'Stop'
$appDir  = $PSScriptRoot
$exePath = Join-Path $appDir "LiteVideoWallpaper.exe"
$icoPath = Join-Path $appDir "app.ico"

if (-not (Test-Path $exePath)) {
    Write-Output "LiteVideoWallpaper.exe not found; building first..."
    & (Join-Path $appDir "build.ps1")
}

# 1. Start Menu shortcut
$startMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$lnkPath = Join-Path $startMenuDir "LiteVideoWallpaper.lnk"
$wsh = New-Object -ComObject WScript.Shell
$sc = $wsh.CreateShortcut($lnkPath)
$sc.TargetPath = $exePath
$sc.WorkingDirectory = $appDir
if (Test-Path $icoPath) { $sc.IconLocation = "$icoPath,0" }
$sc.Description = "LiteVideoWallpaper 轻量动态壁纸播放器"
$sc.Save()

# 2. HKCU App Paths (Win+R -> LiteVideoWallpaper)
$appPathKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\LiteVideoWallpaper.exe"
New-Item -Path $appPathKey -Force | Out-Null
Set-ItemProperty -Path $appPathKey -Name "(default)" -Value $exePath
Set-ItemProperty -Path $appPathKey -Name "Path" -Value $appDir

# 3. HKCU Installed Apps entry
$uninstKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\LiteVideoWallpaper"
New-Item -Path $uninstKey -Force | Out-Null
Set-ItemProperty -Path $uninstKey -Name "DisplayName" -Value "LiteVideoWallpaper"
Set-ItemProperty -Path $uninstKey -Name "DisplayVersion" -Value "1.0.0"
Set-ItemProperty -Path $uninstKey -Name "Publisher" -Value "Local Custom Build"
if (Test-Path $icoPath) { Set-ItemProperty -Path $uninstKey -Name "DisplayIcon" -Value $icoPath }
Set-ItemProperty -Path $uninstKey -Name "InstallLocation" -Value $appDir
Set-ItemProperty -Path $uninstKey -Name "NoModify" -Type DWord -Value 1
Set-ItemProperty -Path $uninstKey -Name "NoRepair" -Type DWord -Value 1

Write-Output "Registered in Start Menu: $lnkPath"
