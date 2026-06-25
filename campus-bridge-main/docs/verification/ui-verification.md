# UI 响应式核验记录

核验日期：2026-06-24

命令：

```bash
cd frontend
npm run verify:ui
```

核验结果：通过。

脚本会完成以下动作：

- 打开 `http://localhost:4200/login`。
- 使用管理员账号 `admin / admin123456` 登录。
- 校验 JWT 已保存到 `localStorage.campusBridgeAccessToken`。
- 分别访问论坛、课程评价、管理后台。
- 在桌面 `1366x768` 与窄屏 `390x844` 视口下检查首屏标题与页面级横向溢出。
- 保存截图到 `docs/verification/screenshots/`。

截图清单：

- `screenshots/forum-desktop.png`
- `screenshots/forum-mobile.png`
- `screenshots/courses-desktop.png`
- `screenshots/courses-mobile.png`
- `screenshots/admin-desktop.png`
- `screenshots/admin-mobile.png`

说明：该核验不是替代人工体验检查，而是用于提交前确认常用页面在普通笔记本和窄屏下不会出现页面级横向溢出，并保留可追溯截图证据。
