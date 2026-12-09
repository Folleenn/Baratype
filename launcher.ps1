# BARATYPE launcher
# Первый запуск: выбор браузера. Дальше: открывает игру в выбранном браузере.
param(
  [switch]$Setup,
  [switch]$List,
  [switch]$SelfTest,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $MyInvocation.MyCommand.Definition
$game = Join-Path $root 'index.html'
$conf = Join-Path $root 'launcher.conf'
$logFile = Join-Path $root 'launcher.log'

if (-not (Test-Path $game)) {
  [Windows.Forms.MessageBox]::Show("Не найден index.html рядом с лаунчером:`n$game", 'BARATYPE') | Out-Null
  exit 1
}

function Get-Browsers {
  $map = [ordered]@{
    'chrome.exe'  = 'Google Chrome'
    'msedge.exe'  = 'Microsoft Edge'
    'firefox.exe' = 'Mozilla Firefox'
    'brave.exe'   = 'Brave'
    'opera.exe'   = 'Opera'
    'vivaldi.exe' = 'Vivaldi'
  }
  $regRoots = @(
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths',
    'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths',
    'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths'
  )

  $found = @()
  foreach ($exe in $map.Keys) {
    foreach ($regRoot in $regRoots) {
      $keyPath = Join-Path $regRoot $exe
      if (-not (Test-Path $keyPath)) { continue }
      $value = (Get-Item $keyPath).GetValue('')
      if (-not $value) { continue }
      $value = $value.Trim('"')
      if (Test-Path $value) {
        $found += [pscustomobject]@{ Name = $map[$exe]; Path = $value }
        break
      }
    }
  }

  $extra = @(
    [pscustomobject]@{ Name = 'Google Chrome'; Path = "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe" },
    [pscustomobject]@{ Name = 'Google Chrome'; Path = "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe" },
    [pscustomobject]@{ Name = 'Google Chrome'; Path = "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe" },
    [pscustomobject]@{ Name = 'Microsoft Edge'; Path = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" },
    [pscustomobject]@{ Name = 'Microsoft Edge'; Path = "${env:ProgramFiles}\Microsoft\Edge\Application\msedge.exe" },
    [pscustomobject]@{ Name = 'Mozilla Firefox'; Path = "$env:ProgramFiles\Mozilla Firefox\firefox.exe" },
    [pscustomobject]@{ Name = 'Brave'; Path = "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe" },
    [pscustomobject]@{ Name = 'Opera'; Path = "$env:LOCALAPPDATA\Programs\Opera\opera.exe" },
    [pscustomobject]@{ Name = 'Vivaldi'; Path = "$env:LOCALAPPDATA\Vivaldi\Application\vivaldi.exe" },
    [pscustomobject]@{ Name = 'Яндекс Браузер'; Path = "$env:LOCALAPPDATA\Yandex\YandexBrowser\Application\browser.exe" },
    [pscustomobject]@{ Name = 'Яндекс Браузер'; Path = "${env:ProgramFiles}\Yandex\YandexBrowser\Application\browser.exe" }
  )

  foreach ($item in $extra) {
    if (Test-Path $item.Path) { $found += $item }
  }

  $seen = @{}
  $result = @()
  foreach ($browser in $found) {
    $key = $browser.Path.ToLower()
    if ($seen.ContainsKey($key)) { continue }
    $seen[$key] = $true
    $result += $browser
  }
  return $result
}

function Get-GameUrl {
  return ([System.Uri](Resolve-Path $game).Path).AbsoluteUri
}

function Start-Game($browserPath) {
  $url = Get-GameUrl
  if ($DryRun) {
    "dry-run: $url -> $browserPath"
    return
  }
  if ($browserPath -and $browserPath -ne 'system') {
    Start-Process -FilePath $browserPath -ArgumentList "`"$url`""
  } else {
    Start-Process -FilePath $game
  }
}

function Read-Choice {
  if (-not (Test-Path $conf)) { return $null }
  try {
    return Get-Content $conf -Raw | ConvertFrom-Json
  } catch {
    return $null
  }
}

function Save-Choice($choice) {
  $choice | ConvertTo-Json -Compress | Set-Content -Path $conf -Encoding UTF8
}

function Show-Error($message) {
  try {
    [Windows.Forms.MessageBox]::Show($message, 'BARATYPE', 'OK', 'Error') | Out-Null
  } catch {
    Set-Content -Path $logFile -Value $message -Encoding UTF8
  }
}

function New-BrowserForm($browsers, $preselect) {
  $form = New-Object Windows.Forms.Form
  $form.Text = 'BARATYPE'
  $form.ClientSize = New-Object Drawing.Size(520, 380)
  $form.StartPosition = 'CenterScreen'
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.FormBorderStyle = 'FixedSingle'
  $form.BackColor = [Drawing.Color]::FromArgb(2, 10, 6)
  $form.ForeColor = [Drawing.Color]::FromArgb(55, 255, 139)
  try {
    $form.Font = New-Object Drawing.Font('Consolas', 11)
  } catch {
    $form.Font = New-Object Drawing.Font('Segoe UI', 11)
  }

  $title = New-Object Windows.Forms.Label
  $title.Text = 'L A S T T Y P E'
  $title.Font = New-Object Drawing.Font('Consolas', 20, [Drawing.FontStyle]::Bold)
  $title.AutoSize = $true
  $title.Location = New-Object Drawing.Point(24, 18)
  $form.Controls.Add($title)

  $hint = New-Object Windows.Forms.Label
  $hint.Text = 'Один раз выберите браузер. Дальше игра открывается сразу.'
  $hint.AutoSize = $true
  $hint.Location = New-Object Drawing.Point(26, 68)
  $hint.ForeColor = [Drawing.Color]::FromArgb(120, 200, 160)
  $form.Controls.Add($hint)

  $list = New-Object Windows.Forms.ListBox
  $list.Location = New-Object Drawing.Point(26, 100)
  $list.Size = New-Object Drawing.Size(468, 190)
  $list.BackColor = [Drawing.Color]::FromArgb(3, 18, 10)
  $list.ForeColor = [Drawing.Color]::FromArgb(184, 255, 208)
  $list.BorderStyle = 'FixedSingle'
  $list.IntegralHeight = $false
  $list.Font = New-Object Drawing.Font('Consolas', 12)
  $form.Controls.Add($list)

  $options = @()
  foreach ($browser in $browsers) {
    $options += $browser
    [void]$list.Items.Add($browser.Name)
  }
  $options += [pscustomobject]@{ Name = 'Системный браузер по умолчанию'; Path = 'system' }
  [void]$list.Items.Add('Системный браузер по умолчанию')

  $list.SelectedIndex = 0
  if ($preselect) {
    for ($i = 0; $i -lt $options.Count; $i++) {
      if ($options[$i].Path -eq $preselect) {
        $list.SelectedIndex = $i
        break
      }
    }
  }

  $pathLabel = New-Object Windows.Forms.Label
  $pathLabel.AutoSize = $false
  $pathLabel.Location = New-Object Drawing.Point(26, 296)
  $pathLabel.Size = New-Object Drawing.Size(468, 18)
  $pathLabel.ForeColor = [Drawing.Color]::FromArgb(90, 150, 120)
  $pathLabel.Text = ''
  $form.Controls.Add($pathLabel)

  $updatePath = {
    $index = $list.SelectedIndex
    if ($index -ge 0 -and $options[$index].Path -ne 'system') {
      $pathLabel.Text = $options[$index].Path
    } else {
      $pathLabel.Text = 'Браузер по умолчанию из системы'
    }
  }
  $list.Add_SelectedIndexChanged($updatePath)
  & $updatePath

  $button = New-Object Windows.Forms.Button
  $button.Text = 'ЗАПУСТИТЬ ИГРУ'
  $button.Location = New-Object Drawing.Point(26, 322)
  $button.Size = New-Object Drawing.Size(468, 40)
  $button.FlatStyle = 'Flat'
  $button.FlatAppearance.BorderColor = [Drawing.Color]::FromArgb(55, 255, 139)
  $button.BackColor = [Drawing.Color]::FromArgb(8, 32, 20)
  $button.ForeColor = [Drawing.Color]::FromArgb(55, 255, 139)
  $button.Font = New-Object Drawing.Font('Consolas', 13, [Drawing.FontStyle]::Bold)
  $button.Cursor = 'Hand'
  $form.Controls.Add($button)

  $script:selected = $null
  $button.Add_Click({
    $index = $list.SelectedIndex
    if ($index -lt 0) { return }
    $script:selected = $options[$index]
    $form.Close()
  })
  $form.AcceptButton = $button

  return @{ Form = $form; List = $list; Options = $options; Button = $button }
}

try {
  if ($List) {
    Get-Browsers | ForEach-Object { "{0}`t{1}" -f $_.Name, $_.Path }
    exit 0
  }

  $choice = Read-Choice

  if (-not $Setup -and -not $SelfTest -and $choice) {
    if ($choice.path -eq 'system') {
      Start-Game $null
      exit 0
    }
    if ($choice.path -and (Test-Path $choice.path)) {
      Start-Game $choice.path
      exit 0
    }
  }

  $browsers = Get-Browsers
  $preselect = if ($choice) { $choice.path } else { $null }
  $ui = New-BrowserForm $browsers $preselect

  if ($SelfTest) {
    $timer = New-Object Windows.Forms.Timer
    $timer.Interval = 900
    $timer.Add_Tick({
      $timer.Stop()
      $ui.Form.Close()
    })
    $timer.Start()
  }

  [Windows.Forms.Application]::Run($ui.Form)

  if ($SelfTest) {
    'selftest-ok'
    exit 0
  }

  if ($script:selected) {
    Save-Choice $script:selected
    Start-Game $script:selected.Path
  }
  exit 0
} catch {
  Show-Error ("Не удалось запустить игру.`n`n" + $_.Exception.Message)
  exit 1
}
