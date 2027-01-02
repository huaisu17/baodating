# Baodating (包打听)

![Baodating / 包打听](pro.mira/assets/cover.png)

**English** | [简体中文](./README.zh-CN.md)

Baodating runs research from Mira's right rail. The default mode starts a dedicated session with the host's default agent in ~/Baodating-Research. The session uses model quota and a concurrency slot and stays available for follow-up questions until you choose “调查完毕” to archive it. Linked mode includes excerpts from the last 1, 3 or 5 completed answers in a selected conversation (up to 3000 characters total). These excerpts go to the model and can remain in the archived transcript. Only current-session mode sends work to your active conversation.

The two background modes require desktop Mira (port from `MIRASIM_HOST_PORT`, defaulting to `4970`), the same local user, a compatible host-managed service and Node.js 20+ on PATH. Cancel in the waiting view. After 12 minutes the service requests a stop. If the host loses contact, check Mira before resubmitting. On Windows, if a plugin update fails with `EBUSY`, restart Mira and retry.

> **Works without Personal Plus.** Keep the default **Web only** (`仅网页`) mode to use all six research workflows using your session's web search. Personal Plus users can opt in to **Live Data** (`全网数据`) with selectable soft budget tiers (`0.10` / `0.30` / `1.00` credits).

## 1.3.0 · Source selection and coverage

All six workflows support opt-in public sources. Choose a preset, use local keyword and method matching, or select up to four sources. Preview the selection before submitting. Templates save the resolved list. Automatic reviews stay web-only.

New subscriptions include V2EX, SSPAI, IT Home, OSChina, OpenAI News, Hugging Face, GitHub Changelog and Ruan Yifeng's weekly. Each scans up to 60 recent entries locally. Crossref returns up to 20 publication records for the first search term. Check the original publication before citing it. Expand the report's method row to see matches, empty results, partial failures and per-source counts.

## 1.2.0 · Public updates, review alerts and HTML briefs

- With last30days enabled, optionally specify one public GitHub repository (owner/repo) and a Python or Node.js release feed. GitHub receives the repository name. The job retains the selection in history. Templates and automatic reviews omit it.
- Each optional stream reads at most 30 entries without credentials. Releases use publication dates and include flagged prereleases. Issues use creation dates and exclude pull requests. Check for failed requests and incomplete coverage in the report.
- Local comparisons flag changes in numbers, negation, references and stance. Matching claims and citations with complete evidence can skip the unread alert for automatic reviews. Reviews still use model quota. Changes to the underlying pages can go undetected.
- Expand **导出 HTML 简报** on structured reports to download a printable offline brief with optional links. If downloads are blocked, copy the HTML and save as a UTF-8 .html file. Check all text and links before sharing.

## 1.1.1 · Review and share findings

Filter the displayed findings to those with counterexamples. Copies still include all findings. Preview the exact text before copying and optionally omit source links. The six-link selection covers findings first, prioritizes dissent and then adds supporting sources. It skips out-of-window dates, undated sources in time-limited searches, long links and common sensitive URL parameters. Review the text for private information before sharing. The preview uses local data only.

## 1.1.0 · Evidence reports

Structured reports group sources by claim. Supporting evidence, counterexamples and unclassified references stay separate. The model supplies source types and positions. Existing reports retain their original references. Local checks compare IDs and URLs, dates, duplicates and channel receipts without opening the linked pages. Multiple domains can repeat the same story.

Copy the full Markdown report or a shorter handoff with findings, limitations and up to six distinct links. Imported replies retain their unverified label.

## 1.0.2 · Callback recovery

Open the candidate evidence while the report is pending. If the conversation has finished without returning a report, preview the pasted reply and its deduplicated links before saving. Imported links stay separate from ranked evidence. See the [release checklist](RELEASE.md) for build and acceptance steps.

## 1.0.0

Web only is the default. If the local service is unavailable on first launch, the untouched form switches to the current session. Check the destination before sending. **试填示例** fills in a question without sending it. Pick a method and time range on one row, then expand strategy or model preferences as needed. Background work requires local Node.js 20+ and Mira service permissions.

Paid data choices apply to one submission. Queued jobs keep their budget and the form resets to Web only. Budgets are advisory and model usage is separate. Reports lead with findings and original links. If a receipt is available after an interruption, try recovering it before starting another investigation.

The task list and alerts exclude records marked as belonging to another user. Legacy current-session records without owner information retain their previous visibility.

## Topic tracking in 0.9.0

Select **＋追踪** beside a question or **追踪此主题** in a structured report. A saved report supplies the first comparison. Open **追踪** for manual reviews and 1, 7 or 30 day reminders. Each review uses Mira's default model in an independent session with web search only. It consumes model quota. Linked conversations, paid data, model overrides and Python scripts are excluded.

Automatic review requires confirmation per topic and permits up to three automatic submissions. The panel checks while open and visible. Missed intervals produce at most one catch-up per topic. A manual review resets the next due date. Changing the interval returns to reminder mode. An unresolved run blocks the next submission. Stop an already submitted task from the task center.

