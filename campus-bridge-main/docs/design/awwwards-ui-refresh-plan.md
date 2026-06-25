# Campus Bridge 全站 UI 设计感提升计划与实施记录

日期：2026-06-24

## 目标

在不破坏 2026 年课程作业任务书要求的前提下，对 Campus Bridge 的全部 Angular 页面进行统一视觉升级，降低模板感和 AI 生成痕迹，增强设计系统、动效一致性和页面完成度。

## 参考来源

- Awwwards animation / interaction 方向：`https://www.awwwards.com/websites/animation/`
- GSAP 官方文档 ScrollTrigger：`https://gsap.com/docs/v3/Plugins/ScrollTrigger/`
- GSAP 官方文档 matchMedia：`https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/`
- Codrops 交互排版与实验性页面参考：`https://tympanus.net/codrops/`

参考方式只用于设计方向归纳，不复制第三方完整模板或受版权保护代码。

## 设计原则

1. 保持课程作业核心要求：Angular SPA、Flask REST API、真实数据交互、表单校验、权限控制、响应式页面和可运行性优先。
2. 功能页不做营销式落地页，改为“工具页面的高级视觉”：清晰导航、强标题、紧凑但有层次的卡片和表格。
3. 动效只增强反馈，不阻塞操作；尊重 `prefers-reduced-motion`。
4. 避免廉价标签、过度装饰和大段说明文案，保留直接可用的业务界面。
5. 不引入外部远程素材依赖，优先复用项目已有校园图片和上传素材。

## 随机化设计选择

```text
seed = len(user_prompt) % 97 = 41
hero_architecture = Artistic Asymmetry
typography_stack = Geist
component_architectures = Inline Typography Images, Horizontal Accordions, Infinite Marquee
gsap_paradigms = ScrollTrigger.batch reveal, Image Scale & Fade Scroll
```

落地说明：

- Artistic Asymmetry：页面标题区采用宽排版、非纯居中布局和斜向影像肌理。
- Geist：全局无衬线字体栈首位调整为 Geist，中文仍保留系统中文字体 fallback。
- Inline Typography Images：论坛与课程标题加入内联影像胶囊。
- Horizontal Accordions：论坛分类条改为横向 accordion 触感。
- GSAP：新增全局 MotionService，路由切换后动态加载 GSAP 与 ScrollTrigger。

## 实施范围

已覆盖页面：

- 登录、注册
- 论坛列表、发帖、帖子详情
- 课程列表、课程详情
- 好友聊天、好友申请
- 互动通知
- 个人主页、个人设置
- 管理后台与各后台子页面

## 已实施内容

### 全局视觉系统

- 调整色彩变量，降低单一米色感，增加蓝、青、橙、玫瑰和青柠辅助层次。
- 浮动玻璃导航：导航从普通横条升级为居中玻璃容器。
- 页面背景加入细网格纹理和多方向色彩层，避免空白平铺感。
- 页面标题区统一为宽排版、浅玻璃、斜向光带。
- 卡片、表格、列表行统一边框、阴影、悬停层级。
- 聊天和后台容器升级为大屏级工具面板。

### 动效系统

- 新增 `frontend/src/app/core/motion.service.ts`。
- GSAP 与 ScrollTrigger 采用动态 import，避免进入 initial bundle。
- 路由切换时执行页面入场动画。
- 使用 `ScrollTrigger.batch` 对卡片、列表、表格做滚动进入。
- 图片采用滚动 scale/fade 细节。
- 卡片、列表行、后台导出项增加轻量 hover physics。
- 对减少动效偏好用户自动降级。

### 页面细节

- 论坛分类筛选改为横向 accordion。
- 论坛/课程标题加入内联校园影像胶囊。
- 好友聊天增加按昵称搜索。
- 回复展示统一去除 `@`，避免“回复 @某人”的表达重复。

## 课程作业合规检查

- 未删除 Flask API、Angular Service、Guard、Interceptor、Reactive Forms 等课程要求内容。
- 未把功能页替换成静态展示页。
- 未引入必须联网才能运行的远程字体或图片。
- 保持 `npm run build` 可通过，且无 initial budget warning。
- 继续保留 pytest 和 Playwright 验证脚本。

## 后续验证

建议每次提交前执行：

```bash
python -m pytest tests
cd frontend
npm run build
npm run verify:ui
```

执行后清理：

- `frontend/dist`
- `frontend/.angular`
- `frontend/node_modules`
- `__pycache__`
- `.pytest_cache`
- `*.log`
