# Campus Bridge

Campus Bridge 是一个前后端分离的校园社区项目：

- 后端：Flask RESTful JSON API
- 前端：Angular Standalone Components SPA
- 数据库：SQLite + SQLAlchemy
- 认证：Flask-Login session cookie + Angular route guards
- UI：Bootstrap 5 + Bootstrap Icons + 原 Campus Bridge CSS
- 异步刷新：Angular 使用 `zone.js` + `provideZoneChangeDetection`，保证 API 返回后页面状态稳定刷新

## 启动后端

```bash
pip install -r requirements.txt
python run.py
```

后端地址：`http://127.0.0.1:5000`

API 前缀：`http://127.0.0.1:5000/api`

不要在已有数据上执行 `python init_db.py --reset`，除非确实需要重置数据库。

## 启动前端

```bash
cd frontend
npm install
npm start
```

前端地址：`http://localhost:4200`

Angular dev server 已通过 `proxy.conf.json` 将 `/api` 代理到 Flask 后端。

## 演示账号

- 管理员：`admin / admin123456`
- 普通用户：`user01 / user123456`
- 其他普通用户：`user02-user08 / user123456`

## 主要目录

- `app/api/`：Flask REST API blueprints
- `app/models.py`：SQLAlchemy 数据模型
- `app/services/`：上传、通知、经验、权限、表情等业务服务
- `frontend/src/app/pages/`：Angular 页面
- `frontend/src/app/services/`：Angular 业务 API 服务
- `frontend/src/app/core/`：认证、拦截器、路由守卫、Toast
- `frontend/public/static/`：原 CSS、JS、图片、表情包和上传素材副本

## 已验证流程

- 后端 API 根路径、登录状态、登录、论坛、课程、聊天、通知、后台权限接口。
- Angular 构建、登录、论坛列表/详情、课程列表/详情、个人主页/设置、聊天/好友申请、通知列表、普通用户后台拦截、管理员后台首页。

## 改造说明

详见 `前后端分离改造对应关系说明.md`。
