# Run from a clone of the development branch. All previews bind to loopback.
[CmdletBinding()]
param(
    [ValidateSet('Status','Setup','CheckDb','RestoreOriginals','RestorePublicReview','RefreshRecentFilings','RefreshRevisions','RefreshFormReview','RefreshBioGuide','RefreshGovernanceGuide','RefreshStatutoryRules','RefreshKrxRules','RefreshRuleSearch','Pages','Intake')]
    [string]$Action = 'Status',
    [switch]$Sync,
    [string]$Through,
    [ValidateRange(1024,65535)]
    [int]$Port = 4175
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$devBranch = 'codex/task-00-cloud-foundation'
$targetPath = '.local/task01/approved-target.json'
$configPath = '.local/task01/intake-preview-env.json'
$python = Join-Path $root '.venv/Scripts/python.exe'
$savedEnvironment = @{}

function Invoke-DevCommand {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program exited with code $LASTEXITCODE."
    }
}

function Import-DevelopmentConnection {
    if (-not (Test-Path -LiteralPath $targetPath -PathType Leaf) -or
        -not (Test-Path -LiteralPath $configPath -PathType Leaf)) {
        throw 'Development connection files are missing. See HOME_PC_HANDOFF.md.'
    }

    $target = Get-Content -Raw -Encoding utf8 -LiteralPath $targetPath | ConvertFrom-Json
    $config = Get-Content -Raw -Encoding utf8 -LiteralPath $configPath | ConvertFrom-Json
    if ($target.approved -isnot [bool] -or -not $target.approved -or
        $target.purpose -ne 'kdp-development' -or $target.project_ref -cnotmatch '^[a-z0-9]{20}$' -or
        $config.APP_ENV -ne 'development' -or $config.CENTRAL_STORE_MODE -ne 'supabase' -or
        $config.SUPABASE_DEV_PROJECT_REF -cne $target.project_ref -or
        $config.SUPABASE_DEV_URL -cne "https://$($target.project_ref).supabase.co" -or
        $config.SUPABASE_DEV_WORKSPACE_ID -cne $target.workspace_id -or
        $config.SUPABASE_DEV_PUBLISHABLE_KEY -notmatch '^sb_publishable_[A-Za-z0-9_-]+$') {
        throw 'Connection does not match the approved development project or its publishable key.'
    }

    $names = @(
        'APP_ENV', 'CENTRAL_STORE_MODE', 'SUPABASE_DEV_PROJECT_REF', 'SUPABASE_DEV_URL',
        'SUPABASE_DEV_WORKSPACE_ID', 'SUPABASE_DEV_PUBLISHABLE_KEY', 'SUPABASE_DEV_STORAGE_BUCKET',
        'KDP_SIGNIN_CKD_ID', 'KDP_SIGNIN_CKD_EMAIL', 'KDP_SIGNIN_CKDHD_ID', 'KDP_SIGNIN_CKDHD_EMAIL',
        'KDP_SIGNIN_KBP_ID', 'KDP_SIGNIN_KBP_EMAIL'
    )
    foreach ($name in $names) {
        $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
        $setting = $config.PSObject.Properties[$name]
        if ($setting -and -not [string]::IsNullOrWhiteSpace([string]$setting.Value)) {
            [Environment]::SetEnvironmentVariable($name, [string]$setting.Value, 'Process')
        } else {
            Remove-Item -LiteralPath "Env:$name" -ErrorAction SilentlyContinue
        }
    }
}

function Initialize-LocalPublicSearch {
    Invoke-DevCommand $python @('-m','pip','install','-r','requirements-review.txt')
    try {
        Invoke-DevCommand node @('scripts/merger-rag/check-install.mjs')
    } catch {
        try {
            Invoke-DevCommand npm.cmd @('ci','--prefix','scripts/merger-rag')
        } catch {
            throw "Could not install the local search dependencies. If a preview in this checkout holds the native modules open, stop it and retry. $($_.Exception.Message)"
        }
        Invoke-DevCommand node @('scripts/merger-rag/check-install.mjs')
    }
    $modelSetup = @"
import {openEmbedder} from './scripts/merger-rag/local-retrieval.mjs';
const cache = '.local/merger-rag/models';
let model;
try {
  model = await openEmbedder(cache, {offline: true});
} catch {
  model = await openEmbedder(cache);
}
await model.dispose();
"@
    Invoke-DevCommand node @('--input-type=module','-e',$modelSetup)
}

