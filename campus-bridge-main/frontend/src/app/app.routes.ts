import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'forum', pathMatch: 'full' },
  { path: 'login', loadComponent: () => import('./pages/auth-pages').then((m) => m.LoginPage), title: '登录 - Campus Bridge' },
  { path: 'register', loadComponent: () => import('./pages/auth-pages').then((m) => m.RegisterPage), title: '注册 - Campus Bridge' },
  { path: 'search', canActivate: [authGuard], loadComponent: () => import('./pages/search-page').then((m) => m.SearchPage), title: '全站搜索 - Campus Bridge' },
  { path: 'forum', canActivate: [authGuard], loadComponent: () => import('./pages/forum-pages').then((m) => m.ForumListPage), title: '论坛 - Campus Bridge' },
  { path: 'forum/new', canActivate: [authGuard], loadComponent: () => import('./pages/forum-pages').then((m) => m.ForumCreatePage), title: '发布帖子 - Campus Bridge' },
  { path: 'forum/posts/:id/edit', canActivate: [authGuard], loadComponent: () => import('./pages/forum-pages').then((m) => m.ForumCreatePage), title: '编辑帖子 - Campus Bridge' },
  { path: 'forum/posts/:id', canActivate: [authGuard], loadComponent: () => import('./pages/forum-pages').then((m) => m.ForumDetailPage), title: '帖子详情 - Campus Bridge' },
  { path: 'courses', canActivate: [authGuard], loadComponent: () => import('./pages/course-pages').then((m) => m.CourseListPage), title: '课程评价 - Campus Bridge' },
  { path: 'courses/:id', canActivate: [authGuard], loadComponent: () => import('./pages/course-pages').then((m) => m.CourseDetailPage), title: '课程详情 - Campus Bridge' },
  { path: 'chat', canActivate: [authGuard], loadComponent: () => import('./pages/chat-pages').then((m) => m.ChatPage), title: '好友聊天 - Campus Bridge' },
  { path: 'chat/requests', canActivate: [authGuard], loadComponent: () => import('./pages/chat-pages').then((m) => m.FriendRequestsPage), title: '好友申请 - Campus Bridge' },
  { path: 'chat/:friendId', canActivate: [authGuard], loadComponent: () => import('./pages/chat-pages').then((m) => m.ChatPage), title: '好友聊天 - Campus Bridge' },
  { path: 'notifications', canActivate: [authGuard], loadComponent: () => import('./pages/notification-page').then((m) => m.NotificationPage), title: '互动通知 - Campus Bridge' },
  { path: 'profiles/me/edit', canActivate: [authGuard], loadComponent: () => import('./pages/profile-pages').then((m) => m.ProfileEditPage), title: '个人设置 - Campus Bridge' },
  { path: 'profiles/:id', canActivate: [authGuard], loadComponent: () => import('./pages/profile-pages').then((m) => m.ProfileDetailPage), title: '个人主页 - Campus Bridge' },
  { path: 'admin', canActivate: [adminGuard], loadComponent: () => import('./pages/admin-page').then((m) => m.AdminPage), title: '管理后台 - Campus Bridge' },
  { path: 'admin/:section', canActivate: [adminGuard], loadComponent: () => import('./pages/admin-page').then((m) => m.AdminPage), title: '管理后台 - Campus Bridge' },
  { path: '**', redirectTo: 'forum' },
];
