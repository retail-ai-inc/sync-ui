/**
 * Umi route configuration.
 * @doc https://umijs.org/docs/guides/routes
 */
export default [
  {
    path: '/user',
    layout: false,
    routes: [
      {
        name: 'login',
        path: '/user/login',
        component: './User/Login',
      },
      { component: './404' },
    ],
  },
  {
    name: 'sync',
    icon: 'sync',
    path: '/Sync',
    component: './Sync',
  },
  {
    name: 'backup',
    icon: 'cloudUpload',
    path: '/backup',
    component: './Backup',
  },
  // Grafana provides the overview. The console opens on the task list.
  { path: '/', redirect: '/Sync' },
  {
    path: '/auth/google/callback',
    component: './User/GoogleCallback',
    layout: false,
  },
  {
    path: '/settings',
    name: 'settings',
    icon: 'setting',
    hideInMenu: true,
    routes: [
      {
        path: '/settings/auth',
        name: 'authSettings',
        component: './Settings/AuthSettings',
      },
      {
        path: '/settings/replication',
        name: 'replicationSettings',
        component: './Settings/ReplicationSettings',
      },
      {
        path: '/settings/notifications',
        name: 'notificationSettings',
        component: './Settings/NotificationSettings',
      },
    ],
  },
  {
    path: '*',
    layout: false,
    component: './404',
  },
];