function Refresh-FormReviewIndex {
    $formCache = '.local/form-revision-review/official'
    $formSnapshot = '.local/form-revision-review/snapshot.json'
    $formCorpus = '.local/form-rule-search/corpus.json'
    $refreshArgs = @('-X','utf8','scripts/check_form_revisions.py','--cache',$formCache,
                     '--output',$formSnapshot,'--refresh')
    if ($Through) { $refreshArgs += @('--through',$Through) }
    Invoke-DevCommand $python $refreshArgs
    Invoke-DevCommand $python @('-X','utf8','scripts/prepare_form_rule_search.py','--snapshot',$formSnapshot,
        '--cache',$formCache,'--output',$formCorpus)
    Invoke-DevCommand node @('scripts/merger-rag/form-rule-index.mjs',$formCorpus)
}

function Refresh-BioGuideIndex {
    $guideCorpus = '.local/bio-rule-search/corpus.json'
    $guideArgs = @('-X','utf8','scripts/prepare_bio_rule_search.py','--cache','.local/bio-rule-search/official','--output',$guideCorpus)
    if ($Through) { $guideArgs += @('--through',$Through) }
    Invoke-DevCommand $python $guideArgs
    Invoke-DevCommand node @('scripts/merger-rag/bio-rule-index.mjs',$guideCorpus)
}

function Refresh-GovernanceGuideIndex {
    $corpus = '.local/governance-rule-search/corpus.json'
    $refreshArgs = @('-X','utf8','scripts/prepare_governance_guide_search.py','--cache',
        '.local/governance-rule-search/official','--output',$corpus)
    if ($Through) { $refreshArgs += @('--through',$Through) }
    Invoke-DevCommand $python $refreshArgs
    Invoke-DevCommand node @('scripts/merger-rag/governance-rule-index.mjs',$corpus)
}

function Refresh-StatutoryIndex {
    $lawCorpus = '.local/statutory-rule-search/corpus.json'
    $lawArgs = @('-X','utf8','scripts/prepare_statutory_rules.py','--cache','.local/statutory-rule-search/official','--output',$lawCorpus)
    if ($Through) { $lawArgs += @('--through',$Through) }
    Invoke-DevCommand $python $lawArgs
    Invoke-DevCommand node @('scripts/merger-rag/statutory-rule-index.mjs',$lawCorpus)
}

function Refresh-KrxDisclosureIndex {
    $corpus = '.local/krx-rule-search/corpus.json'
    Invoke-DevCommand $python @('-X','utf8','scripts/prepare_krx_disclosure_rules.py','--cache',
        '.local/krx-rule-search/official','--output',$corpus)
    if (-not (Test-Path -LiteralPath $corpus -PathType Leaf)) {
        throw 'The KRX legal portal has a new version awaiting review, and there is no earlier verified corpus on this PC.'
    }
    Invoke-DevCommand node @('scripts/merger-rag/krx-rule-index.mjs',$corpus)
}

function Invoke-LocalReviewStages {
    param([System.Collections.IDictionary]$Stages)
    $failed = @()
    foreach ($stage in $Stages.Keys) {
        Write-Output "Checking public $stage evidence"
        try {
            & ($Stages[$stage])
        } catch {
            Write-Warning "$stage evidence could not be refreshed. $($_.Exception.Message)"
            $failed += $stage
        }
    }
    if ($failed.Count -gt 0) {
        throw "Review refresh incomplete for $($failed -join ', ')."
    }
}

