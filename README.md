# 包打听 · Mira AI 调查助手

![包打听](pro.mira/assets/cover.png)

> **一个问题，查清事实、口碑、竞品与反例——结论附原文链接，无个人 Plus 也能直接用。**

### 核心亮点

- **6 大调查方法**：近期动态、深度调查、真实口碑、竞品分析、痛点挖掘、事实核查，可自由搭配并保存模板
- **3 种执行模式**：**独立调查**（不占工作窗口，查完自动归档）、**关联会话**（引用最近 1/3/5 条回答）、**当前会话**（直连现有对话，零额外配置）
- **无 Plus 可用**：默认「仅网页」零额外费用；Plus 用户可单次开启「三站速查（小红书 / 知乎 / B 站）」或「全网数据」
- **逐条核对证据**　按发现查看支持材料、反例和未标立场的引用。展开「引用检查」核对来源、日期和重复链接。来源类型与立场由模型标注，请以原文为准。
- **分享报告**　交接摘要可选仅文字或附最多 6 个原文链接。结构化报告支持复制 Markdown 和导出单页 HTML 简报。请在分享前检查敏感信息。
- **追踪变化**　对照两次调查的数字、措辞、引用和立场。自动复查需单独开启，面板可见时才会触发，引用完整且结论与引用未变时省去重复提醒。
- **多源调查**　展开「调查来源」启用 last30days，智能匹配或自选 1 至 4 个来源。新增 V2EX、少数派、IT之家、开源中国、OpenAI News、Hugging Face、GitHub Changelog、阮一峰周刊和 Crossref。可另选 GitHub 仓库、Python 或 Node.js 发布订阅。订阅仅覆盖近期样本。展开报告的调查方法可核对匹配和失败情况。

### 30 秒上手

1. 安装后在右侧栏打开 **包打听**
2. 输入公开问题（或点「试填示例」），默认「智能选择 + 仅网页」
3. 点 **开始调查**，在「任务」查看带原文出处的报告

![独立调查](pro.mira/assets/shot-1-guide.png)
![模板与策略](pro.mira/assets/shot-2-modes-budget.png)
![简短回答与证据报告对比，离线示例](pro.mira/assets/shot-3-report-history.png)

---

**说明与权限**　仅输入公开信息，模型用量按 Mira 账单计。付费数据预算由智能体执行，提交后自动恢复「仅网页」。独立和关联模式需 Mira 桌面端与 Node.js 20+，调用本机 CLI 创建、跟踪与归档调查会话。可选公开源脚本需要 Python 3.10+，按选择向 Hacker News、DEV 或 Crossref 发送关键词，向 GitHub 发送仓库名，读取订阅并在本地筛选。历史与模板保存在插件存储，删除不影响原会话。Windows 升级若报 `EBUSY`，退出重开 Mira 后再重试即可。

**English**　Mira sidebar research assistant with 6 workflows, source-backed findings, counter-evidence, templates, topic tracking and HTML briefs. Web-only mode works without Personal Plus. Background mode uses Node.js 20+ and Mira CLI. An optional Python 3.10+ script queries HN, DEV, Crossref, GitHub and selected RSS or Atom feeds. On Windows, if an update fails with `EBUSY`, restart Mira and retry. [MIT](LICENSE) · [Upstream](skills/bdt-recent/UPSTREAM.md)
