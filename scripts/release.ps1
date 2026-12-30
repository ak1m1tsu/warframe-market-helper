[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("release", "dev")]
    [string]$Mode,

    [string]$Version,

    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Fail {
    param([Parameter(Mandatory = $true)][string]$Message)
    [Console]::Error.WriteLine("Error: $Message")
    exit 1
}

function Write-Utf8NoBom {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Content
    )
    $utf8NoBom = [System.Text.UTF8Encoding]::new($false)
    [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

function Replace-OnceOrFail {
    param(
        [Parameter(Mandatory = $true)][string]$Content,
        [Parameter(Mandatory = $true)][string]$Pattern,
        [Parameter(Mandatory = $true)][string]$Replacement,
        [Parameter(Mandatory = $true)][string]$FileLabel
    )
    $regex = [regex]::new($Pattern)
    if (-not $regex.IsMatch($Content)) {
        Fail "Could not locate version field to update in '$FileLabel'."
    }
    return $regex.Replace($Content, $Replacement, 1)
}

$RepoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $RepoRoot
try {
    if ($Mode -eq "release") {
        if ([string]::IsNullOrWhiteSpace($Version) -or $Version -notmatch '^\d+\.\d+\.\d+$') {
            Fail "Invalid -Version '$Version'. Expected strict SemVer X.Y.Z (e.g. 0.2.0)."
        }

        $branch = (& git rev-parse --abbrev-ref HEAD 2>$null)
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace(($branch -join "").Trim())) {
            Fail "Failed to determine current git branch."
        }
        $branch = ($branch -join "").Trim()
        if ($branch -notin @("master", "main")) {
            Fail "Release mode requires branch 'master' or 'main' (current branch: '$branch')."
        }

        $statusLines = @(& git status --porcelain)
        if ($LASTEXITCODE -ne 0) {
            Fail "Failed to inspect git working tree status."
        }
        if ($statusLines.Count -gt 0) {
            if ($DryRun) {
                Write-Host "[DryRun] Working tree has uncommitted changes (would require clean tree in live run)" -ForegroundColor Yellow
            } else {
                Fail "Working tree has uncommitted changes. Commit or stash all changes before releasing."
            }
        }

        $tagName = "v$Version"
        $existingTag = (& git tag -l $tagName)
        if ($LASTEXITCODE -ne 0) {
            Fail "Failed to query git tags."
        }
        if (-not [string]::IsNullOrWhiteSpace(($existingTag -join "").Trim())) {
            Fail "Git tag '$tagName' already exists."
        }

        if ($DryRun) {
            Write-Host "[DryRun] Planned release actions for $tagName on branch '$branch':" -ForegroundColor Cyan
            Write-Host "  1. Update version to '$Version' in:"
            Write-Host "     - package.json"
            Write-Host "     - src-tauri/Cargo.toml ([package] version)"
            Write-Host "     - src-tauri/tauri.conf.json"
            Write-Host "     - src/lib/appInfo.ts (fallbackVersion)"
            Write-Host "  2. Run: cargo check --manifest-path src-tauri/Cargo.toml"
            Write-Host "  3. Commit: chore(release): $tagName"
            Write-Host "  4. Create annotated tag: $tagName (`"Release $tagName`")"
            Write-Host "  5. Manual push reminder: git push origin $branch ; git push origin $tagName"
            exit 0
        }

        $pkgPath = Join-Path $RepoRoot "package.json"
        $cargoPath = Join-Path $RepoRoot "src-tauri/Cargo.toml"
        $tauriConfPath = Join-Path $RepoRoot "src-tauri/tauri.conf.json"
        $appInfoPath = Join-Path $RepoRoot "src/lib/appInfo.ts"

        $pkgRaw = [System.IO.File]::ReadAllText($pkgPath, [System.Text.Encoding]::UTF8)
        $pkgUpdated = Replace-OnceOrFail -Content $pkgRaw `
            -Pattern '(?m)^(\s*"version"\s*:\s*")[^"]+(")' `
            -Replacement "`${1}$Version`${2}" `
            -FileLabel "package.json"

        $cargoRaw = [System.IO.File]::ReadAllText($cargoPath, [System.Text.Encoding]::UTF8)
        $cargoUpdated = Replace-OnceOrFail -Content $cargoRaw `
            -Pattern '(?ms)(\[package\]\r?\n(?:(?!\[)[^\r\n]*\r?\n)*?version\s*=\s*")[^"]+(")' `
            -Replacement "`${1}$Version`${2}" `
            -FileLabel "src-tauri/Cargo.toml"

        $tauriRaw = [System.IO.File]::ReadAllText($tauriConfPath, [System.Text.Encoding]::UTF8)
        $tauriUpdated = Replace-OnceOrFail -Content $tauriRaw `
            -Pattern '(?m)^(\s*"version"\s*:\s*")[^"]+(")' `
            -Replacement "`${1}$Version`${2}" `
            -FileLabel "src-tauri/tauri.conf.json"

        $appInfoRaw = [System.IO.File]::ReadAllText($appInfoPath, [System.Text.Encoding]::UTF8)
        $appInfoUpdated = Replace-OnceOrFail -Content $appInfoRaw `
            -Pattern '(?m)^(\s*fallbackVersion\s*:\s*")[^"]+(")' `
            -Replacement "`${1}$Version`${2}" `
            -FileLabel "src/lib/appInfo.ts"

        Write-Utf8NoBom -Path $pkgPath -Content $pkgUpdated
        Write-Utf8NoBom -Path $cargoPath -Content $cargoUpdated
        Write-Utf8NoBom -Path $tauriConfPath -Content $tauriUpdated
        Write-Utf8NoBom -Path $appInfoPath -Content $appInfoUpdated

        & cargo check --manifest-path src-tauri/Cargo.toml
        if ($LASTEXITCODE -ne 0) {
            Fail "cargo check failed while refreshing src-tauri/Cargo.lock."
        }

        $filesToStage = @(
            "package.json",
            "src-tauri/Cargo.toml",
            "src-tauri/tauri.conf.json",
            "src/lib/appInfo.ts"
        )
        if (Test-Path (Join-Path $RepoRoot "src-tauri/Cargo.lock")) {
            $filesToStage += "src-tauri/Cargo.lock"
        }

        & git add -- @filesToStage
        if ($LASTEXITCODE -ne 0) {
            Fail "Failed to stage updated version files."
        }

        & git commit -m "chore(release): $tagName"
        if ($LASTEXITCODE -ne 0) {
            Fail "Failed to create release commit."
        }

        & git tag -a $tagName -m "Release $tagName"
        if ($LASTEXITCODE -ne 0) {
            Fail "Failed to create annotated git tag '$tagName'."
        }

        Write-Host "Release commit and annotated tag '$tagName' created locally." -ForegroundColor Green
        Write-Host "Push manually when ready:" -ForegroundColor Cyan
        Write-Host "  git push origin $branch"
        Write-Host "  git push origin $tagName"
        exit 0
    }

    if ($Mode -eq "dev") {
        if (-not [string]::IsNullOrWhiteSpace($Version)) {
            Fail "-Version is not used with -Mode dev (base version is read from src-tauri/tauri.conf.json)."
        }

        $branch = (& git rev-parse --abbrev-ref HEAD 2>$null)
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace(($branch -join "").Trim())) {
            Fail "Failed to determine current git branch."
        }
        $branch = ($branch -join "").Trim()
        if ($branch -ne "dev") {
            Fail "Dev tagging requires branch 'dev' (current branch: '$branch')."
        }

        $statusLines = @(& git status --porcelain)
        if ($LASTEXITCODE -ne 0) {
            Fail "Failed to inspect git working tree status."
        }
        if ($statusLines.Count -gt 0) {
            if ($DryRun) {
                Write-Host "[DryRun] Working tree has uncommitted changes (would require clean tree in live run)" -ForegroundColor Yellow
            } else {
                Fail "Working tree has uncommitted changes. Commit or stash all changes before creating a dev tag."
            }
        }

        $tauriConfPath = Join-Path $RepoRoot "src-tauri/tauri.conf.json"
        $baseVersion = ((Get-Content -Raw -Path $tauriConfPath | ConvertFrom-Json).version)
        if ([string]::IsNullOrWhiteSpace($baseVersion)) {
            Fail "Could not read base version from src-tauri/tauri.conf.json."
        }
        $baseVersion = $baseVersion.Trim()

        $shortShaOut = (& git rev-parse --short=7 HEAD 2>$null)
        if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace(($shortShaOut -join "").Trim())) {
            Fail "Failed to resolve short git commit SHA."
        }
        $shortSha = ($shortShaOut -join "").Trim()

        $tagName = "v$baseVersion-$shortSha"
        $existingTag = (& git tag -l $tagName)
        if ($LASTEXITCODE -ne 0) {
            Fail "Failed to query git tags."
        }
        if (-not [string]::IsNullOrWhiteSpace(($existingTag -join "").Trim())) {
            Fail "Git tag '$tagName' already exists."
        }

        if ($DryRun) {
            Write-Host "[DryRun] Planned dev tag action on branch 'dev':" -ForegroundColor Cyan
            Write-Host "  1. Create annotated tag '$tagName' at commit $shortSha (`"Dev build $tagName`")"
            Write-Host "  2. Manual push reminder: git push origin $tagName"
            exit 0
        }

        & git tag -a $tagName -m "Dev build $tagName"
        if ($LASTEXITCODE -ne 0) {
            Fail "Failed to create annotated git tag '$tagName'."
        }

        Write-Host "Annotated dev tag '$tagName' created locally at $shortSha." -ForegroundColor Green
        Write-Host "Push manually when ready:" -ForegroundColor Cyan
        Write-Host "  git push origin $tagName"
        exit 0
    }
} finally {
    Pop-Location
}
