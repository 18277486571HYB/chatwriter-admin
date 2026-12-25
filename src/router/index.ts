import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  {
    path: '/login',
    name: 'admin-login',
    component: () => import('@/views/AdminLoginView.vue'),
    meta: { public: true }
  },
  { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
  { path: '/payments', name: 'payments', component: () => import('@/views/PaymentOpsView.vue') },
  { path: '/ops', name: 'ops', component: () => import('@/views/CommercialOpsView.vue') },
  { path: '/audits', name: 'audits', component: () => import('@/views/AuditQueueView.vue') },
  { path: '/orders', name: 'orders', component: () => import('@/views/OrdersView.vue') },
  { path: '/governance', name: 'governance', component: () => import('@/views/GovernanceView.vue') },
  { path: '/models', name: 'models', component: () => import('@/views/ModelCenterView.vue') },
  { path: '/prompts', name: 'prompts', component: () => import('@/views/AgentPromptView.vue') },
  { path: '/skills', name: 'skills', component: () => import('@/views/SkillManagementView.vue') },
  { path: '/tags', name: 'tags', component: () => import('@/views/BookTagManagementView.vue') },
  { path: '/schedules', name: 'schedules', component: () => import('@/views/ScheduledJobsView.vue') }
];

export const router = createRouter({
  history: createWebHistory(),
  routes
});

router.beforeEach((to) => {
  if (to.meta.public) {
    return true;
  }
  const token = localStorage.getItem('cw_admin_token');
  if (!token) {
    return {
      path: '/login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined
    };
  }
  return true;
});
