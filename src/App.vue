<script setup lang="ts">
import { ref, computed, onMounted, provide } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  NConfigProvider,
  NDialogProvider,
  NMessageProvider,
  zhCN,
  dateZhCN,
  type GlobalThemeOverrides
} from 'naive-ui';
import {
  LayoutDashboard,
  ClipboardCheck,
  Receipt,
  Users,
  Cpu,
  Bot,
  Wand2,
  Tags,
  Clock,
  Feather,
  Download,
  ExternalLink
} from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';

const route = useRoute();
const router = useRouter();

const pendingCount = ref<number>(0);
const timeRange = ref<'1d' | '7d' | '30d'>('7d');

const naiveThemeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#D6333F',
    primaryColorHover: '#BE232F',
    primaryColorPressed: '#A81E29',
    primaryColorSuppl: '#D6333F',
    borderRadius: '8px'
  }
};

provide('adminTimeRange', timeRange);

const sideMenus = computed(() => [
  { path: '/', label: '运营总览', icon: LayoutDashboard, badge: 0 },
  { path: '/payments', label: '支付与商品', icon: Receipt, badge: 0 },
  { path: '/ops', label: '商业运营', icon: ClipboardCheck, badge: 0 },
  { path: '/models', label: '模型与网关', icon: Cpu, badge: 0 },
  { path: '/prompts', label: 'Agent 提示词', icon: Bot, badge: 0 },
  { path: '/skills', label: '平台 Skill', icon: Wand2, badge: 0 },
  { path: '/tags', label: '题材与元素标签', icon: Tags, badge: 0 },
  { path: '/schedules', label: '插件与定时任务', icon: Clock, badge: 0 },
  { path: '/audits', label: '审核队列', icon: ClipboardCheck, badge: pendingCount.value },
  { path: '/orders', label: '集市订单', icon: Receipt, badge: 0 },
  { path: '/governance', label: '用户与资产治理', icon: Users, badge: 0 }
]);

const mobileTabs = [
  { path: '/', label: '总览', icon: LayoutDashboard },
  { path: '/models', label: '模型', icon: Cpu },
  { path: '/prompts', label: '提示词', icon: Bot },
  { path: '/skills', label: 'Skill', icon: Wand2 },
  { path: '/tags', label: '标签', icon: Tags },
  { path: '/schedules', label: '定时', icon: Clock },
  { path: '/audits', label: '审核', icon: ClipboardCheck },
  { path: '/orders', label: '订单', icon: Receipt },
  { path: '/governance', label: '治理', icon: Users }
];

const currentPageTitle = computed(() => {
  if (route.path === '/payments') return '支付通道、SKU 定价与订单退款';
  if (route.path === '/ops') return '兑换码、公告、举报治理与工单';
  if (route.path === '/models') return '模型 API 与平台展示控制';
  if (route.path === '/prompts') return '内置 Agent 系统提示词管理';
  if (route.path === '/skills') return '平台级 Skill 上传与管理中心';
  if (route.path === '/tags') return '作品主分类与核心元素标签管理';
  if (route.path === '/schedules') return 'AgentOS 插件上传与定时任务调度';
  if (route.path === '/audits') return '审核队列';
  if (route.path === '/orders') return '订单与分账';
  if (route.path === '/governance') return '用户与资产治理';
  return '运营总览';
});

function handleAdminLogout() {
  localStorage.removeItem('cw_admin_token');
  localStorage.removeItem('cw_admin_user');
  void router.replace('/login');
}

onMounted(async () => {
  if (!localStorage.getItem('cw_admin_token')) return;
  try {
    const res: any = await adminApi.get('/admin/overview');
    if (res?.code === 0 && res.data) {
      pendingCount.value = Number(res.data.pendingAudits || 0);
    }
  } catch {
    // ignore
  }
});

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