$ruleStages = [ordered]@{
    'FSS form rules' = { Refresh-FormReviewIndex }
    'KRX disclosure guidance' = { Refresh-BioGuideIndex }
    'KRX corporate governance guidance' = { Refresh-GovernanceGuideIndex }
    'KRX disclosure rules and bylaws' = { Refresh-KrxDisclosureIndex }
    'capital markets and company law' = { Refresh-StatutoryIndex }
    'FSS and MOJ rule references' = {
        $arguments = @('-X','utf8','scripts/check_rule_reference_coverage.py','--cache',
            '.local/rule-reference-coverage/official','--output','.local/rule-reference-coverage/status.json')
        if ($Through) { $arguments += @('--through',$Through) }
        Invoke-DevCommand $python $arguments
    }
    'FSS biotech HWP' = {
        $hwpPackage = 'scripts/hwp-review/node_modules/@rhwp/core/package.json'
        $hwpManifest = Get-Content 'scripts/hwp-review/package.json' -Raw | ConvertFrom-Json
        $hwpVersion = if (Test-Path -LiteralPath $hwpPackage -PathType Leaf) {
            (Get-Content -LiteralPath $hwpPackage -Raw | ConvertFrom-Json).version
        }
        if ($hwpVersion -cne $hwpManifest.dependencies.'@rhwp/core') {
            Invoke-DevCommand npm.cmd @('ci','--prefix','scripts/hwp-review','--ignore-scripts')
        }
        Invoke-DevCommand node @('scripts/hwp-review/prepare-fss-bio.mjs')
        Invoke-DevCommand node @('scripts/merger-rag/fss-bio-rule-index.mjs','.local/fss-bio-rule-search/corpus.json')
    }
}

