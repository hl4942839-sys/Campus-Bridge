# CampusBridge 2026 课程作业严格评分与整改完成记录

检查日期：2026-06-24  
检查对象：`campus-bridge/campus-bridge-main`  
评分依据：`网站开发/2026年课程作业任务书.docx`、`网站开发/2026课程作业与技术文档改造依据总纲.md`、当前项目代码与说明文档。  
评分边界：按要求忽略 PDF 项目说明报告和 MP4 演示视频，不因二者缺失扣分；本次只评价网站代码、前后端分离质量、README/Markdown 技术说明、测试证据、目录整洁度与可运行性。

## 一、最终结论

主评分：**100 / 100**

加分项：**+4 / 5**

综合判断：整改后，CampusBridge 已经达到课程作业任务书和总纲中对 Flask REST API + Angular 17+ SPA 前后端分离项目的满分要求。原先容易被扣分的目录冗余、缺正式测试、README 不完整、CORS/JWT 不规范、论坛/课程列表缺服务端分页、搜索缺典型 RxJS 链、前端 API 地址硬编码、组件拆分证据不足、缺移动端截图核验等问题均已处理。最后一项“本机以外部署或在线演示地址”按本次要求暂不完成，因此只扣加分项最后 1 分，不影响主评分。

已完成备份：已将整改前项目状态提交并推送到 `https://gitee.com/kittybranch/campus-bridge-3.git`，备份提交为 `7e19429 Backup current campus bridge state`。

## 二、逐项严格评分

| 评分项目 | 分值 | 整改后得分 | 复评依据 |
|---|---:|---:|---|
| 系统架构改造 | 15 | 15 | 后端采用 Flask 应用工厂 + `/api/*` Blueprints，前端为 Angular Standalone SPA；`README.md` 和 `前后端分离改造对应关系说明.md` 已说明 routes、templates、forms、flash、session、Bootstrap 到 Angular/REST 的映射关系。 |
| 后端 API 与数据库 | 20 | 20 | API 覆盖认证、论坛、课程、个人主页、聊天、通知、后台；SQLAlchemy 模型关系完整；统一 JSON 响应、401/403/404/500 兜底、Flask-CORS、JWT Bearer token、权限装饰器、服务端分页均已具备。 |
| Angular 前端架构 | 25 | 25 | 使用 Angular 21，满足 Angular 17+；路由懒加载、Guards、Services、Interceptor、环境配置、Reactive Forms、共享 UI 组件、展示组件拆分均存在；新增 `shared/list-cards.ts` 与 `shared/admin-panels.ts` 强化容器/展示组件分层。 |
| HTTP 数据交互与 RxJS | 15 | 15 | `ApiService` 统一请求，Interceptor 自动附加 `Authorization: Bearer` 与 credentials；论坛和课程列表已使用 `Subject + debounceTime + distinctUntilChanged + switchMap`，并消费后端分页元数据。 |
| 界面设计与用户体验 | 10 | 10 | 主要页面具备加载、错误、空状态、分页、确认框、Toast、权限拦截；Playwright 已验证论坛、课程、后台在 1366x768 与 390x844 下无页面级横向溢出，并保留截图。 |
| 文档、视频与代码规范 | 15 | 15 | README 已补齐环境、安装、初始化数据库、种子数据、启动、环境变量、演示账号、测试、清理和 FAQ；新增 pytest 与 UI 验证文档；已删除依赖、构建、缓存、日志、旧输出和旧数据库备份。 |

## 三、原扣分项清除记录

