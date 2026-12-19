import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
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