function Restore-PublicReview {
    Initialize-LocalPublicSearch
    $stages = $ruleStages + [ordered]@{
        'annual dividend' = {
            $cache = '.local/annual-dividend-originals'
            $kindCache = '.local/dividend-kind-mirrors'
            $corpus = '.local/dividend-search/corpus.json'
            $manifest = Get-Content -Raw -Encoding utf8 -LiteralPath 'research/dividend-review-sources.json' | ConvertFrom-Json
            $missing = $manifest.versions | Where-Object {
                -not (Test-Path -LiteralPath (Join-Path $cache "$($_.receipt).html") -PathType Leaf)
            }
            $restoreArgs = @('-X','utf8','scripts/dividend_review_rows.py','--cache',$cache,
                '--output','.local/dividend-search/verified-rows.json')
            if ($missing) { $restoreArgs += '--refresh' }
            Invoke-DevCommand $python $restoreArgs
            $mirrors = Get-Content -Raw -Encoding utf8 -LiteralPath 'src/dividend-kind-rows.json' | ConvertFrom-Json
            $missingKind = $mirrors.filings | Where-Object {
                $receipt = $_.kindReceipt
                $files = @("$($_.company)-$($_.publishedOn)-listing.html") + @('viewer','contents','body').ForEach({"$receipt-$_.html"})
                @($files | Where-Object { -not (Test-Path -LiteralPath (Join-Path $kindCache $_) -PathType Leaf) }).Count -gt 0
            }
            $prepareArgs = @('-X','utf8','scripts/prepare_dividend_search.py',
                '--manifest','research/dividend-review-sources.json','--cache',$cache,'--kind-cache',$kindCache,'--output',$corpus)
            if ($missingKind) { $prepareArgs += '--refresh-kind' }
            Invoke-DevCommand $python $prepareArgs
            Invoke-DevCommand node @('scripts/merger-rag/dividend-index.mjs',$corpus)
        }
        'treasury stock' = {
            $corpus = '.local/treasury-search/corpus.json'
            $cache = '.local/treasury-search/official'
            $manifest = Get-Content -Raw -Encoding utf8 -LiteralPath 'research/treasury-search-sources.json' | ConvertFrom-Json
            $missing = $manifest.sources | Where-Object {
                -not (Test-Path -LiteralPath (Join-Path $cache "$($_.receipt)-main.html") -PathType Leaf) -or
                -not (Test-Path -LiteralPath (Join-Path $cache "$($_.receipt)-stock.html") -PathType Leaf)
            }
            $restoreArgs = @('-X','utf8','scripts/prepare_treasury_search.py','--cache',$cache,'--output',$corpus)
            if ($missing) { $restoreArgs += '--refresh' }
            Invoke-DevCommand $python $restoreArgs
            Invoke-DevCommand node @('scripts/merger-rag/treasury-index.mjs',$corpus)
        }
        'filing revisions' = {
            Invoke-DevCommand $python @('-X','utf8','scripts/publish_revision_review.py','--restore')
        }
        'filing events' = {
            $verified = '.local/event-search/verified.json'
            $verifiedFunding = '.local/event-search/funding-verified.json'
            $verifiedGuide = '.local/event-search/treasury-guide-verified.json'
            $verifiedMeetings = '.local/event-search/treasury-meetings-verified.json'
            $verifiedDartAssets = '.local/event-search/dart-assets-verified.json'
            $verifiedKindAssets = '.local/event-search/kind-assets-verified.json'
            $verifiedCourt = '.local/event-search/court-notices-verified.json'
            $verifiedElectronic = '.local/event-search/electronic-agm-verified.json'
            $verifiedEnglish = '.local/event-search/krx-english-verified.json'
            $verifiedEnglishAgm = '.local/event-search/english-agm-verified.json'
            $verifiedGovernance = '.local/event-search/governance-verified.json'
            $verifiedKindGovernance = '.local/event-search/governance-kind-verified.json'
            $verifiedCp = '.local/event-search/ckd-cp-verified.json'
            Invoke-DevCommand $python @('-X','utf8','scripts/prepare_public_event_evidence.py',
                '--cache','.local/event-search/official','--output',$verified,
                '--expected','src/public-disclosure-events.json','--restore')
            try {
                Invoke-DevCommand $python @('-X','utf8','scripts/check_event_kind_rows.py','--restore',
                    '--cache','.local/event-search/kind-mirrors','--passages-output','.local/central-rag/event-kind-mirrors.json')
            } catch {
                Write-Warning "KIND mirrored event originals could not be verified. $($_.Exception.Message)"
            }
            Invoke-DevCommand $python @('-X','utf8','scripts/agm_meeting_notice.py','--restore',
                '--cache','.local/event-search/agm-notice-official','--output','.local/central-rag/agm-notice-rows.json')
            try {
                Invoke-DevCommand $python @('-X','utf8','scripts/prepare_public_event_evidence.py','--central-priority','--restore',
                    '--cache','.local/event-search/priority-official','--output','.local/central-rag/central-priority-filings.json')
            } catch {
                Write-Warning "Priority filing originals could not be verified. $($_.Exception.Message)"
            }
            Invoke-DevCommand $python @('-X','utf8','scripts/check_kyongbo_facility_funding.py',
                '--cache','.local/event-search/funding-official','--output',$verifiedFunding)
            Invoke-DevCommand $python @('-X','utf8','scripts/check_treasury_procedure_sources.py',
                '--cache','.local/event-search/treasury-guide-official','--output',$verifiedGuide)
            Invoke-DevCommand $python @('-X','utf8','scripts/check_treasury_approval_meetings.py',
                '--cache','.local/event-search/treasury-approval-official','--passages-output',$verifiedMeetings)
            Invoke-DevCommand $python @('-X','utf8','scripts/group_asset_evidence.py',
                '--cache','.local/event-search/asset-dart-official','--passages-output',$verifiedDartAssets)
            Invoke-DevCommand $python @('-X','utf8','scripts/group_asset_kind_evidence.py',
                '--cache','.local/event-search/asset-kind-official','--dart-cache','.local/event-search/asset-dart-official','--passages-output',$verifiedKindAssets)
            Invoke-DevCommand $python @('-X','utf8','scripts/check_treasury_kind_rows.py','--corrections',
                '--cache','.local/event-search/asset-kind-official','--passages-output','.local/central-rag/ckd-treasury-kind-rows.json')
            Invoke-DevCommand $python @('-X','utf8','scripts/check_ownership_review_sources.py',
                '--passages-output','.local/central-rag/ownership-review-rows.json')
            Invoke-DevCommand $python @('-X','utf8','scripts/check_kyongbo_court_notices.py',
                '--cache','.local/event-search/court-official','--output',$verifiedCourt)
            Invoke-DevCommand $python @('-X','utf8','scripts/check_electronic_agm_guide.py',
                '--cache','.local/event-search/electronic-agm-official','--output',$verifiedElectronic)
            Invoke-DevCommand $python @('-X','utf8','scripts/check_krx_english_rules.py',
                '--cache','.local/event-search/krx-english-official','--output',$verifiedEnglish)
            Invoke-DevCommand $python @('-X','utf8','scripts/check_kind_english_agm.py',
                '--cache','.local/event-search/english-agm-official','--output',$verifiedEnglishAgm)
            $eventArguments = @('scripts/merger-rag/event-index.mjs',$verified,$verifiedFunding,$verifiedGuide,$verifiedMeetings,
                $verifiedDartAssets,$verifiedKindAssets,$verifiedCourt,$verifiedElectronic,$verifiedEnglish,$verifiedEnglishAgm)
            $governanceArguments = @('-X','utf8','scripts/governance_preparation_evidence.py','--restore',
                '--main-cache','.local/event-search/governance-official','--cache','.local/event-search/governance-official','--output',$verifiedGovernance)
            try {
                Invoke-DevCommand $python ($governanceArguments + @('--kind-cache','.local/event-search/asset-kind-official','--kind-output',$verifiedKindGovernance))
                $eventArguments += @($verifiedGovernance,$verifiedKindGovernance)
            } catch {
                Write-Warning "KIND governance evidence could not be restored. $($_.Exception.Message)"
                try {
                    Invoke-DevCommand $python $governanceArguments
                    $eventArguments += $verifiedGovernance
                } catch {
                    Write-Warning "DART governance evidence could not be restored. Other verified events are available. $($_.Exception.Message)"
                }
            }
            try {
                Invoke-DevCommand $python @('-X','utf8','scripts/verify_ckd_cp_filings.py','--out',$verifiedCp)
            } catch {
                Write-Warning "Jongkundang CP sources could not be rechecked. $($_.Exception.Message)"
            }
            if (Test-Path -LiteralPath $verifiedCp -PathType Leaf) { $eventArguments += "--cp=$verifiedCp" }
            Invoke-DevCommand node $eventArguments
        }
    }
    Invoke-LocalReviewStages $stages
    Write-Output 'Public review sources and eight local search indexes are available.'
}