async function exportReport() {
  const [ovRes, wRes, oRes, lRes]: any[] = await Promise.all([
    adminApi.get('/admin/overview').catch(() => null),
    adminApi.get('/admin/wallets').catch(() => null),
    adminApi.get('/admin/orders').catch(() => null),
    adminApi.get('/admin/ledger').catch(() => null)
  ]);

  const ov = ovRes?.code === 0 ? ovRes.data || {} : {};
  const wallets: any[] = wRes?.code === 0 ? wRes.data || [] : [];
  const orders: any[] = oRes?.code === 0 ? oRes.data || [] : [];
  const ledger: any[] = lRes?.code === 0 ? lRes.data || [] : [];

  const lines: string[] = [];
  lines.push('【一、平台核心经营指标】');
  lines.push(['时间范围', '导出时间', '注册创作者数', '全站作品数', '写作技能数', '集市商品数', '待审队列数', '账单流水条数'].map(csvCell).join(','));
  lines.push(
    [
      timeRange.value,
      new Date().toISOString(),
      wallets.length,
      ov.totalBooks ?? 0,
      ov.totalSkills ?? 0,
      ov.totalMarketItems ?? 0,
      ov.pendingAudits ?? 0,
      ledger.length
    ]
      .map(csvCell)
      .join(',')
  );

  lines.push('');
  lines.push('【二、创作者钱包明细】');
  lines.push(['用户ID', '笔名', '会员等级', '可用算力点', '累计充值(元)', '日更目标(字)', '首选模型'].map(csvCell).join(','));
  for (const w of wallets) {
    lines.push(
      [
        w.userId,
        w.nickname,
        w.tier,
        w.creditsBalance ?? 0,
        ((Number(w.totalRechargedFen || 0)) / 100).toFixed(2),
        w.dailyTargetWords ?? 4000,
        w.defaultModel || 'gemini-2.5-pro'
      ]
        .map(csvCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push('【三、集市交易订单流水】');
  lines.push(['订单号', '商品名称', '类型', '买家', '成交金额(元)', '平台抽成(元)', '状态', '时间'].map(csvCell).join(','));
  for (const o of orders) {
    lines.push(
      [
        o.orderNo,
        o.itemTitle,
        o.itemType,
        o.buyerName,
        ((Number(o.priceCents || 0)) / 100).toFixed(2),
        ((Number(o.platformFeeCents || 0)) / 100).toFixed(2),
        o.orderStatus,
        o.createdAt
      ]
        .map(csvCell)
        .join(',')
    );
  }

  const csv = '\uFEFF' + lines.join('\r\n');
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
  <NConfigProvider :theme-overrides="naiveThemeOverrides" :locale="zhCN" :date-locale="dateZhCN">
    <NMessageProvider>
      <NDialogProvider>
        <RouterView v-if="route.meta.public" />
        <div v-else class="h-screen w-screen overflow-hidden flex bg-[#FAF8F6] text-[#16181D]">
    <!-- 左侧独立后台导航栏 -->
    <aside class="hidden md:flex w-[224px] shrink-0 h-screen bg-white border-r border-[#EFEAE6] flex-col justify-between select-none">
      <div>
        <div class="h-14 px-4 flex items-center gap-2.5 border-b border-[#EFEAE6]">
          <div class="w-7 h-7 rounded-md bg-[#D6333F] flex items-center justify-center text-white shrink-0">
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
                ? 'bg-[#FDF2F2] text-[#D6333F] font-semibold'
                : 'text-[#5C606B] hover:bg-[#FAF8F6] hover:text-[#16181D] font-medium'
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
      <div class="p-3 border-t border-[#EFEAE6] space-y-2">
        <a
          href="http://localhost:5175/"
          target="_blank"
          class="px-3 py-1.5 rounded-lg border border-[#EFEAE6] hover:border-[#D6333F] text-xs font-medium text-[#5C606B] hover:text-[#D6333F] flex items-center justify-between transition-colors"
        >
          <span>创作者前台</span>
          <ExternalLink class="w-3.5 h-3.5" />
        </a>
        <button
          type="button"
          @click="handleAdminLogout"
          class="w-full px-3 py-1.5 rounded-lg border border-[#EFEAE6] hover:border-rose-300 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
        >
          退出管理员登录
        </button>
        <div class="px-3 py-2 rounded-lg bg-[#FAF8F6] border border-[#EFEAE6] flex items-center justify-between text-[11.5px] text-[#5C606B]">
          <div class="flex items-center gap-2">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            <span>服务运行正常</span>
          </div>
          <span class="font-mono text-[10.5px] text-[#8A8E99]">v2.4</span>
        </div>
      </div>
    </aside>

    <!-- 右侧主内容区 -->
    <div class="flex-1 flex flex-col h-screen overflow-hidden bg-[#FAF8F6]">
      <header class="h-14 shrink-0 bg-white border-b border-[#EFEAE6] px-4 sm:px-6 flex items-center justify-between">
        <div class="flex items-center gap-2 text-xs sm:text-sm">
          <span class="text-[#8A8E99]">运营控制台</span>
          <span class="text-[#D6D3C9]">/</span>
          <span class="font-serif font-bold text-[#16181D]">{{ currentPageTitle }}</span>
        </div>

        <div class="flex items-center gap-3">
          <div class="hidden sm:flex bg-[#F3F1EA] p-0.5 rounded-lg border border-[#EFEAE6] items-center text-xs font-medium">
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
                  ? 'bg-[#D6333F] text-white'
                  : 'text-[#5C606B] hover:text-[#16181D]'
              "
            >
              {{ t.label }}
            </button>
          </div>

          <button
            @click="exportReport"
            class="px-3 py-1.5 rounded-lg border border-[#EFEAE6] bg-white hover:bg-[#FAF8F6] text-[#16181D] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Download class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">导出报表</span>
          </button>

          <div class="flex items-center gap-2 pl-2 border-l border-[#EFEAE6]">
            <div class="w-7 h-7 rounded-md bg-[#FDF2F2] text-[#D6333F] font-semibold text-xs flex items-center justify-center border border-[#C7D2FE]">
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
    <nav class="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white border-t border-[#EFEAE6] grid grid-cols-4">
      <button
        v-for="item in mobileTabs"
        :key="item.path"
        @click="router.push(item.path)"
        class="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
        :class="route.path === item.path ? 'text-[#D6333F]' : 'text-[#8A8E99]'"
      >
        <component :is="item.icon" class="w-4 h-4" />
        <span>{{ item.label }}</span>
      </button>
      </nav>
        </div>
      </NDialogProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>
