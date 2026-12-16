# Blocks

**用自然语言描述金融需求，创建可校验、可运行、可分享的应用。**

**Describe a financial need in plain language and create an application that can be validated, run, and shared.**

**Team HKU · 2026 成都八零全球金融科技产品设计与研发大赛**

**Team HKU · Chengdu 80 Fintech Challenge 2026**

**代码成绩第一，总成绩第二（含商业路演）**。参赛团队来自清华大学、苏黎世联邦理工学院、新加坡国立大学、中国科学技术大学、电子科技大学、西南财经大学、加拿大女王大学和香港大学。

**Ranked 1st in technical score and 2nd overall (including business pitch)** among teams from Tsinghua University, ETH Zurich, NUS, USTC, UESTC, SWUFE, Queen's University and HKU.

这是 Team HKU 的团队项目。本仓库由 **Li Bingxuan（G-lbx，项目协作名 Cilian）**维护，用于保存团队源码并说明我的个人贡献；保留团队署名和原始提交历史。

This is a Team HKU project. This repository is maintained by **Li Bingxuan (G-lbx, known as Cilian in project collaboration)** to preserve the team's source and document my contributions. Team attribution and the original commit history are retained.

## 比赛背景 / Competition background

Chengdu 80 的官方赛题要求团队在 **80 小时**内开发一个 AI 原生金融应用平台，并交付三个有明显差异、通过该平台接入和运行的旗舰应用。平台需要让团队之外的用户也能把金融想法转化为可运行、可复用的应用。

The Chengdu 80 challenge asked teams to build an AI-native financial application platform within **80 hours**, together with three distinct flagship applications integrated with and run through it. The platform needed to let users beyond the team turn financial ideas into working, reusable applications.

Blocks 将数据需求、参数、计算步骤、触发条件和界面写入一份结构化应用文档，由共享平台负责校验、执行和展示。用户可以调整参数再次运行，也可以分享应用定义，让其他使用者连接自己的兼容数据。

Blocks represents data requirements, parameters, computation steps, triggers, and the interface in a structured application document. A shared platform validates, executes, and displays it. Users can change parameters and rerun an app, or share its definition so others can connect compatible data of their own.

## 项目功能 / Features

- **应用创建与校验：**通过聊天生成应用，或依据发布的规范编写、导入应用；运行前检查结构和引用，报告错误的位置、代码和原因。生成能力受所支持的模块及配置模型影响。

  **Creation and validation:** generate apps through chat, or write and import them using the published specification. Validate structure and references before execution, with error locations, codes, and explanations. Generation depends on supported building blocks and the configured model.

- **数据接入与绑定：**连接数据目录中的 Tushare 数据，以及用户上传的 CSV、TSV、Excel 和 Markdown 表格；提供工作表选择、字段映射和预览。实时取数依赖凭据、接口权限和数据覆盖范围。

  **Data access and binding:** connect catalogued Tushare datasets and user-uploaded CSV, TSV, Excel, and Markdown tables, with worksheet selection, field mapping, and previews. Live retrieval depends on credentials, API permissions, and coverage.

- **计算与展示：**组合金融和统计运算、受限 SQL、表达式及沙箱代码，通过表格、指标、文本和图表展示结果；支持修改参数、重新运行、结果比较及运行过程检查。

  **Computation and display:** combine financial and statistical operations, restricted SQL, expressions, and sandboxed code. Present tables, metrics, text, and charts, with parameter changes, reruns, comparisons, and run inspection.

- **存储与调度：**使用 SQLite 保存应用、运行记录、设置和任务，支持定时及交易日触发、暂停与恢复、重启恢复和有边界的补跑。

  **Persistence and scheduling:** save apps, run records, settings, and tasks in SQLite, with clock and trading-calendar triggers, pause and resume, restart recovery, and bounded catch-up.

- **导出与复用：**将应用定义导出为 `.fin.json`，在导入时重新校验并连接使用者自己的兼容数据。导出格式不包含平台保存的上传数据行、服务凭据或本地数据绑定。

  **Export and reuse:** export an app definition as `.fin.json`, validate it on import, and connect the recipient's compatible data. The export format excludes platform-stored upload rows, service credentials, and local data bindings.

- **桌面端界面：**应用库、聊天创建、数据空间和应用详情，以及中英文切换、浅色与深色主题、图表和交互动效。

  **Desktop interface:** an app library, chat builder, data space, and app detail views, with Chinese and English controls, light and dark themes, charts, and interaction effects.

## 三个旗舰应用 / Three flagship applications

- **AlphaVista：**结合 Tushare 行情及财务数据、用户持仓和披露证据，支持自选股研究与历史组合风险分析。

  **AlphaVista:** watchlist research and historical portfolio-risk analysis using Tushare market and financial data, user holdings, and disclosure evidence.