Push-Location -LiteralPath $root
try {
    $branch = (Invoke-DevCommand git @('branch','--show-current')) -join ''
    if (($Sync -or $Action -ne 'Status') -and $branch -cne $devBranch) {
        throw "Switch to $devBranch before synchronizing or starting development."
    }
    if ($Sync) {
        $remote = (Invoke-DevCommand git @('remote','get-url','origin')) -join ''
        if ($remote -notmatch '^(https://github\.com/|git@github\.com:|ssh://git@github\.com/)GunYulePark/Key-Disclosure-Points(?:\.git)?/?$') {
            throw 'Origin does not match the shared GitHub repository.'
        }
        if (Invoke-DevCommand git @('status','--porcelain')) {
            throw 'Local changes exist. Review them before synchronizing.'
        }
        Invoke-DevCommand git @('pull','--ff-only','origin',$devBranch)
    }

    if ($Action -in @('CheckDb','RestoreOriginals','RestorePublicReview','RefreshRecentFilings','RefreshRevisions','RefreshFormReview','RefreshBioGuide','RefreshGovernanceGuide','RefreshStatutoryRules','RefreshKrxRules','RefreshRuleSearch','Intake') -and -not (Test-Path -LiteralPath $python -PathType Leaf)) {
        throw 'The local Python environment is missing. Run -Action Setup first.'
    }
    if ($Through -and ($Action -notin @('RefreshRecentFilings','RefreshRevisions','RefreshFormReview') -or $Through -cnotmatch '^\d{4}-\d{2}-\d{2}$')) {
        throw '-Through takes an ISO calendar date on -Action RefreshRecentFilings, RefreshRevisions or RefreshFormReview.'
    }
    if ($PSBoundParameters.ContainsKey('Port') -and $Action -ne 'Pages') {
        throw '-Port selects a loopback preview port on -Action Pages.'
    }

    switch ($Action) {
        'Status' {
            Invoke-DevCommand git @('status','-sb')
            Invoke-DevCommand git @('log','-1','--oneline')
            Write-Output "Local Python environment present: $(Test-Path -LiteralPath $python -PathType Leaf)"
            Write-Output "Local cloud settings present: $((Test-Path -LiteralPath $targetPath -PathType Leaf) -and (Test-Path -LiteralPath $configPath -PathType Leaf))"
            Write-Output 'Read CODEX_RESUME.md and HOME_PC_HANDOFF.md.'
        }
        'Setup' {
            Invoke-DevCommand node @('--version')
            if (-not (Test-Path -LiteralPath $python -PathType Leaf)) {
                if (Get-Command py.exe -ErrorAction SilentlyContinue) {
                    $installedPython = (Invoke-DevCommand py.exe @('--list')) -join "`n"
                    if ($installedPython -match '\b3\.12\b') { $pythonVersion = '-3.12' }
                    elseif ($installedPython -match '\b3\.13\b') { $pythonVersion = '-3.13' }
                    else { throw 'Install Python 3.12 or 3.13 before setup.' }
                    Invoke-DevCommand py.exe @($pythonVersion,'-m','venv','.venv')
                } else {
                    Invoke-DevCommand python @('-c','import sys; sys.exit(0 if sys.version_info[:2] in ((3, 12), (3, 13)) else "Install Python 3.12 or 3.13 first.")')
                    Invoke-DevCommand python @('-m','venv','.venv')
                }
            }
            Invoke-DevCommand npm.cmd @('ci')
            Invoke-DevCommand $python @('-m','pip','install','-r','requirements.txt')
            Invoke-DevCommand npm.cmd @('run','check')
            Invoke-DevCommand $python @('-m','unittest','discover','-s','tests')
        }
        'CheckDb' {
            Import-DevelopmentConnection
            Invoke-DevCommand $python @('scripts/central_sync.py','check','--target',$targetPath,'--password-login')
        }
        'RestoreOriginals' {
            Import-DevelopmentConnection
            Invoke-DevCommand $python @('scripts/central_sync.py','restore','--target',$targetPath,'--password-login',
                '--cache','.local/case-research/originals','--source','commercial-amendments','--source','commercial-decree-33')
            Invoke-DevCommand $python @('scripts/case_pack.py','--pack','research/priority-case-pack-v2.json',
                '--cache','.local/case-research/originals','--anchor','commercial-decree-33:1')
        }
        'RestorePublicReview' {
            Restore-PublicReview
        }
        'RefreshRecentFilings' {
            $failedSources = @()
            foreach ($agency in @('dart','kind')) {
                $scanArgs = @('-X','utf8',"scripts/scan_${agency}_review_candidates.py")
                if ($Through) { $scanArgs += @('--through',$Through) }
                try {
                    Invoke-DevCommand $python $scanArgs
                } catch {
                    $failedSources += $agency.ToUpperInvariant()
                }
            }
            if ($failedSources.Count) {
                throw "Incomplete recent list refresh for $($failedSources -join ', '). See each source result above."
            }
        }
        'RefreshRevisions' {
            $refreshArgs = @('-X','utf8','scripts/publish_revision_review.py')
            if ($Through) { $refreshArgs += @('--through',$Through) }
            Invoke-DevCommand $python $refreshArgs
        }
        'RefreshFormReview' {
            Initialize-LocalPublicSearch
            Refresh-FormReviewIndex
        }
        'RefreshBioGuide' {
            Initialize-LocalPublicSearch
            Refresh-BioGuideIndex
        }
        'RefreshGovernanceGuide' {
            Initialize-LocalPublicSearch
            Refresh-GovernanceGuideIndex
        }
        'RefreshStatutoryRules' {
            Initialize-LocalPublicSearch
            Refresh-StatutoryIndex
        }
        'RefreshKrxRules' {
            Initialize-LocalPublicSearch
            Refresh-KrxDisclosureIndex
        }
        'RefreshRuleSearch' {
            Initialize-LocalPublicSearch
            Invoke-LocalReviewStages $ruleStages
        }
        'Pages' {
            Invoke-DevCommand npm.cmd @('run','build','--','--dev-preview')
            Invoke-DevCommand npm.cmd @('run','preview','--','--dev-preview',"--port=$Port")
        }
        'Intake' {
            Import-DevelopmentConnection
            Invoke-DevCommand node @('scripts/build-evidence.mjs')
            Write-Output 'Central intake: http://127.0.0.1:8770/#intake'
            Write-Output 'Central disclosure evidence: http://127.0.0.1:8770/#search'
            Invoke-DevCommand $python @('scripts/serve_evidence.py','--cloud','--target',$targetPath,'--port','8770')
        }
    }
} finally {
    foreach ($name in $savedEnvironment.Keys) {
        if ($null -eq $savedEnvironment[$name]) {
            Remove-Item -LiteralPath "Env:$name" -ErrorAction SilentlyContinue
        } else {
            [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process')
        }
    }
    Pop-Location
}
