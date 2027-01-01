# Выпуск новой версии: .\release.ps1 1.1.0 "Что изменилось" "Ещё пункт"
# Меняет номер версии во всех местах, обновляет список файлов для работы без сети,
# делает коммит, ставит тег и отправляет на GitHub.
# Сайт обновится сам за 1-2 минуты, установщик для Windows соберёт GitHub Actions за 5-10 минут.
param(
  [Parameter(Mandatory = $true)][string]$Version,
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Notes
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Версия должна быть вида 1.2.3" }
if (git tag -l "v$Version") { throw "Версия $Version уже выпускалась, возьмите номер больше" }
$utf8 = New-Object Text.UTF8Encoding $false
function Edit-Text($rel, $pattern, $replacement, $count = -1) {
  $path = Join-Path $PSScriptRoot $rel
  $t = [IO.File]::ReadAllText($path)
  $n = ([regex]$pattern).Replace($t, $replacement, $count)
  [IO.File]::WriteAllText($path, $n, $utf8)
}
Edit-Text 'js/update.js' "const APP_VERSION = '[^']*';" "const APP_VERSION = '$Version';"
Edit-Text 'sw.js' "const VERSION = '[^']*';" "const VERSION = '$Version';"
# ?v=0.6.2, ?v=ed3 и подобные заменяются на номер версии, чтобы браузер взял свежие файлы
Edit-Text 'index.html' '\?v=[\w.\-]+' "?v=$Version"
Edit-Text 'desktop/package.json' '"version": "[^"]*"' "`"version`": `"$Version`"" 1

# список файлов, которые сайт держит у себя для работы без интернета.
# Виртуальный стол, бестиарий, магические предметы и редактор мобов сюда не входят: они тяжёлые,
# приходят при первом открытии и остаются в браузере после него
$lazy = 'js/vtt/*', 'css/vtt.css', 'js/bestiary.js', 'css/bestiary.css', 'data/bestiary.js', 'data/mon-icons.js',
  'js/magic.js', 'css/magic.css', 'data/magic.js', 'js/mobparse.js', 'js/mobedit.js', 'css/mobedit.css'
$files = @('./', 'index.html', 'manifest.webmanifest')
foreach ($d in 'css', 'js', 'data', 'fonts', 'icons', 'img') {
  if (Test-Path $d) {
    Get-ChildItem $d -Recurse -File | Where-Object { $_.Name -notlike '.*' } | ForEach-Object {
      $files += $_.FullName.Substring($PSScriptRoot.Length + 1).Replace('\', '/')
    }
  }
}
$files = $files | Where-Object { $f = $_; -not ($lazy | Where-Object { $f -like $_ }) }
$list = ($files | ForEach-Object { "'$_'" }) -join ', '
Edit-Text 'sw.js' 'const ASSETS = \[[^\]]*\];' "const ASSETS = [$list];"

if (-not $Notes) { $Notes = @("Исправления и улучшения") }
$info = [ordered]@{ version = $Version; date = (Get-Date -Format 'yyyy-MM-dd'); notes = @($Notes) }
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'version.json'), ($info | ConvertTo-Json -Depth 3), $utf8)

git add -A
git commit -m "Версия $Version" -m ($Notes -join "`n")
git tag "v$Version"
git push -u origin HEAD
git push origin "v$Version"
Write-Host "Готово: версия $Version отправлена." -ForegroundColor Green
Write-Host "Сайт обновится через 1-2 минуты, программа для ПК соберётся на GitHub примерно за 5-10 минут." -ForegroundColor Green
