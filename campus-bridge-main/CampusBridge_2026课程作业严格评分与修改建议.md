# CampusBridge 2026 课程作业严格评分与修改建议

检查日期：2026-06-24  
检查对象：`campus-bridge/campus-bridge-main`  
评分依据：`网站开发/2026年课程作业任务书.docx`、`网站开发/2026课程作业与技术文档改造依据总纲.md`、当前项目代码与现有说明文档。  
评分边界：按要求忽略 PDF 项目说明报告和 MP4 演示视频，不因二者缺失扣分；“文档、视频与代码规范”项只评价 README、现有 Markdown 技术说明、代码规范、目录整洁和可验证性。

## 一、总评

主评分：**88.5 / 100**

加分项预估：**+3.5 / 5**

综合判断：CampusBridge 已经完成“Flask REST API 后端 + Angular 17+ SPA 前端”的核心改造，后端 API、数据库关系、认证权限、核心 CRUD、Angular 路由、Standalone 页面、Service 封装、HttpClient、Interceptor、表单校验、Toast、加载/错误/空状态等主要硬性要求基本满足。严格扣分主要来自提交包冗余目录仍存在、正式测试缺失、README 环境与初始化说明不够完整、部分 Angular 页面文件过大、搜索/筛选的 RxJS 防抖与服务端分页覆盖不够系统。

如果在提交前完成 P0 清理和 README/测试补强，主评分可稳定提升到 **92 分左右**；若再补上环境配置和更完整的 E2E/API 测试，具备冲击更高分的基础。

## 二、逐项评分

| 评分项目 | 分值 | 得分 | 严格评价 |
|---|---:|---:|---|
| 系统架构改造 | 15 | 14.5 | 已清楚体现 Flask 单体向前后端分离改造：后端 `app/api/` 统一 `/api` JSON 接口，前端 `frontend/` 为 Angular SPA；`前后端分离改造对应关系说明.md` 已覆盖 routes、templates、forms、flash、session、Bootstrap 的迁移关系。小扣分：README 对整体架构图式说明偏简。 |
| 后端 API 与数据库 | 20 | 19 | Flask 应用工厂、Blueprint、SQLAlchemy 多表关系、密码哈希、登录/注册/注销、权限装饰器、统一响应、404/500 JSON 兜底均具备；论坛、课程、个人动态、聊天、通知、后台管理接口丰富。小扣分：CORS 为手写响应头而非 Flask-CORS，虽可用但需在说明中解释；部分列表接口如论坛/课程主列表返回全量后由前端分页，不如统一服务端分页稳。 |
| Angular 前端架构 | 25 | 23 | 使用 Angular 21，满足 17+；路由超过 5 个，使用 Standalone、懒加载、模型、业务 services、core services、guards、interceptor，业务流程完整。扣分点：`admin-page.ts`、`forum-pages.ts`、`profile-pages.ts` 等单文件过大，展示组件拆分深度不足；后台导出服务中有少量直接 `HttpClient`，虽用于 blob 下载但需说明。 |
| HTTP 数据交互与 RxJS | 15 | 13.5 | `ApiService` 封装 HttpClient，`apiInterceptor` 自动带 cookie 并统一错误提示；大量真实 API 交互，使用 `map`、`tap`、`catchError`、`finalize`、`forkJoin`、`combineLatest` 等 RxJS。扣分点：论坛/课程搜索主要通过提交或 queryParam 触发，没有典型 `Subject + debounceTime + switchMap` 搜索链；部分页面失败状态依赖 Toast 多于页内重试。 |
| 界面设计与用户体验 | 10 | 8.5 | Bootstrap 5 + Bootstrap Icons + 原 CSS 统一，导航清晰，加载、空数据、删除确认、权限拦截等交互存在；已有响应式类和登录页截图素材。扣分点：未重新完成全站桌面/窄屏截图核验；若教师现场逐页看，超大后台页、全局 CSS 体量和少数表格窄屏可用性仍有风险。 |
| 文档、视频与代码规范 | 15 | 10 | 已有 README、改造对应关系说明、素材来源、种子数据说明，且后端编译和前端构建通过。按本次边界不扣 PDF/MP4。主要扣分：当前目录实际仍包含 `frontend/node_modules`、`frontend/dist`、`frontend/.angular`、多处 `__pycache__`、运行日志、`.playwright-cli`、旧备份数据库等提交冗余；README 缺 Python/Node 版本、初始化数据库步骤、种子数据重建说明、常见问题；未见正式测试文件。 |

