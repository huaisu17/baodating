# 包打听 · Mira 调查助手

![包打听](pro.mira/assets/cover.png)

在 Mira 插件市场搜索「包打听」并安装，从右侧栏的插件页面打开。使用当前会话查网页，无需个人 Plus，也无需另装命令行工具。请使用支持网页搜索的模型。模型用量仍按你的 Mira 配置计算。

## 第一次调查

1. 看顶部状态栏。如果显示「当前会话」，请核对会话名称。未连接时打开一个工作会话并刷新。后台可用时，默认选择「独立调查」。
2. 输入一个可以公开搜索的问题，例如「近 30 天，会议记录工具有哪些常见使用问题？」保留「智能选择」和「仅网页」，点击开始。
3. 在「任务」中查看报告。点击原文核对来源，按需复制 Markdown、找反例或追踪主题。回传工具不可用时，可以在待回传记录中粘贴导入原回答。

## 三种使用方式

| 方式 | 使用场景 | 需要什么 |
| --- | --- | --- |
| 当前会话 | 直接把问题发到已连接的会话 | Mira 会话和可联网的模型 |
| 独立调查 | 新建后台会话，完成后尝试归档，无需打开工作窗口 | Mira 桌面端、托管服务权限和 Node.js 20+ |
| 关联会话 | 在后台引用所选会话最近 1、3 或 5 条已完成回答的节选 | 同独立调查，另需访问所选会话 |

支持近期动态、深度调查、真实口碑、竞品分析、痛点挖掘和事实核查。可展开「调查策略」搭配方法、调整报告结构或保存模板。后台模式还可单独选择模型和思考深度。

## 权限、数据和费用

- 插件随附本机服务，安装或升级时 Mira 可能要求确认本机运行权限。服务通过 Mira 桌面端创建和跟踪调查会话、读取选定回答与任务回执、执行停止和归档操作。首次打开时，后台连接失败且尚未操作表单会切换到当前会话，切换本身不会发送问题。
- 只输入可以公开检索的信息。问题、引用的回答和调查重点会交给所用模型。草稿、模板、历史和追踪设置保存在 Mira 插件存储中。删除插件历史不会删除原会话。
- 「仅网页」不调用付费全网数据。「三站速查」和「全网数据」需要相应权限，提交后恢复仅网页。预算由智能体执行，无法强制封顶，以 Mira 账单为准。
- last30days 脚本默认关闭。启用后，近期动态可用 Python 3.10+ 将公开关键词发送到 Hacker News 的 Algolia 接口和 DEV，在本地排序。没有 Python 或执行权限时使用网页搜索。
- 主题追踪默认提醒。自动复查须单独确认，仅在面板打开时启动，使用 Mira 默认模型和仅网页模式，消耗模型用量。

![独立调查](pro.mira/assets/shot-1-guide.png)
![模板与策略](pro.mira/assets/shot-2-modes-budget.png)
![离线报告示例](pro.mira/assets/shot-3-report-history.png)

## English

Install Baodating from the Mira plugin market and open it in the sidebar. Check the current chat before sending. Current-session research needs a model with web search. No Personal Plus or separate command-line installation is required for this mode. Model usage applies.

Optional background research uses the Mira desktop CLI, local execution permission and Node.js 20+. Linked mode includes excerpts from selected replies. The optional last30days script uses Python 3.10+ to send public keywords to Hacker News and DEV. Live Data budgets are advisory. Research history stays in plugin storage.

[MIT](LICENSE) · [last30days 来源与许可](skills/bdt-recent/UPSTREAM.md)
