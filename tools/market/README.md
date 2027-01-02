# 包打听 · Mira AI 调查助手

![包打听](pro.mira/assets/cover.png)

> **一个问题，查清事实、口碑、竞品与反例——结论附原文链接，无个人 Plus 也能直接用。**

### 核心亮点

- **6 大调查方法**：近期动态、深度调查、真实口碑、竞品分析、痛点挖掘、事实核查，可自由搭配并保存模板
- **3 种执行模式**：**独立调查**（不占工作窗口，查完自动归档）、**关联会话**（引用最近 1/3/5 条回答）、**当前会话**（直连现有对话，零额外配置）
- **无 Plus 可用**：默认「仅网页」零额外费用；Plus 用户可单次开启「三站速查（小红书 / 知乎 / B 站）」或「全网数据」
- **逐条核对证据**　按发现查看支持材料、反例和未标立场的引用。展开「引用检查」核对来源、日期和重复链接。来源类型与立场由模型标注，请以原文为准。
- **继续使用报告**　筛选含反例的发现，预览并复制交接摘要。可选仅文字或附最多 6 个原文链接。支持复制完整 Markdown、追踪主题和对比变化。

### 30 秒上手

1. 安装后在右侧栏打开 **包打听**
2. 输入公开问题（或点「试填示例」），默认「智能选择 + 仅网页」
3. 点 **开始调查**，在「任务」查看带原文出处的报告

![独立调查](pro.mira/assets/shot-1-guide.png)
![模板与策略](pro.mira/assets/shot-2-modes-budget.png)
![简短回答与证据报告对比，离线示例](pro.mira/assets/shot-3-report-history.png)

---

**说明与权限**：仅输入公开信息，模型用量按 Mira 账单计；付费数据预算由智能体执行，提交后自动恢复「仅网页」。独立/关联模式需 Mira 桌面端与 Node.js 20+（调用本机 CLI 创建、跟踪与归档调查会话）；可选 last30days 脚本（默认关闭）用 Python 3.10+ 查 Hacker News/DEV。历史与模板保存在插件存储，删除不影响原会话。Windows 升级若报 `EBUSY`，退出重开 Mira 后再重试即可。

**English**: Mira sidebar research assistant with 6 workflows, source-backed findings, counter-evidence, templates & topic tracking. Web-only mode works without Personal Plus; optional background mode uses Node.js 20+ & Mira CLI; optional Python 3.10+ script queries HN/DEV. On Windows, if an update fails with `EBUSY`, restart Mira and retry. [MIT](LICENSE) · [Upstream](skills/bdt-recent/UPSTREAM.md)
