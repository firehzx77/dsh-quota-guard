# 额度哨兵：检查各引擎的额度/登录状态，输出 state/quota.json
param([switch]$Json)
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'net-env.ps1') -Quiet

$rows = @()

# --- agy ---
$agyRaw = & agy usage 2>&1
foreach ($line in $agyRaw) {
    $parts = $line -split ([char]9)
    if ($parts.Count -ge 4 -and $parts[2] -match '(\d+)%') {
        $rows += [pscustomobject]@{ engine='agy'; group=$parts[0].Trim(); window=$parts[1].Trim(); remaining=[int]$Matches[1]; resetAt=$parts[3].Trim(); status='ok'; note='' }
    }
}
if (-not ($rows | Where-Object engine -eq 'agy')) { $rows += [pscustomobject]@{ engine='agy'; group='-'; window='-'; remaining=$null; resetAt=''; status='unknown'; note='无 agy CLI 或未登录' } }

# --- grok ---
$grokRaw = & grok usage 2>&1
$grokStatus = if ($grokRaw -match 'can.t show|inside grok') { 'interactive-only' } elseif ($grokRaw -match 'Error') { 'error' } else { 'ok' }
$rows += [pscustomobject]@{ engine='grok'; group='plan'; window='usage'; remaining=$null; resetAt=''; status=$grokStatus; note=$(if ($grokStatus -eq 'interactive-only') { '需在 grok 交互界面输入 /usage' } else { '' }) }

# --- cursor ---
$cursorLogs = Get-ChildItem (Join-Path $root 'runs') -Recurse -Filter *.log -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 12
$cursorHit = $cursorLogs | Select-String -Pattern 'not included in your weekly usage|quota exceeded' -List | Select-Object -First 1
$cursorStatus = if ($cursorHit) { 'model-excluded' } else { 'unknown' }
$rows += [pscustomobject]@{ engine='cursor'; group='kimi-k3'; window='weekly'; remaining=$null; resetAt=''; status=$cursorStatus; note='Kimi K3 不含在周额度；Composer 2.5 可用' }

# --- codex ---
$codexAuth = Test-Path (Join-Path $env:USERPROFILE '.codex\auth.json')
$codexStatus = if ($codexAuth) { 'logged-in' } else { 'no-auth' }
$rows += [pscustomobject]@{ engine='codex'; group='chatgpt'; window='auth'; remaining=$null; resetAt=''; status=$codexStatus; note='CLI 无 usage 接口，仅确认登录' }

# --- dsh ---
$rows += [pscustomobject]@{ engine='dsh'; group='deepseek'; window='session'; remaining=$null; resetAt=''; status='ok'; note='本地会话，无外部额度' }

$payload = [pscustomobject]@{ checkedAt=(Get-Date).ToString('o'); rows=$rows }
$out = Join-Path $root 'state\quota.json'
$payload | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $out -Encoding UTF8

if ($Json) { $payload | ConvertTo-Json -Depth 5; exit 0 }

Write-Host ''
Write-Host ('  额度哨兵 · ' + (Get-Date -Format 'MM-dd HH:mm')) -ForegroundColor Cyan
$rows | Format-Table -AutoSize | Out-String -Width 160 | Write-Host
$alerts = @()
foreach ($r in $rows) {
    if ($r.remaining -ne $null -and $r.remaining -le 15) { $alerts += ('{0} {1} {2} 仅剩 {3}%（重置 {4}）' -f $r.engine,$r.group,$r.window,$r.remaining,$r.resetAt) }
    if ($r.status -eq 'quota-dead') { $alerts += ('{0} 周额度已用尽，派车会直接失败' -f $r.engine) }
}
if ($alerts.Count) { Write-Host '⚠ 预警：' -ForegroundColor Yellow; $alerts | ForEach-Object { Write-Host ('  - ' + $_) -ForegroundColor Yellow } }
else { Write-Host '✓ 未发现额度预警' -ForegroundColor Green }
Write-Host ('  已写入：' + $out) -ForegroundColor DarkGray