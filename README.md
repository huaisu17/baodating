# Baodating (包打听)

![Baodating / 包打听](pro.mira/assets/cover.png)

**English** | [简体中文](./README.zh-CN.md)

A session research assistant docked in the Mira right rail. Open it beside any Work Session, enter a publicly searchable question (or extract topic ideas from the current conversation), pick a research workflow and data scope, and receive a structured report with **primary source links, limitations, and counter-evidence** right back in the side panel.

> **Works without Personal Plus.** Keep the default **Web only** (`仅网页`) mode to use all six research workflows using your session's web search. Personal Plus users can opt in to **Live Data** (`全网数据`) with selectable soft budget tiers (`0.10` / `0.30` / `1.00` credits).

## Quick Start (4 Steps)

1. **Install & Open**: In Mira, open **Settings › Plugins › Mira Plugins**, search for **包打听** (`Baodating`, ID `huaisu17.baodating@mira`), and install it. Open or create a **Work Session**, then launch **Apps › Plugin Pages › 包打听** in the right rail (you can pin it to the rail).
2. **Check the Session Bar**: A persistent status bar shows whether the panel is bound to your current session (`已连接` / `已绑定` / `未连接`). Click the title to inspect the full name, agent, and the last 8 characters of the session ID. It refreshes every 5 seconds, on window focus, and via the manual refresh button.
3. **Choose a Workflow & Scope**:
   - Type a question (up to 600 characters; keep it public — no secrets or private data) or click **从对话提取** to suggest 1–3 searchable topics from the conversation (no web calls; uses session model quota).
   - Keep **智能选择** (auto) or pick one of the six workflows below, plus a time window (`不限时间`, `今天`, `近 7 天`, `近 30 天`, `近 90 天`, `近一年`).
   - Stay on **仅网页** (default, no Plus required) or switch to **全网数据** with a `0.10` / `0.30` / `1.00` credit budget.
4. **Review & Reuse**: Completed reports return via the `bdt_report` tool with a summary, up to 6 findings (1–3 `http(s)` source links each), limitations, and estimated data usage. Copy as Markdown, click **找反例** to prefill a counter-evidence follow-up, re-run, or browse cross-session history.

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

### 1. Session Binding, Topic Extraction & Offline Guard

![Session binding, topic extraction and offline guard](pro.mira/assets/shot-1-guide.png)

### 2. Six Workflows & Budget Modes

![Six workflows and budget modes](pro.mira/assets/shot-2-modes-budget.png)

### 3. Structured Report & Cross-Session History

> Sample entries below use illustrative placeholder domains (`example.com` / `example.org`) to demonstrate layout.

![Structured report and cross-session history](pro.mira/assets/shot-3-report-history.png)

## Permissions & Safety Design

- **`session:read`**: Reads bound session title, agent label, and key suffix for the status bar and pre-send switch detection. Never sent to external search services.
- **`session:prompt`**: Only on explicit button click, sends one of the five fixed manifest prompt templates (`suggest`, `investigate0`, `investigate10`, `investigate30`, `investigate100`).
- **No direct network, no API keys, no background daemon**: The panel itself runs inside Mira's sandbox. Model and search access come solely from your active Mira session.
- **Per-request isolation & URL validation**: Random `bdt-<hex>` IDs prevent cross-session overwrites; `deliver` rejects unknown/duplicate IDs and non-`http(s)` or credential-bearing URLs.
- **Soft budget constraint**: Each Live Data tier maps to its own fixed template instructing the agent to check prices with `social_data_find` first and stay within budget (max 8 calls), falling back to web search if unavailable or over budget. Because the panel cannot intercept individual agent tool calls, budgets are prompt-level soft limits; always refer to Mira's billing.
- **UI & Theme**: Adapts to narrow right-rail widths and light/dark themes.

## Local Development & Verification

```powershell
git clone https://github.com/huaisu17/baodating.git
cd baodating

node build.mjs                                                         # sync skills -> plugin.json & modes.js (Node 22+)
node tests/contract.mjs                                                # manifest, isolation & URL validation tests
python tests/smoke.py                                                  # offline Playwright + Edge UI tests
& "$env:USERPROFILE\.mirasim\bin\mirasim-publish.exe" plugin check .   # validate manifest & dry-run pack UI
& "$env:USERPROFILE\.mirasim\bin\mirasim-publish.exe" plugin dev .     # hot-mount locally in Mira
& "$env:USERPROFILE\.mirasim\bin\mirasim-publish.exe" plugin dev --off # unmount dev plugin
```

## Metadata

| Field | Value |
|---|---|
| Plugin ID | `huaisu17.baodating@mira` |
| Version | `0.1.2` |
| Category | `data` |
| Surfaces | `desktop`, `web` (`scope: session`) |
| Permissions | `session:read`, `session:prompt` |
| License | [MIT](./LICENSE) |