Comparisons use claim text and cited URLs. Inspect the original sources before interpreting a wording change as a change in facts. Copied Markdown includes both the comparison and the full report.

## Investigation strategies in 0.8.0

Expand **调查策略** to apply one of 3 built-in presets or save up to 20 custom templates locally in plugin storage. Templates store only workflow pairing (`also`), priority channel (`priority`), report layout (`standard` / `brief` / `evidence`), public focus note (`focus`), time window, `publicEngine`, and counter-evidence flags — never topics, conversations, models, or paid settings. Applying a template always resets data access to Web only.

## Task center in 0.7.0

Open 任务 to see active investigations, failures, results and stopped jobs. Independent and linked requests share one local FIFO queue per user and plugin instance. Current-session requests go directly to Mira. Each submitted job retains its model, source and data budget. The worker reads the selected conversation's latest completed answers when it starts the job. Each job has its own budget and model usage.

Cancel a waiting item to remove it before launch. Completed reports appear in the panel, including unread reports when you reopen it. The service must stay running to advance the queue. After an interruption or an uncertain launch, inspect Mira before explicitly continuing any waiting job. 恢复原任务 only looks up an existing receipt. 编辑后重试 opens the form with Web only selected and requires a new submission.

## Drafts and execution details

The panel keeps up to 16 drafts in Mira plugin storage, separated by mode and conversation ID. Drafts contain questions and answer-count preferences. Without a stable ID, the current draft is discarded when switching away. Use 清空草稿 to clear the active draft. Switching sources and reusing a report reset data access to Web only. Cross-session reuse asks for a destination before filling the editor.

Check 仅下次后台任务使用 to override the model and effort for one background submission, including topic extraction. Open 执行详情 to compare the request with the actual receipt. Missing details remain marked as unavailable. Open Help and select 检查后台环境 to inspect local dependencies without reading conversations or launching a model.

## Model selection and recovery

Open **模型与思考** in independent or linked mode. Choose an installed agent, search its model catalog, and select a supported reasoning effort. The plugin saves this choice per user and validates it before launch. Select Mira defaults to clear the override. The catalog describes options, while authorization and quota determine access. In linked mode, confirm the suggested source before sending. Switching windows leaves the selected source unchanged until you switch explicitly.

Mira CLI watch tracks the separate session. The visible panel uses session activity and storage events to display progress. A stop request targets the accepted session and task. **恢复原任务** reattaches using Mira's original prompt receipt without submitting again. If the host no longer recognizes the receipt, inspect Mira before starting another investigation.

## Callback recovery in 0.3.1

The connection indicator identifies the session receiving the request. If its tool list lacks the v3 callbacks, the agent can use Mira's spaceAppCall with the same plugin's rankEvidence and deliver functions when available and authorized. Development and marketplace plugins have separate storage. After a turn finishes without delivering, open the pending history item and paste the original answer. Saving closes the request, preserves the text and links, and skips searches and ranking.

## Three-site search in 0.3

Select 三站速查 to ask the agent to check current prices and request up to one page each from Xiaohongshu, Zhihu and Bilibili. The combined soft budget is 0.034 credits. The agent skips unavailable or over-budget endpoints. Web only remains the default. Only the host can enforce actual charges.

The agent sends up to 90 candidate records and call receipts to bdt_rank_v3. The plugin filters dates, normalizes links and collapses duplicates, retaining distinct Zhihu answers. The score weights topic relevance (70%), recency (20%) and within-channel engagement (10%). It does not measure credibility. Up to 12 candidates remain available for citation, with one slot reserved per channel. The report references stable IDs and displays counts and estimated charges based on the agent's records. Older pending requests may require viewing the original session.

## Public-source research

Enable last30days in **调查来源** to request the bundled Python 3.10+ script. Only selected keyword services (Hacker News via Algolia, DEV and Crossref) receive short public terms. This option is off by default and also works in Web only mode. If the runtime, skill path or permission is missing, the agent should use web search and report the fallback. Counts come from the agent's receipts before merging results and may include duplicates.

