<script setup lang="ts">
import { ref, computed, onMounted, provide } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  LayoutDashboard,
  ClipboardCheck,
  Receipt,
  Users,
  Feather,
  Download,
  ExternalLink
} from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';

const route = useRoute();
const router = useRouter();

const pendingCount = ref<number>(0);
const timeRange = ref<'1d' | '7d' | '30d'>('7d');

provide('adminTimeRange', timeRange);

const sideMenus = computed(() => [
  { path: '/', label: '运营总览', icon: LayoutDashboard, badge: 0 },
  { path: '/audits', label: '审核队列', icon: ClipboardCheck, badge: pendingCount.value },
  { path: '/orders', label: '订单与分账', icon: Receipt, badge: 0 },
  { path: '/governance', label: '用户与资产治理', icon: Users, badge: 0 }
]);

const mobileTabs = [
  { path: '/', label: '总览', icon: LayoutDashboard },
  { path: '/audits', label: '审核', icon: ClipboardCheck },
  { path: '/orders', label: '订单', icon: Receipt },
  { path: '/governance', label: '治理', icon: Users }
];

const currentPageTitle = computed(() => {
  if (route.path === '/audits') return '审核队列';
  if (route.path === '/orders') return '订单与分账';
  if (route.path === '/governance') return '用户与资产治理';
  return '运营总览';
});

onMounted(async () => {
  try {
    const res: any = await adminApi.get('/admin/overview');
    if (res?.code === 0 && res.data) {
      pendingCount.value = Number(res.data.pendingAudits || 0);
    }
  } catch {
    // ignore
  }
});

function exportReport() {
  const csv = `模块,时间范围,导出时间\nChatWriter Admin,${timeRange.value},${new Date().toISOString()}\n`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chatwriter-admin-report-${timeRange.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="h-screen w-screen overflow-hidden flex bg-[#F2F4F8] text-[#16181D]">
    <!-- 左侧独立后台导航栏 -->
    <aside class="hidden md:flex w-[224px] shrink-0 h-screen bg-white border-r border-[#E2E6EF] flex-col justify-between select-none">
      <div>
        <div class="h-14 px-4 flex items-center gap-2.5 border-b border-[#E2E6EF]">
          <div class="w-7 h-7 rounded-md bg-[#2563EB] flex items-center justify-center text-white shrink-0">
            <Feather class="w-4 h-4" />
          </div>
          <span class="font-serif font-bold text-[15px] tracking-tight text-[#16181D]">ChatWriter</span>
          <span class="px-1.5 py-0.5 text-[10px] font-medium bg-[#F3F1EA] text-[#5C606B] rounded">后台</span>
        </div>

        <nav class="p-3 space-y-1">
          <button
            v-for="item in sideMenus"
            :key="item.path"
            @click="router.push(item.path)"
            class="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] whitespace-nowrap transition-colors"
            :class="
              route.path === item.path
                ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                : 'text-[#5C606B] hover:bg-[#F2F4F8] hover:text-[#16181D] font-medium'
            "
          >
            <span class="flex items-center gap-2.5">
              <component :is="item.icon" class="w-4 h-4 shrink-0" />
              <span>{{ item.label }}</span>
            </span>
            <span
              v-if="item.badge > 0"
              class="px-1.5 py-0.5 text-[10.5px] font-semibold rounded bg-[#FFF7ED] text-[#C2410C] border border-[#FDBA74]/70 leading-none tabular-nums"
            >
              {{ item.badge }}
            </span>
          </button>
        </nav>
      </div>

      <!-- 底部状态与前台跳转 -->
      <div class="p-3 border-t border-[#E2E6EF] space-y-2">
        <a
          href="http://localhost:5175/"
          target="_blank"
          class="px-3 py-1.5 rounded-lg border border-[#E2E6EF] hover:border-[#2563EB] text-xs font-medium text-[#5C606B] hover:text-[#2563EB] flex items-center justify-between transition-colors"
        >
          <span>创作者前台</span>
          <ExternalLink class="w-3.5 h-3.5" />
        </a>
        <div class="px-3 py-2 rounded-lg bg-[#F2F4F8] border border-[#E2E6EF] flex items-center justify-between text-[11.5px] text-[#5C606B]">
          <div class="flex items-center gap-2">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            <span>服务运行正常</span>
          </div>
          <span class="font-mono text-[10.5px] text-[#8A8E99]">v2.4</span>
        </div>
      </div>
    </aside>

    <!-- 右侧主内容区 -->
    <div class="flex-1 flex flex-col h-screen overflow-hidden bg-[#F2F4F8]">
      <header class="h-14 shrink-0 bg-white border-b border-[#E2E6EF] px-4 sm:px-6 flex items-center justify-between">
        <div class="flex items-center gap-2 text-xs sm:text-sm">
          <span class="text-[#8A8E99]">运营控制台</span>
          <span class="text-[#D6D3C9]">/</span>
          <span class="font-serif font-bold text-[#16181D]">{{ currentPageTitle }}</span>
        </div>

        <div class="flex items-center gap-3">
          <div class="hidden sm:flex bg-[#F3F1EA] p-0.5 rounded-lg border border-[#E2E6EF] items-center text-xs font-medium">
            <button
              v-for="t in [
                { id: '1d', label: '今日' },
                { id: '7d', label: '近 7 天' },
                { id: '30d', label: '近 30 天' }
              ]"
              :key="t.id"
              @click="timeRange = t.id as any"
              class="px-3 py-1 rounded-md transition-colors"
              :class="
                timeRange === t.id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#5C606B] hover:text-[#16181D]'
              "
            >
              {{ t.label }}
            </button>
          </div>

          <button
            @click="exportReport"
            class="px-3 py-1.5 rounded-lg border border-[#E2E6EF] bg-white hover:bg-[#F2F4F8] text-[#16181D] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Download class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">导出报表</span>
          </button>

          <div class="flex items-center gap-2 pl-2 border-l border-[#E2E6EF]">
            <div class="w-7 h-7 rounded-md bg-[#EFF6FF] text-[#2563EB] font-semibold text-xs flex items-center justify-center border border-[#C7D2FE]">
              管
            </div>
          </div>
        </div>
      </header>

      <main class="flex-1 overflow-y-auto p-4 sm:p-6 pb-20 md:pb-6">
        <RouterView />
      </main>
    </div>

    <!-- 移动端底部 4-Tab 导航 -->
    <nav class="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white border-t border-[#E2E6EF] grid grid-cols-4">
      <button
        v-for="item in mobileTabs"
        :key="item.path"
        @click="router.push(item.path)"
        class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
        :class="route.path === item.path ? 'text-[#2563EB]' : 'text-[#8A8E99]'"
      >
        <component :is="item.icon" class="w-4 h-4" />
        <span>{{ item.label }}</span>
      </button>
    </nav>
  </div>
</template>
