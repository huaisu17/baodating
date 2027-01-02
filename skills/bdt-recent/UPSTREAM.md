# last30days 组件来源

包打听 0.2.0 采用 [mvanhorn/last30days-skill v5.1.2](https://github.com/mvanhorn/last30days-skill/releases/tag/v5.1.2)，归档标识为 d95277f2d684b4004383158cd71772e82dfd5cdb。作者 Matt Van Horn，随包保留 [MIT 声明](LICENSE.last30days)。上游文件校验值位于 upstream.sha256，取自该版本的[源码归档](https://codeload.github.com/mvanhorn/last30days-skill/zip/refs/tags/v5.1.2)。

## 执行路径

1. 面板请求工作会话。模型选择方法、提取脱敏检索词、补查原文，并在有权限时运行本包 scripts/research.py。版本 0.2 的所有模板包含六份技能正文。原版的整个 CLI 和上游部署指令没有打包。
2. scripts/l30 的 hackernews 和 devto 保留上游搜索与解析代码，截去评论深挖部分。health 只保留状态常量。rerank 只保留主题词清理相关代码。没有接入 Reddit 搜索、X、YouTube、浏览器账户、付费服务、外部模型重排或原版交互式安装步骤。
3. 原样引入 dates、query、cjk、relevance、reddit_refs、entity_extract、schema、dedupe、signals、fusion 和包初始化代码。保留 reddit_refs 用于上游通用 URL 归并逻辑。仅支持 Python 路径，未启用 Rust 加速。
4. 自编的 research.py 并发获取公开结果，按 UTC+8 日期计算含当日的区间，过滤无日期、越界、无效链接和无相关性条目。上游 signals.annotate_stream 评分，社区结果由 dedupe.dedupe_items 组内去重，附加来源按原文链接去重，fusion.weighted_rrf 合并排序，最多输出 12 条候选。时区边界需结合原文确认。面板展示的证据由模型审阅和选取。
5. http、fetch_memo、log 和 rust_accel 为本项目替换模块。仅允许指定 HTTPS GET 接口，关闭跳转，不加载账户与浏览器配置，不缓存检索词。关键词仅发往选中的 Hacker News、DEV 或 Crossref，订阅在本地筛选。模型的网页和 Mira 全网数据请求独立遵循其宿主规则。
6. updates.py 为包打听编写的可选适配器。GitHub 公开仓库发布和 Issues、Python 与 Node.js 官方订阅各读前 30 条。按发布日或 Issue 创建日过滤，排除拉取请求和草稿，保留预发布标记。V2EX、少数派、IT之家、开源中国、OpenAI News、Hugging Face、GitHub Changelog、阮一峰周刊各读前 60 条。Crossref 按第一个关键词查最多 20 条论文元数据。每路单独记录运行结果。

## 开发验证

在插件源码根目录执行。第一条仅在需要从核对过的原版归档重新生成上游文件时使用。第二条完全离线。第三条会查询两个公开站点。

```powershell
python -B tools/vendor.py <本地归档路径>
python -B -I -S tests/engine.py
python -B -I -S skills/bdt-recent/scripts/research.py --query "Claude Code" --days 30
```

支持重复传入 --query，最多三组。脚本的 --offline 模式从标准输入接收最多 60 条包含 title、url、date 及可选 text、engagement 的 JSON 数组，仅执行本地排序，供离线复验。

## 其他候选项目

本次按源码许可、额外部署、凭据需求和能否直接服务当前产品进行初筛，没有安装以下项目。

- [Open Deep Research](https://github.com/langchain-ai/open_deep_research) 使用 MIT 许可，标准开发流程涉及 LangGraph 服务，适合后续独立调查任务。
- [Deep Research](https://github.com/dzhng/deep-research) 使用 MIT 许可，文档默认依赖 Firecrawl 与模型服务，暂不增加配置项。
- [Marketing Skills](https://github.com/coreyhaines31/marketingskills) 的营销方法可用于研究竞品呈现。接入前还需逐项核实来源采集与用户证据要求。
- [Scientific Agent Skills](https://github.com/K-Dense-AI/scientific-agent-skills) 覆盖多个学科。后续文献检索应按数据库和引用校验需要单独选取。
