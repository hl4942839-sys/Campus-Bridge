# Campus Bridge 前端视觉参考与素材来源

日期：2026-06-25

## 设计参考

- Tabler：开源后台与数据表格 UI 参考，用于后台密度、筛选栏、表格节奏和按钮克制感。
  - https://github.com/tabler/tabler
- Flarum：开源论坛产品参考，用于论坛列表的信息层级、作者/分类/时间/互动排布。
  - https://github.com/flarum/flarum
- Geist：排版气质参考，用于更干净的无衬线标题节奏；本轮未引入字体文件，避免无效远程字体影响构建。
  - https://github.com/vercel/geist-font
- Awwwards / GSAP 方向：只参考动效和章节感，不复制完整模板。
  - https://www.awwwards.com/
  - https://gsap.com/docs/v3/

## 本地化素材

以下图片已下载到 `frontend/public/static/assets/photos/sourced/`，页面运行时使用本地文件，不依赖外网：

- `campus-bulletin-editorial.jpg`
- `campus-library-desk.jpg`
- `student-forum-courtyard.jpg`
- `course-review-seminar.jpg`
- `unsplash-library-books.jpg`

下载来源使用 Lorem Picsum seeded image endpoint，用于获得非 AI 生成的摄影素材：

- https://picsum.photos/seed/campus-bulletin-editorial/1920/1080
- https://picsum.photos/seed/campus-library-desk/1920/1080
- https://picsum.photos/seed/student-forum-courtyard/1920/1080
- https://picsum.photos/seed/course-review-seminar/1920/1080

课程搜索工具条使用的书架摄影素材来自 Unsplash，下载后保存为本地文件：

- https://images.unsplash.com/photo-1524995997946-a1c2e315a42f

视觉 QA 后，论坛和课程页主视觉优先使用项目已有真实校园场景图：

- 论坛：`frontend/public/static/assets/photos/forum/forum-bulletin-board.jpg`
- 课程评价：`frontend/public/static/assets/photos/courses/courses-library-wide.jpg`
- 热榜局部背景：`frontend/public/static/assets/photos/seed/library-study.jpg`
- 课程搜索工具条：`frontend/public/static/assets/photos/sourced/unsplash-library-books.jpg`

原因：下载的 seeded 摄影素材已满足“非 AI 生成、可本地化”的要求，但其中部分图片语义不如项目已有校园素材准确。最终页面以真实公告栏、图书馆、自习场景承载业务信息，下载素材保留为备用参考素材，不强行拼贴到页面里。

## 使用原则

- 不复制第三方完整模板代码。
- 不使用运行时必须联网加载的远程图片。
- 素材只用于增强校园语境，不替代真实业务数据。
- 所有 UI 改造必须保留 Angular SPA、Flask REST API、表单校验、权限控制和错误态。
