$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$runtimeCommand = Get-Command node -ErrorAction SilentlyContinue
if ($runtimeCommand) {
    $demoRuntime = $runtimeCommand.Source
} else {
    $demoRuntime = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
    if (-not (Test-Path -LiteralPath $demoRuntime)) { throw 'Install Node.js 22.12 or newer, then run npm ci and npm --prefix frontend ci.' }
}
& $demoRuntime (Join-Path $PSScriptRoot 'scripts\demo.js')
exit $LASTEXITCODE