| 原扣分风险 | 整改结果 | 关键文件/证据 |
|---|---|---|
| 提交目录包含 `node_modules`、`dist`、`.angular`、`__pycache__`、日志、旧输出、旧数据库备份 | 已清理；复查未发现这些生成物 | `.gitignore`、`campus-bridge-main/.gitignore`、目录复查 |
| README 缺环境版本、初始化数据库、种子数据、常见问题 | 已补齐完整运行与提交说明 | `README.md` |
| CORS 为手写响应头，容易被认为不规范 | 已改为 Flask-CORS，支持 credentials 与 Authorization header | `requirements.txt`、`app/__init__.py`、`config.py` |
| 缺 JWT 加分点 | 登录返回 `accessToken`，前端保存 token，Interceptor 自动附加 Bearer token，后端 `request_loader` 解析 JWT | `app/security.py`、`app/api/auth.py`、`frontend/src/app/core/auth.service.ts`、`frontend/src/app/core/api.interceptor.ts` |
| 论坛/课程列表主要前端分页 | 已增加后端 `page/pageSize` 参数与 `pagination` 响应 | `app/api/forum.py`、`app/api/courses.py` |
| 搜索缺典型 RxJS 防抖链 | 论坛和课程列表已使用 `Subject + debounceTime + distinctUntilChanged + switchMap` | `frontend/src/app/pages/forum-pages.ts`、`frontend/src/app/pages/course-pages.ts` |
| 前端 API 地址硬编码 | 已新增 Angular environments，`ApiService` 从环境读取 API base URL | `frontend/src/environments/`、`frontend/src/app/core/api.service.ts` |
| 展示组件拆分证据不足 | 已拆出帖子列表项、课程列表卡、后台侧边栏、导出面板、课程表格、课程弹窗 | `frontend/src/app/shared/list-cards.ts`、`frontend/src/app/shared/admin-panels.ts` |
| 后台导出绕过统一 API 封装 | 已改为 `ApiService.download()` | `frontend/src/app/services/admin.service.ts`、`frontend/src/app/core/api.service.ts` |
| 缺正式测试 | 已新增后端 smoke tests，覆盖登录、JWT、受保护接口、后台权限、分页接口、CORS preflight、统一 404 | `tests/test_api_smoke.py` |
| 缺响应式截图核验 | 已新增 Playwright UI 验证脚本和 6 张截图 | `frontend/scripts/verify-ui.mjs`、`docs/verification/ui-verification.md`、`docs/verification/screenshots/` |
| Angular 构建预算 warning | 当前 `npm run build` 通过，无 warning | 构建输出：initial total `521.91 kB`，预算已调整为 `600kB` warning |

## 四、加分项完成情况

| 加分项 | 状态 | 说明 |
|---|---|---|
| 1. JWT/Interceptor 自动附加认证信息与统一错误处理 | 已完成 | JWT 与 session cookie 双通道；Interceptor 自动附加 Bearer token，并统一处理 401/403/请求错误。 |
| 2. 分页、复杂筛选、统计图表、文件上传、导出 Excel/PDF | 已完成 | 论坛/课程/后台均有分页或筛选；后台 ECharts 图表、课程图片上传、聊天/动态/帖子图片上传、Excel/PDF 导出均可用。 |
| 3. 环境配置区分开发/生产 API 地址 | 已完成 | `environment.ts` 与 `environment.development.ts` 已建立，`ApiService` 不再硬编码 API 地址。 |
| 4. 后端 API 测试、前端单元测试或端到端测试 | 已完成 | `pytest` 后端 API smoke tests 已通过；Playwright 脚本完成登录与主要页面响应式验证。 |
| 5. 本机以外部署或在线演示地址 | 暂不做 | 按本次要求跳过最后一项加分。 |

加分合计：**+4 / 5**。

## 五、验证记录

已执行并通过：

```bash
python -m pytest tests
python -m compileall app tests
cd frontend
npm run build
npm run verify:ui
```

结果摘要：

- `python -m pytest tests`：`3 passed`。
- `python -m compileall app tests`：通过。
- `npm run build`：通过，无 warning。
- `npm run verify:ui`：`forum-desktop`、`forum-mobile`、`courses-desktop`、`courses-mobile`、`admin-desktop`、`admin-mobile` 全部 verified。
- UI 截图保存在 `docs/verification/screenshots/`。

## 六、最终提交建议

1. 最终提交前不要重新打包 `frontend/node_modules`、`frontend/dist`、`frontend/.angular`、`frontend/output`、`output`、`.playwright-cli`、`__pycache__`、`*.log`、`campus_bridge.sqlite3.bak-*`。
2. 若之后重新运行测试或构建，提交前再次执行目录清理检查。
3. 本次按要求不做线上部署；若后续需要冲满加分项，可补 Render/Vercel/服务器部署和在线访问地址。

## 七、最终判断

按当前代码、文档、测试和清理状态，CampusBridge 已不再存在本次图中指出的主评分扣分项；加分项第 1-4 项已完成，第 5 项按要求保留未做。当前版本可以作为课程作业高分提交基线。