- **RiskRift：**结合财务数据、用户披露证据及法规文档，提供可解释的金融风险检查与复核记录。

  **RiskRift:** explainable financial checks and recorded reviews using financial data, user-supplied disclosure evidence, and regulatory documents.

- **WealthWeave：**使用用户提供的客户、已批准产品和活动记录，支持适当性检查与后续跟进；Tushare 基金净值作为独立公开参考。

  **WealthWeave:** suitability checks and follow-up using user-supplied client, approved-product, and activity records, with Tushare fund NAV as a separate public reference.

这些应用需要对应的数据和权限。缺少持仓、客户、产品或文档等业务资料时，界面会要求连接数据；仓库不提供真实客户资料。

These apps require the relevant data and permissions. Missing holdings, client, product, or document inputs prompt the user to connect data. The repository does not supply real client records.

## 我的个人贡献 / My contributions

我的工作集中在**平台基础设施、用户界面和系统集成**，以下范围可由项目分工和提交记录核对。

My work focused on **platform infrastructure, the user interface, and system integration**. The scope below is supported by project responsibilities and commit history.

- **启动与配置：**建立平台启动入口、依赖及环境检查、端口与环境变量配置，并处理 Node.js 运行兼容问题。

  **Startup and configuration:** established platform startup, dependency and environment checks, port and environment configuration, and Node.js runtime compatibility. [相关提交 / Commit](https://github.com/G-lbx/Blocks/commit/a63a044)

- **存储与应用库：**实现 SQLite 持久化，以及应用、运行记录和设置的存取；开发 My Apps 列表、详情和导入流程。

  **Storage and app library:** implemented SQLite persistence and storage for apps, run records, and settings, plus My Apps listing, detail, and import flows. [存储 / Storage](https://github.com/G-lbx/Blocks/commit/1f256e7) · [应用库 / App library](https://github.com/G-lbx/Blocks/commit/83aac36)

- **调度与执行接入：**实现调度存储、共享运行入口的接入、自动触发、等待数据连接、暂停与恢复、重启恢复和补跑控制。

  **Scheduling and execution integration:** implemented schedule storage, integration with the shared execution path, automatic triggers, data-connection waits, pause and resume, restart recovery, and catch-up controls. [相关提交 / Commit](https://github.com/G-lbx/Blocks/commit/f470e95)

- **前端设计与实现：**迭代桌面端视觉原型并迁移到正式平台，开发应用外壳、显示元素和图表，接入聊天与上传流程，完善主题、动效和中英文切换。

  **Frontend design and implementation:** iterated the desktop visual prototype and migrated it into the platform; developed the app shell, display elements, and charts; integrated chat and uploads; and refined themes, motion, and Chinese/English switching. [界面迁移 / UI migration](https://github.com/G-lbx/Blocks/commit/868da1b) · [聊天与语言控件 / Chat and language controls](https://github.com/G-lbx/Blocks/commit/e469ef9)

- **团队集成与验证：**协调接口并合并队友更新，编写平台验收脚本，参与真实 Tushare 数据下的生成、运行及导出重导入检查，修复详情页刷新和数字展示问题，并参与安装说明、交接和代码提交。

  **Team integration and verification:** coordinated interfaces and merged teammates' updates, wrote platform acceptance scripts, helped check generation, execution, and export/reimport with live Tushare data, fixed detail-page reloads and number formatting, and contributed installation notes, handovers, and code submission. [路由与数字显示 / Routing and formatting](https://github.com/G-lbx/Blocks/commit/920442b) · [真实数据接入 / Real-data integration](https://github.com/G-lbx/Blocks/commit/fd3db26)

### 团队署名 / Team attribution

**项目团队：Team HKU。** 开发协作中，Abdur / Saad 负责应用规范、校验与计算核心及生成链路，Rachel 负责数据接入、目录与适配，Cilian 负责平台基础设施和用户界面，并参与跨模块集成。整体产品设计、讨论、验证和展示由团队协作推进；上面的个人贡献仅描述我的工作范围。

**Project team: Team HKU.** In the development collaboration, Abdur / Saad covered the application specification, validation and computation core, and generation pipeline; Rachel covered data access, cataloguing, and adapters; and Cilian covered platform infrastructure and the user interface, with cross-module integration work. Product design, discussions, verification, and presentation involved team collaboration. The contribution section above describes my own scope.

## 技术栈 / Technology

- **服务与存储：**TypeScript、Node.js、Express、SQLite。

  **Server and storage:** TypeScript, Node.js, Express, and SQLite.

- **应用执行：**Zod 规格与校验、DuckDB 数据处理、QuickJS 沙箱。

  **Execution:** Zod schemas and validation, DuckDB data processing, and a QuickJS sandbox.

- **前端：**原生 DOM 与 ES Modules、ECharts 图表、GSAP 动效。

  **Frontend:** native DOM and ES modules, ECharts visualizations, and GSAP animations.

- **外部服务：**Tushare 行情数据，以及通过 Gitee AI 配置的模型服务。

  **External services:** Tushare market data and a model service configured through Gitee AI.

## 快速开始 / Quick start

需要 **Node.js 24.11 或更新版本**、npm，以及首次安装依赖时的网络连接。

Requires **Node.js 24.11 or newer**, npm, and network access for the initial dependency installation.

```sh
git clone https://github.com/G-lbx/Blocks.git
cd Blocks
npm run go
```

`npm run go` 在运行依赖缺失或不匹配时，按锁文件安装依赖并启动服务。打开 **http://127.0.0.1:3000**，使用期间保持终端运行。

`npm run go` installs runtime dependencies from the lockfile when missing or mismatched, then starts the server. Open **http://127.0.0.1:3000** and keep the terminal running.

聊天生成需要 `GITEE_AI_API_KEY`；实时 Tushare 数据需要 `TUSHARE_TOKEN` 及对应接口权限。可复制配置模板，在本地填写所需凭据，再重启服务。

Chat generation requires `GITEE_AI_API_KEY`. Live Tushare data requires `TUSHARE_TOKEN` and the relevant API permissions. Copy the configuration template, fill in the required credentials locally, and restart the server.

```sh
cp .env.example .env
```

`.env`、本地数据库、用户上传和比赛原始数据不随仓库提供。完整安装及故障排查见 [INSTALL.md](INSTALL.md)。

The repository excludes `.env`, local databases, user uploads, and original competition datasets. See [INSTALL.md](INSTALL.md) for full setup instructions and troubleshooting.

## 当前范围与限制 / Current scope and limitations

- **竞赛阶段实现：**适合本地研究和演示；浏览器资料隔离用于区分本地应用库，目前没有账户登录系统。

  **Competition-stage implementation:** intended for local research and demonstrations. Browser profiles separate local libraries; there is no account login system.

- **验证范围：**开发记录包含真实公开数据计算及应用文件复用检查；真实持仓、客户和产品等完整业务流程仍需使用方提供授权资料并验证。

  **Verification scope:** development records include live public-data calculations and app-file reuse checks. Complete workflows involving real holdings, clients, and products still require authorized records and verification by the operator.

- **模型与数据：**聊天构建器接收所选表的元信息；应用若显式使用运行时 `ai` 步骤，该步骤会向配置的模型服务发送受限输入行。使用方需根据数据授权选择模型服务。

  **Models and data:** the chat builder receives metadata about selected tables. If an app explicitly uses a runtime `ai` step, that step sends limited input rows to the configured model service. Operators need to select a service appropriate to their data permissions.

- **功能边界：**应用受当前规范、运算和数据源约束。自动调度支持时钟和交易日触发；结果中的告警条件不等于外部通知服务。

  **Functional limits:** apps are bounded by the current specification, operations, and data sources. Automatic scheduling supports clock and trading-calendar triggers; an alert condition in results does not constitute an external notification service.

## 开发检查 / Development checks

安装开发依赖后，可运行以下检查。

After installing development dependencies, run the following checks.

```sh
npm ci
npm run verify
npm run spec:check
npm run check:web
```

## 文档与目录 / Documentation and layout

- [INSTALL.md](INSTALL.md)：安装、配置和故障排查。

  Installation, configuration, and troubleshooting.

- [USER_GUIDE.md](USER_GUIDE.md)：应用创建、运行、数据绑定和文件分享。

  App creation, execution, data binding, and file sharing.

- [spec/SPEC.md](spec/SPEC.md) 与 [spec/](spec/)：应用规范及机器可读定义。

  Application specification and machine-readable definitions.

- [skill/SKILL.md](skill/SKILL.md)：供外部开发工具生成兼容应用的指引。

  Guidance for external development tools to generate compatible apps.

- [docs/CONTRACTS.md](docs/CONTRACTS.md)：模块及 HTTP 接口约定。

  Module and HTTP interface contracts.

- [docs/DATA-SHAPES.md](docs/DATA-SHAPES.md)：数据形状、单位和示例。

  Data shapes, units, and examples.

- [docs/DEVELOPMENT-NOTES.md](docs/DEVELOPMENT-NOTES.md)：开发说明和历史验收记录。

  Engineering notes and historical acceptance records.

```text
src/          服务、校验、计算、数据、生成与平台模块
              Server, validation, computation, data, generation, and platform modules
web/          浏览器界面与已构建资源 / Browser interface and built assets
spec/ skill/  发布的规范和开发指引 / Published specification and development guidance
examples/     应用示例与旗舰应用定义 / Example and flagship app definitions
fixtures/     开发用示例数据 / Development fixtures
test/         自动化测试 / Automated tests
docs/         接口约定与工程文档 / Contracts and engineering documentation
```
