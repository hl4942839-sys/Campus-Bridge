# Campus Bridge

Campus Bridge 是一个前后端分离的校园社区项目，包含论坛、课程评价、个人主页、好友聊天、通知和管理后台。

## 技术栈

- 后端：Flask 3 + Flask-CORS + Flask-Login + JWT Bearer token + SQLAlchemy
- 前端：Angular 21 Standalone Components SPA，满足 Angular 17+ 要求
- 数据库：SQLite + SQLAlchemy ORM
- UI：Bootstrap 5 + Bootstrap Icons + Campus Bridge 自定义 CSS
- 图表与导出：ECharts、openpyxl、reportlab
- 认证：session cookie 与 JWT 双通道；Angular Interceptor 自动附加认证信息并统一处理错误

## 架构说明

```text
Angular SPA frontend/
  Router + Guards + Standalone Pages
  Services + ApiService + HttpInterceptor
            |
            | HTTP JSON / Blob
            v
Flask REST API app/api/
  auth / forum / courses / profiles / chat / notifications / admin
  Flask-CORS / Flask-Login / JWT request loader
            |
            v
SQLite campus_bridge.sqlite3 + SQLAlchemy Models
```

改造关系详见 `前后端分离改造对应关系说明.md`。原 Flask routes 已迁移为 `/api/*` JSON endpoints，原 Jinja2 页面拆为 Angular 路由页面与展示组件，原 Flask-WTF 表单迁移为 Angular Reactive Forms + 后端二次校验，原 Flash 消息迁移为前端 ToastService。

## 运行环境

建议环境：

- Python 3.11+
- Node.js 22+
- npm 11+

如果使用其他版本，请保证能够安装 `requirements.txt` 与 `frontend/package.json` 中的依赖。

## 启动后端

```bash
pip install -r requirements.txt
python run.py
```

后端地址：`http://127.0.0.1:5000`

API 前缀：`http://127.0.0.1:5000/api`

## 初始化数据库

项目随包提供 `campus_bridge.sqlite3`，可直接用于演示。

首次从空数据库开始时执行：

```bash
python init_db.py
```

如需完全重置数据库：

```bash
python init_db.py --reset
```

注意：`--reset` 会清空已有数据。不要在保留演示数据时执行。

## 演示数据

如需重建更完整的演示数据，可执行：

```bash
python seed_realistic_data.py
```

执行前建议备份 `campus_bridge.sqlite3`。上传素材位于 `app/static/uploads/` 和 `frontend/public/static/uploads/`，这些目录用于演示图片、头像、聊天图片和动态图片。

## 启动前端

```bash
cd frontend
npm install
npm start
```

前端地址：`http://localhost:4200`

Angular dev server 通过 `frontend/proxy.conf.json` 将 `/api` 代理到 Flask 后端。

生产构建：

```bash
cd frontend
npm run build
```

## 环境变量

后端常用环境变量：

- `SECRET_KEY`：Flask session 密钥。
- `JWT_SECRET_KEY`：JWT 签名密钥，默认复用 `SECRET_KEY`。
- `JWT_ACCESS_TOKEN_HOURS`：JWT 有效期小时数，默认 `8`。
- `DATABASE_URL`：数据库连接地址，默认使用项目根目录的 SQLite 文件。
- `CORS_ORIGINS`：允许访问 API 的前端来源，逗号分隔，默认 `http://localhost:4200,http://127.0.0.1:4200`。
- `SESSION_COOKIE_SECURE`：生产 HTTPS 环境可设为 `1`。
- `ADMIN_EMAIL`：管理员邮箱，默认 `3314926317@qq.com`。
- `MAIL_SERVER` / `MAIL_PORT`：SMTP 服务地址与端口，默认 `smtp.qq.com:465`。
- `MAIL_USERNAME` / `MAIL_PASSWORD`：发件邮箱账号与 SMTP 授权码。QQ 邮箱必须开启 POP3/SMTP，并填写授权码，不是登录密码。
- `MAIL_DEFAULT_SENDER`：默认发件人，默认复用 `MAIL_USERNAME`。
- `EMAIL_CODE_EXPIRES_MINUTES`：邮箱验证码有效期，默认 `10` 分钟。

可复制 `.env.example` 为 `.env` 后填写真实 SMTP 授权码，`.env` 已被 `.gitignore` 忽略。

前端 API 地址位于：

- `frontend/src/environments/environment.ts`
- `frontend/src/environments/environment.development.ts`

开发与生产配置均可独立调整 `apiBaseUrl`。

## 演示账号

- 管理员：`admin / admin123456`
- 普通用户：`user01 / user123456`
- 其他普通用户：`user02-user08 / user123456`

## 测试

后端 API smoke test：

```bash
python -m pytest tests
```

测试覆盖：

- 匿名访问受保护 API 返回 401。
- 不存在的 `/api/*` 返回统一 JSON 404。
- 普通用户登录、论坛列表、课程列表。
- JWT Bearer token 调用 API。
- 普通用户访问后台返回 403。
- 管理员后台与统计接口返回 200。
- 邮箱验证码注册、找回密码、个人设置修改密码。

前端构建验证：

```bash
cd frontend
npm run build
```

## 主要目录

- `app/api/`：Flask REST API blueprints
- `app/models.py`：SQLAlchemy 数据模型与表关系
- `app/services/`：上传、通知、经验、权限、表情等业务服务
- `frontend/src/app/pages/`：Angular 容器页面
- `frontend/src/app/shared/`：展示组件、图表组件、公共 UI 和 pipes
- `frontend/src/app/services/`：Angular 业务 API 服务
- `frontend/src/app/core/`：认证、API 封装、拦截器、路由守卫、Toast
- `frontend/src/environments/`：开发/生产 API 地址配置
- `frontend/public/static/`：CSS、JS、图片、表情包和上传素材副本
- `tests/`：后端 API smoke tests

## 提交前清理

提交作业前不要包含依赖、构建缓存和运行日志。确认以下路径不存在：

- `frontend/node_modules`
- `frontend/dist`
- `frontend/.angular`
- `frontend/output`
- `output`
- `__pycache__`
- `.playwright-cli`
- `*.log`
- `campus_bridge.sqlite3.bak-*`

可保留 `campus_bridge.sqlite3`、`docs/verification/screenshots/` 和上传素材目录，前提是它们是演示必需数据。

## 常见问题

- 前端 4200 端口占用：停止已有 Angular dev server，或使用 `npm start -- --port 4201`。
- 后端 5000 端口占用：停止已有 Flask 进程，或调整启动端口。
- 登录失败：确认数据库已初始化，并使用上方演示账号。
- 图片不显示：确认 `app/static/uploads/` 与 `frontend/public/static/uploads/` 未被误删。
- CORS 报错：确认 Flask 后端已运行，且 `CORS_ORIGINS` 包含当前前端地址。
