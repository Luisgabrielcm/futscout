param([switch]$SelfTest, [switch]$Preflight)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
$root = Split-Path -Parent $PSScriptRoot

function Save-LocalKey([string]$target, [Security.SecureString]$secret) {
    $pointer = [IntPtr]::Zero
    $plainKey = $null
    try {
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
        $plainKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        if ($plainKey -notmatch '^[A-Za-z0-9_-]{1,4096}$') { throw 'INVALID_KEY_INPUT' }
        $old = if ([IO.File]::Exists($target)) { [IO.File]::ReadAllText($target) } else { '' }
        if ($old -match '(?m)^\s*(?:export\s+)?API_FOOTBALL_KEY\s*=\s*["''][^\r\n]*$') {
            # This setup writes one-line API tokens. Refuse ambiguous multiline old values.
            $lines = $old -split '\r?\n'
            foreach ($line in $lines) {
                if ($line -match '^\s*(?:export\s+)?API_FOOTBALL_KEY\s*=\s*(["''])' -and $line.TrimEnd() -notmatch '["'']$') { throw 'AMBIGUOUS_EXISTING_KEY' }
            }
        }
        $remaining = [regex]::Replace($old, '(?m)^[ \t]*(?:export[ \t]+)?API_FOOTBALL_KEY[ \t]*=[^\r\n]*(?:\r?\n|$)', '')
        $prefix = if ($remaining.Length -gt 0 -and -not $remaining.EndsWith("`n")) { $remaining + "`r`n" } else { $remaining }
        [IO.File]::WriteAllText($target, $prefix + 'API_FOOTBALL_KEY="' + $plainKey + '"' + "`r`n", (New-Object Text.UTF8Encoding($false)))
        $stored = [IO.File]::ReadAllText($target)
        if (-not [regex]::IsMatch($stored, '(?m)^API_FOOTBALL_KEY="[A-Za-z0-9_-]+"\r?$')) { throw 'VARIABLE_NOT_PRESENT' }
    } finally {
        if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
        $plainKey = $null
        $old = $null
        $stored = $null
    }
}

try {
    if ($SelfTest) {
        $temp = [IO.Path]::GetTempFileName()
        $fixture = ConvertTo-SecureString 'LOCAL_TEST_VALUE_NOT_A_CREDENTIAL' -AsPlainText -Force
        try {
            [IO.File]::WriteAllText($temp, "OTHER_VARIABLE=preserved`r`nAPI_FOOTBALL_KEY=old_fixture`r`n")
            Save-LocalKey $temp $fixture
            $content = [IO.File]::ReadAllText($temp)
            if (-not $content.Contains('OTHER_VARIABLE=preserved') -or ([regex]::Matches($content, '(?m)^API_FOOTBALL_KEY=')).Count -ne 1) { throw 'SELF_TEST_FAILED' }
            Write-Host 'SELF_TEST_OK'
        } finally { $fixture.Dispose(); [IO.File]::Delete($temp) }
        exit 0
    }
    & git -C $root check-ignore --quiet -- .env.local
    if ($LASTEXITCODE -ne 0) { throw 'ENV_FILE_NOT_IGNORED' }
    $tracked = & git -C $root ls-files -- .env.local
    if ($tracked) { throw 'ENV_FILE_TRACKED' }
    $target = Join-Path $root '.env.local'
    if (Test-Path -LiteralPath $target) {
        if ((Get-Item -LiteralPath $target -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'ENV_FILE_LINK_NOT_ALLOWED' }
    }
    if ($Preflight) { Write-Host 'LOCAL_ENV_IGNORED_AND_UNTRACKED'; exit 0 }
    Write-Host 'FutScout: configuracao LOCAL da API-Football. Nenhuma chamada a API sera feita.'
    $secret = Read-Host 'Digite ou cole a chave e pressione Enter (entrada oculta)' -AsSecureString
    try { Save-LocalKey $target $secret } finally { $secret.Dispose() }
    Write-Host 'API_FOOTBALL_KEY_PRESENT'
    Read-Host 'Concluido. Pressione Enter para fechar' | Out-Null
} catch {
    Write-Host 'CONFIGURATION_FAILED' -ForegroundColor Red
    if (-not $SelfTest) { Read-Host 'Pressione Enter para fechar' | Out-Null }
    exit 1
}