## 三、已验证证据

代码结构证据：

- 后端工厂与 API 兜底：`app/__init__.py`
- 统一 API 响应与权限装饰器：`app/api/utils.py`
- SQLAlchemy 多表关系：`app/models.py`
- 核心 CRUD：`app/api/forum.py`、`app/api/courses.py`、`app/api/profiles.py`
- 后台统计与导出：`app/api/admin.py`
- Angular 路由：`frontend/src/app/app.routes.ts`
- Angular 模型：`frontend/src/app/models.ts`
- API 封装与拦截器：`frontend/src/app/core/api.service.ts`、`frontend/src/app/core/api.interceptor.ts`
- 路由守卫：`frontend/src/app/core/auth.guard.ts`

运行验证：

- `python -m compileall app run.py init_db.py seed_realistic_data.py` 通过。
- `npm run build` 通过。
- Angular 构建有预算警告：initial bundle `518.82 kB`，超过 `500 kB` 预算约 `18.82 kB`。
- Flask test client 抽测通过：匿名访问论坛 401 JSON、未知 `/api/*` 404 JSON、普通用户访问后台 403 JSON、管理员后台和统计接口 200 JSON。

## 四、主要扣分点

1. 当前提交目录不干净。  
   已发现 `frontend/node_modules`、`frontend/dist`、`frontend/.angular`、多个 `__pycache__`、`backend-*.log`、`frontend-*.log`、`ng-serve.*.log`、`.playwright-cli`、备份数据库等。任务书明确要求提交前删除此类目录和冗余文件。

2. 缺少正式测试。  
   项目有手动验证说明和截图，但未发现 `pytest`、Flask test client 测试文件、Angular spec、Playwright E2E 配置等正式测试。加分项里的“后端 API 测试、前端单元测试或端到端测试”目前基本拿不到。

3. README 不够完整。  
   README 已说明启动和演示账号，但缺 Python/Node/npm 版本、首次初始化数据库命令、是否随包提交 SQLite 数据库、`seed_realistic_data.py` 使用方式、端口占用和图片上传目录说明。

4. Angular 组件拆分不够细。  
   多个页面把模板、状态、表单、表格、对话框、图表逻辑集中在一个 `.ts` 文件中。虽然能运行，但按课程“组件结构清晰、容器/展示组件拆分”严格看，会影响 Angular 架构项观感。

5. RxJS 搜索亮点不够典型。  
   已使用多种 RxJS 操作符，但总纲中明确推荐的 `Subject + debounceTime + distinctUntilChanged + switchMap` 搜索链没有形成代表性示例。建议至少在论坛或课程搜索页补一个。

6. 部分分页在前端完成。  
   课程和论坛列表主要拉全量后前端切片分页；后台管理接口已有服务端分页。建议统一把论坛、课程列表也支持 `page/pageSize`，更符合“真实数据浏览优化”和大数据量场景。

7. 环境配置不完整。  
   前端 `ApiService` 固定 `/api`，没有 Angular environment 区分开发/生产 API 地址；后端有部分环境变量，但 README 没有写清。

## 五、加分项评估

| 加分项 | 完成度 | 预估加分 |
|---|---|---:|
| JWT/Interceptor 自动附加认证信息与统一错误处理 | 使用 session cookie，不是 JWT；但 `apiInterceptor` 自动 `withCredentials` 并统一处理 401/403/错误提示。 | +0.8 |
| 分页、复杂筛选、统计图表、文件上传、导出 Excel/PDF | 已有分页、筛选、文件上传、后台 ECharts 图表、Excel/PDF 导出。 | +2.3 |
| 环境配置区分开发/生产 API 地址 | 后端有环境变量，前端缺 Angular environment。 | +0.2 |
| 后端 API 测试、前端单元测试或 E2E 测试 | 未见正式测试文件。 | +0 |
| 本机以外部署或在线演示地址 | 未见部署配置或线上地址。 | +0 |

加分合计预估：**+3.3 到 +3.5 / 5**。

## 六、修改建议

### P0：提交前必须处理

1. 清理提交包冗余文件。

   建议删除：

   - `frontend/node_modules`
   - `frontend/dist`
   - `frontend/.angular`
   - `__pycache__`
   - `*.log`
   - `.playwright-cli`
   - 不需要提交的旧备份数据库，如 `campus_bridge.sqlite3.bak-*`

   可保留：`campus_bridge.sqlite3`、`app/static/uploads/`、`frontend/public/static/uploads/`，前提是它们是演示数据所需。