This release embeds selected MIT-licensed [last30days v5.1.2](https://github.com/mvanhorn/last30days-skill/releases/tag/v5.1.2) modules for retrieval, scoring, deduplication and rank fusion. It omits the upstream CLI, credential handlers and other providers. See [provenance](skills/bdt-recent/UPSTREAM.md). Other modes still use Baodating's own workflows.

## Quick Start (4 Steps)

1. Open **Apps › Plugin Pages › 包打听** in the right rail.
2. Select independent, linked, or current-session execution. The status bar shows the service or the bound conversation.
3. **Choose a Workflow & Scope**:
   - Type a question (up to 600 characters; keep it public — no secrets or private data) or click **从对话提取** to suggest 1–3 searchable topics from the conversation (no web calls; uses session model quota).
   - Keep **智能选择** (auto) or pick one of the six workflows below, plus a time window (`不限时间`, `今天`, `近 7 天`, `近 30 天`, `近 90 天`, `近一年`).
   - Stay on **仅网页** (default, no Plus required) or switch to **全网数据** with a `0.10` / `0.30` / `1.00` credit budget.
4. **Review & Reuse**: Structured reports include a summary, up to 6 findings (1–3 `http(s)` source links each), limitations, and estimated data usage. If callback tools are unavailable, import the reply from the pending record. Copy as Markdown, click **找反例** to prefill a counter-evidence follow-up, re-run, or browse cross-session history.

## Standard vs. Personal Plus

| Feature | Standard (No Plus) | Personal Plus |
|---|---|---|
| All 6 research workflows + auto routing | ✅ (Web only) | ✅ |
| Topic extraction from current session | ✅ (uses session model quota) | ✅ (uses session model quota) |
| Session status bar & pre-send switch guard | ✅ | ✅ |
| Source links, Markdown copy, counter-evidence, history | ✅ | ✅ |
| Mira Live Data (`social_data_find` / `call`) | Depends on session access; falls back to web | ✅ Optional, billed per successful return |

## Built-in Research Workflows (`skills/bdt-*/SKILL.md`)

| Skill | Chinese Name | Focus |
|---|---|---|
| `bdt-recent` | 近期动态 | Track changes within a date window (defaults to 30 days), sorted chronologically, merging reposts and marking first publication dates. |
| `bdt-deep` | 深度调查 | Split into two verifiable sub-questions plus a counter-hypothesis; prioritize primary docs, papers, and data; trace citations to origin. |
| `bdt-reviews` | 真实口碑 | Gather recent hands-on, cancellation, and recommendation reports across communities while filtering duplicate promos and noting sample bias. |
| `bdt-compare` | 竞品分析 | Align scenario, region, version, and billing period; verify official pricing/specs first; compare limits, cost, and migration friction side by side. |
| `bdt-needs` | 痛点挖掘 | Search behavioral complaints and workarounds in issues, reviews, and forums; separate venting from paid demand; propose low-cost validation tests. |
| `bdt-verify` | 事实核查 | Break claims into falsifiable statements, trace earliest source and corrections, search both sides, and rate support level with boundaries. |

## Screenshots

### 1. Independent Research

![Independent research and example question](pro.mira/assets/shot-1-guide.png)

### 2. Combine Methods and Save Templates

![Strategy preferences and templates](pro.mira/assets/shot-2-modes-budget.png)

### 3. Findings and Sources

> This sample uses offline data and placeholder links on `example.org`.

![Findings with links and limitations](pro.mira/assets/shot-3-report-history.png)

## Permissions & Safety Design

- `session:read` supplies the session picker and current-session status.
- **`session:prompt`**: Only on explicit button click, sends one of the six fixed manifest prompt templates (`suggest`, `domestic34`, `investigate0`, `investigate10`, `investigate30`, `investigate100`).
- `host:service` lets Mira start a local Node.js process on demand. It uses Mira CLI to read explicitly selected replies, create, track, stop and archive research sessions, and store their results.
- **Per-request isolation & URL validation**: Random `bdt-<hex>` IDs prevent cross-session overwrites; `deliver` rejects unknown/duplicate IDs and non-`http(s)` or credential-bearing URLs.
- **Soft budget constraint**: Each Live Data tier maps to its own fixed template instructing the agent to check prices with `social_data_find` first and stay within budget (max 8 calls), falling back to web search if unavailable or over budget. Because the panel cannot intercept individual agent tool calls, budgets are prompt-level soft limits; always refer to Mira's billing.
- **UI & Theme**: Adapts to narrow right-rail widths and light/dark themes.

## Local Development & Verification

```powershell
git clone https://github.com/huaisu17/baodating.git
cd baodating

node build.mjs                                                         # sync skills -> plugin.json & modes.js (Node 22+)
node tests/contract.mjs                                                # manifest, isolation & URL validation tests
node tests/service.mjs
node tests/follow.mjs
python -B tests/tracking.py
node tests/ranking.mjs
python -B -I -S tests/engine.py                                        # offline engine tests
python tests/smoke.py                                                  # offline Playwright + Edge UI tests
& "$env:USERPROFILE\.mirasim\bin\mirasim-publish.exe" plugin check .   # validate manifest & dry-run pack UI
& "$env:USERPROFILE\.mirasim\bin\mirasim-publish.exe" plugin dev .     # hot-mount locally in Mira
& "$env:USERPROFILE\.mirasim\bin\mirasim-publish.exe" plugin dev --off # unmount dev plugin
```

## Metadata

| Field | Value |
|---|---|
| Plugin ID | `huaisu17.baodating@mira` |
| Source version | [VERSION](VERSION) |
| Category | `data` |
| Surfaces | `desktop`, `web` (`scope: session`) |
| Declared and host-derived permissions | `session:read`, `session:activity`, `session:prompt`, `host:run`, `host:service` |
| License | [MIT](./LICENSE) |
