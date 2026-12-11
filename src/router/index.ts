import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue') },
  { path: '/audits', name: 'audits', component: () => import('@/views/AuditQueueView.vue') },
  { path: '/orders', name: 'orders', component: () => import('@/views/OrdersView.vue') },
  { path: '/governance', name: 'governance', component: () => import('@/views/GovernanceView.vue') }
];

export const router = createRouter({
  history: createWebHistory(),
  routes
});