2. 补 README。

   至少增加：

   - Python 版本、Node/npm 版本。
   - 首次安装依赖：`pip install -r requirements.txt`、`npm install`。
   - 初始化数据库：说明 `python init_db.py`、`python init_db.py --reset` 的区别与风险。
   - 演示数据：说明 `seed_realistic_data.py` 是否需要执行。
   - 启动顺序、端口、代理、测试账号。
   - 常见问题：端口占用、登录失败、上传图片不显示、数据库重置。

3. 增加最小 API 测试。

   建议新增 `tests/test_api_smoke.py`，覆盖：

   - 匿名访问受保护接口返回 401。
   - 登录成功返回 200。
   - 论坛列表、课程列表返回 200。
   - 普通用户访问后台返回 403。
   - 管理员访问后台返回 200。
   - 不存在 `/api/*` 返回统一 404 JSON。

4. 在 README 或改造说明中明确“手写 CORS”的合理性。

   当前没有 `Flask-CORS` 依赖，但 `app/__init__.py` 手写了 `/api/*` CORS 响应头。建议说明“本项目采用手写 CORS 配置，仅开放本地 Angular 开发源”，避免教师按依赖包检查时误判。

### P1：建议完成以稳住高分

1. 给论坛或课程搜索补典型 RxJS 链。

   推荐：

   - `Subject<string>` 接收输入。
   - `debounceTime(300)` 防抖。
   - `distinctUntilChanged()` 去重。
   - `switchMap()` 发起 API 请求。
   - 同步 `q` 到 query params。

2. 统一服务端分页。

   给 `GET /api/forum/posts` 和 `GET /api/courses` 增加 `page/pageSize` 参数，并返回 `pagination`。前端 `PaginationComponent` 直接使用后端分页元数据。

3. 拆分大页面组件。

   优先拆：

   - `PostCardComponent`
   - `CommentThreadComponent`
   - `CourseReviewFormComponent`
   - `ActivityFeedComponent`
   - `AdminExportPanelComponent`
   - `AdminCourseDialogComponent`
   - `AdminTableSectionComponent`

4. 补全页内错误态。

   重点页面增加稳定的 `errorMessage + 重试按钮`，不要只依赖 Toast：

   - 课程列表/详情
   - 聊天会话
   - 通知列表
   - 后台各表格页

5. 处理 Angular 构建预算警告。

   可以选择：

   - 精简全局 CSS 和静态脚本。
   - 确保 ECharts、GSAP 只在懒加载页面中进入 chunk。
   - 如确实可接受，调整 `angular.json` budget，并在说明中解释。

### P2：冲刺加分

1. 增加 Angular environment。

   建议建立：

   - `src/environments/environment.ts`
   - `src/environments/environment.development.ts`

   将 API base 从 `ApiService` 的硬编码 `/api` 移到环境配置中。

2. 增加 Playwright E2E。

   最小路径：

   - 登录
   - 论坛列表 -> 详情 -> 发帖 -> 编辑 -> 删除
   - 课程详情 -> 评价
   - 普通用户访问后台被拦截
   - 管理员进入后台

3. 增加部署说明或配置。

   如果不实际部署，也可以补 `render.yaml`、Dockerfile 或“部署步骤说明”，但真正的在线地址加分更稳。

## 七、建议最终提交前自查清单

- [ ] 根目录和 `frontend/` 内无 `node_modules`、`dist`、`.angular`、`__pycache__`、日志文件。
- [ ] `README.md` 覆盖环境版本、安装、初始化数据库、启动、账号、API 地址、常见问题。
- [ ] `npm run build` 通过，预算警告已处理或已说明。
- [ ] 后端 smoke test 可运行并通过。
- [ ] 至少一个搜索页体现 `debounceTime + switchMap`。
- [ ] 论坛或课程列表支持服务端分页。
- [ ] 大型 Angular 页面至少拆出 3-5 个展示组件。
- [ ] `前后端分离改造对应关系说明.md` 与当前实现保持一致。

## 八、最终结论

这个项目的“网站本体”已经达到课程作业核心要求，并且功能复杂度明显高于最低要求。当前最容易丢分的不是业务没做出来，而是提交包状态、测试证据和 README 细节。优先把 P0 做完，分数会立刻更稳；P1/P2 则决定它是“完成得不错”还是“明显高分作品”。
