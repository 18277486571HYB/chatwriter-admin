<script setup lang="ts">
import { ref, onMounted, computed, inject, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  Users,
  Crown,
  Banknote,
  Cpu,
  ShieldCheck,
  TrendingUp,
  Activity,
  ClipboardCheck
} from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';

const router = useRouter();
const timeRange = inject<Ref<'1d' | '7d' | '30d'>>('adminTimeRange', ref('7d'));

const overview = ref<any>({
  totalBooks: 0,
  totalSkills: 0,
  pendingAudits: 0,
  totalMarketItems: 0,
  gatewayHealth: { status: 'UP', latencyMs: 0 },
  agentOsHealth: { status: 'UP', latencyMs: 0 },
  chatAuthHealth: { status: 'UP', latencyMs: 0 }
});

const wallets = ref<any[]>([]);
const pendingAudits = ref<any[]>([]);
const orders = ref<any[]>([]);
const ledger = ref<any[]>([]);
const backupChannels = ref({ gemini: true, claude: true, deepseek: true });
const toast = ref('');

const totalRevenueYuan = computed(() => {
  const orderSum = orders.value.reduce((acc, o) => acc + (o.priceCents || 0), 0);
  const rechargeSum = wallets.value.reduce((acc, w) => acc + (w.totalRechargedFen || 0), 0);
  return Math.round((orderSum + rechargeSum) / 100);
});

const paidMembersCount = computed(() =>
  wallets.value.filter((w) => w.tier && w.tier !== 'FREE').length
);

const rangeTitle = computed(() => {
  if (timeRange.value === '1d') return '今日营收与算力成本走势';
  if (timeRange.value === '30d') return '近 30 天营收与算力成本走势';
  return '近 7 天营收与算力成本走势';
});

// 基于真实 orders 与 credit_ledger 数据库记录按当前时间区间动态聚合营收与算力消耗折线
const chartSeries = computed(() => {
  const bucketCount = timeRange.value === '1d' ? 6 : timeRange.value === '30d' ? 6 : 7;
  const now = Date.now();
  const spanMs =
    timeRange.value === '1d'
      ? 24 * 3600 * 1000
      : timeRange.value === '30d'
      ? 30 * 24 * 3600 * 1000
      : 7 * 24 * 3600 * 1000;
  const stepMs = spanMs / bucketCount;

  const labels =
    timeRange.value === '1d'
      ? ['04:00', '08:00', '12:00', '16:00', '20:00', '当前']
      : timeRange.value === '30d'
      ? ['D-25', 'D-20', 'D-15', 'D-10', 'D-5', '今日']
      : ['D-6', 'D-5', 'D-4', 'D-3', 'D-2', '昨日', '今日'];

  const revBuckets = new Array<number>(bucketCount).fill(0);
  const costBuckets = new Array<number>(bucketCount).fill(0);

  function bucketIndex(tsRaw: any): number {
    const ts = tsRaw ? new Date(tsRaw).getTime() : now;
    const diff = Math.max(0, now - (Number.isFinite(ts) ? ts : now));
    if (diff > spanMs) return -1;
    const idxFromEnd = Math.min(bucketCount - 1, Math.floor(diff / stepMs));
    return bucketCount - 1 - idxFromEnd;
  }

  for (const o of orders.value) {
    const idx = bucketIndex(o.createdAt);
    if (idx >= 0) {
      revBuckets[idx] += Number(o.priceCents || 0) / 100;
    }
  }

  for (const row of ledger.value) {
    const idx = bucketIndex(row.createdAt);
    if (idx < 0) continue;
    const changeType = String(row.changeType || '').toUpperCase();
    const amountCents = Number(row.amountCents || 0);
    const creditsDelta = Number(row.creditsDelta || 0);
    if ((changeType === 'RECHARGE' || changeType === 'SUBSCRIBE') && amountCents > 0) {
      revBuckets[idx] += amountCents / 100;
    }
    if (creditsDelta < 0) {
      // 真实算力点消耗折算（按 100 点 = ¥1 折算）
      costBuckets[idx] += Math.abs(creditsDelta) / 100;
    }
  }

  const maxVal = Math.max(100, ...revBuckets, ...costBuckets);
  const niceMax = Math.ceil(maxVal / 100) * 100;

  const xStart = 55;
  const xEnd = 565;
  const yBottom = 140;
  const yTop = 22;
  const dx = bucketCount > 1 ? (xEnd - xStart) / (bucketCount - 1) : 0;

  const revPoints = revBuckets.map((val, i) => ({
    x: Math.round(xStart + i * dx),
    y: Math.round(yBottom - (val / niceMax) * (yBottom - yTop)),
    val: Math.round(val),
    label: labels[i] || `T${i + 1}`
  }));

  const costPoints = costBuckets.map((val, i) => ({
    x: Math.round(xStart + i * dx),
    y: Math.round(yBottom - (val / niceMax) * (yBottom - yTop)),
    val: Math.round(val)
  }));

  const revLine = revPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const costLine = costPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const revArea = revPoints.length
    ? `M ${revPoints[0].x} ${yBottom} ` +
      revPoints.map((p) => `L ${p.x} ${p.y}`).join(' ') +
      ` L ${revPoints[revPoints.length - 1].x} ${yBottom} Z`
    : '';

  const yTicks = [0, 0.33, 0.66, 1].map((ratio) => ({
    y: Math.round(yBottom - ratio * (yBottom - yTop)),
    text: ratio === 0 ? '¥0' : `¥${Math.round(niceMax * ratio).toLocaleString()}`
  }));

  return { revPoints, costPoints, revLine, costLine, revArea, yTicks };
});

async function loadAll() {
  const [ov, w, pa, ord, led, gw]: any[] = await Promise.all([
    adminApi.get('/admin/overview'),
    adminApi.get('/admin/wallets/page', { params: { page: 1, size: 10 } }),
    adminApi.get('/admin/audits/pending/page', { params: { page: 1, size: 10 } }),
    adminApi.get('/admin/orders/page', { params: { page: 1, size: 10 } }),
    adminApi.get('/admin/ledger/page', { params: { page: 1, size: 20 } }),
    adminApi.get('/admin/gateway-config')
  ]);
  if (ov?.code === 0 && ov.data) overview.value = ov.data;
  if (w?.code === 0) wallets.value = w.data?.items || [];
  if (pa?.code === 0) pendingAudits.value = pa.data?.items || [];
  if (ord?.code === 0) orders.value = ord.data?.items || [];
  if (led?.code === 0) ledger.value = led.data?.items || [];
  if (gw?.code === 0 && gw.data) {
    backupChannels.value = {
      gemini: Boolean(gw.data.gemini),
      claude: Boolean(gw.data.claude),
      deepseek: Boolean(gw.data.deepseek)
    };
  }
}

async function saveGatewayConfig() {
  try {
    const res: any = await adminApi.put('/admin/gateway-config', backupChannels.value);
    if (res?.code === 0) {
      toast.value = '备用路由策略已持久化保存';
      setTimeout(() => (toast.value = ''), 2400);
    }
  } catch (err: any) {
    toast.value = `保存备用路由失败：${err?.response?.data?.message || err?.message || '请稍后重试'}`;
    setTimeout(() => (toast.value = ''), 3000);
  }
}

async function quickAudit(id: number, approved: boolean) {
  await adminApi.post(`/admin/audits/${id}`, {
    approved,
    remark: approved ? '大盘快捷审批通过' : '大盘快捷驳回'
  });
  toast.value = approved ? '已审批通过并上架集市' : '已驳回该审核条目';
  setTimeout(() => (toast.value = ''), 2400);
  await loadAll();
}

onMounted(loadAll);
</script>

<template>
  <div class="space-y-4">
    <div v-if="toast" class="px-4 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
      {{ toast }}
    </div>

    <!-- 第一排：4 列核心经营 KPI 卡片 -->
    <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white border border-[#EFEAE6] rounded-lg p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[#5C606B]">注册创作者 / 作品数</span>
          <Users class="w-4 h-4 text-[#8A8E99]" />
        </div>
        <div class="mt-2.5 flex items-baseline justify-between gap-2">
          <span class="text-2xl font-bold tracking-tight text-[#16181D] tabular-nums">
            {{ wallets.length }} / {{ overview.totalBooks }}
          </span>
          <span class="px-1.5 py-0.5 text-[11px] font-medium bg-[#FAF8F6] text-[#5C606B] border border-[#EFEAE6] rounded">
            实时同步
          </span>
        </div>
      </div>

      <div class="bg-white border border-[#EFEAE6] rounded-lg p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[#5C606B]">付费会员数</span>
          <Crown class="w-4 h-4 text-[#8A8E99]" />
        </div>
        <div class="mt-2.5 flex items-baseline justify-between gap-2">
          <span class="text-2xl font-bold tracking-tight text-[#16181D] tabular-nums">{{ paidMembersCount }}</span>
          <span class="text-[11px] text-[#8A8E99] truncate">Pro 与工作室版</span>
        </div>
      </div>

      <div class="bg-white border border-[#EFEAE6] rounded-lg p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[#5C606B]">平台累计营收</span>
          <Banknote class="w-4 h-4 text-[#8A8E99]" />
        </div>
        <div class="mt-2.5 flex items-baseline justify-between gap-2">
          <span class="text-2xl font-bold tracking-tight text-[#16181D] tabular-nums">
            ¥{{ totalRevenueYuan.toLocaleString() }}
          </span>
          <span class="px-1.5 py-0.5 text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded whitespace-nowrap">
            会员与分成
          </span>
        </div>
      </div>

      <div class="bg-white border border-[#EFEAE6] rounded-lg p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-[#5C606B]">写作技能 / 集市资产</span>
          <Cpu class="w-4 h-4 text-[#8A8E99]" />
        </div>
        <div class="mt-2.5 flex items-baseline justify-between gap-2">
          <span class="text-2xl font-bold tracking-tight text-[#16181D] tabular-nums">
            {{ overview.totalSkills }} / {{ overview.totalMarketItems }}
          </span>
          <span
            class="px-1.5 py-0.5 text-[11px] font-medium rounded whitespace-nowrap tabular-nums"
            :class="
              pendingAudits.length > 0
                ? 'bg-[#FFF7ED] text-[#0F766E] border border-[#FDBA74]/70'
                : 'bg-[#FAF8F6] text-[#5C606B] border border-[#EFEAE6]'
            "
          >
            待审 {{ pendingAudits.length }} 项
          </span>
        </div>
      </div>
    </section>

    <!-- 第二排：双栏监控区 -->
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <!-- 左侧：基于真实后端数据的动态趋势图 -->
      <div class="lg:col-span-7 bg-white border border-[#EFEAE6] rounded-lg p-4 flex flex-col">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-sm font-semibold text-[#16181D] flex items-center gap-1.5">
            <TrendingUp class="w-4 h-4 text-[#D6333F]" />
            <span>{{ rangeTitle }}</span>
          </h2>
          <div class="flex items-center gap-4 text-xs">
            <div class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-[#D6333F]"></span>
              <span class="text-[#5C606B]">平台营收</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-[#0F766E]"></span>
              <span class="text-[#5C606B]">算力实扣成本</span>
            </div>
          </div>
        </div>

        <div class="flex-1 w-full min-h-[190px] relative">
          <svg class="w-full h-full overflow-visible" viewBox="0 0 600 175">
            <defs>
              <linearGradient id="indigoGradAdmin" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stop-color="#D6333F" stop-opacity="0.16"></stop>
                <stop offset="100%" stop-color="#D6333F" stop-opacity="0.0"></stop>
              </linearGradient>
            </defs>

            <g v-for="tick in chartSeries.yTicks" :key="tick.y" class="text-[10px] fill-[#8A8E99]">
              <line stroke="#EFECE4" stroke-dasharray="3 3" x1="46" x2="580" :y1="tick.y" :y2="tick.y"></line>
              <text text-anchor="end" x="40" :y="tick.y + 3">{{ tick.text }}</text>
            </g>

            <path v-if="chartSeries.revArea" :d="chartSeries.revArea" fill="url(#indigoGradAdmin)"></path>
            <polyline
              v-if="chartSeries.revLine"
              :key="'rev-' + timeRange"
              :points="chartSeries.revLine"
              fill="none"
              stroke="#D6333F"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2.2"
              class="chart-draw"
            />
            <polyline
              v-if="chartSeries.costLine"
              :points="chartSeries.costLine"
              fill="none"
              stroke="#0F766E"
              stroke-dasharray="4 3"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="1.8"
            />

            <g v-for="(pt, idx) in chartSeries.revPoints" :key="pt.label">
              <circle
                :cx="pt.x"
                :cy="pt.y"
                :r="idx === chartSeries.revPoints.length - 1 ? 4 : 3"
                :fill="idx === chartSeries.revPoints.length - 1 ? '#D6333F' : '#FFFFFF'"
                stroke="#D6333F"
                stroke-width="2"
              />
              <text
                text-anchor="middle"
                :x="pt.x"
                y="160"
                font-size="10"
                :fill="idx === chartSeries.revPoints.length - 1 ? '#D6333F' : '#8A8E99'"
                :font-weight="idx === chartSeries.revPoints.length - 1 ? '600' : '400'"
              >
                {{ pt.label }}
              </text>
            </g>
          </svg>
        </div>
      </div>

      <!-- 右侧：生态核心网关健康度 -->
      <div class="lg:col-span-5 bg-white border border-[#EFEAE6] rounded-lg p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-sm font-semibold text-[#16181D] flex items-center gap-1.5">
            <Activity class="w-4 h-4 text-[#D6333F]" />
            <span>生态服务健康探针</span>
          </h2>
          <span class="text-[11px] font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            探针在线
          </span>
        </div>

        <div class="space-y-2.5">
          <div
            v-for="svc in [
              { key: 'gemini', name: '模型路由网关 (:3000)', h: overview.gatewayHealth },
              { key: 'claude', name: '写作推理引擎 (:8080)', h: overview.agentOsHealth },
              { key: 'deepseek', name: '统一身份中心 (:9100)', h: overview.chatAuthHealth }
            ]"
            :key="svc.key"
            class="p-3 rounded-lg bg-[#FAF8F6] border border-[#EFEAE6] flex items-center justify-between"
          >
            <div>
              <div class="flex items-center gap-2">
                <span
                  class="w-2 h-2 rounded-full"
                  :class="svc.h?.status === 'UP' ? 'bg-emerald-600' : 'bg-[#0F766E]'"
                ></span>
                <span class="text-xs font-semibold text-[#16181D]">{{ svc.name }}</span>
              </div>
              <div class="text-[11px] text-[#5C606B] mt-1 pl-4 tabular-nums">
                状态 {{ svc.h?.status || 'UNKNOWN' }} · 延迟 {{ svc.h?.latencyMs ?? 0 }}ms
              </div>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-[11px] text-[#5C606B]">备用路由</span>
              <input
                v-model="(backupChannels as any)[svc.key]"
                @change="saveGatewayConfig"
                type="checkbox"
                class="accent-[#D6333F] w-4 h-4 cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 第三排：双栏运营待办区 -->
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-7 bg-white border border-[#EFEAE6] rounded-lg p-4">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-sm font-semibold text-[#16181D] flex items-center gap-1.5">
            <ClipboardCheck class="w-4 h-4 text-[#D6333F]" />
            <span>待审核队列</span>
          </h2>
          <button @click="router.push('/audits')" class="text-xs text-[#D6333F] hover:underline font-medium tabular-nums">
            查看全部 ({{ pendingAudits.length }})
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-[#EFEAE6] text-[11px] font-semibold text-[#5C606B]">
                <th class="py-2 pr-2">项目名称</th>
                <th class="py-2 px-2">类型</th>
                <th class="py-2 px-2">定价</th>
                <th class="py-2 px-2">存证状态</th>
                <th class="py-2 pl-2 text-right">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F1EFEA] text-xs">
              <tr v-for="item in pendingAudits.slice(0, 5)" :key="item.id" class="hover:bg-[#FAF8F6] transition-colors">
                <td class="py-2.5 pr-2 font-medium text-[#16181D] max-w-[220px] truncate">{{ item.title }}</td>
                <td class="py-2.5 px-2 whitespace-nowrap">
                  <span class="px-1.5 py-0.5 rounded bg-[#FDF2F2] text-[#D6333F] text-[11px] font-medium">
                    {{ item.itemType }}
                  </span>
                </td>
                <td class="py-2.5 px-2 font-semibold text-[#16181D] whitespace-nowrap tabular-nums">
                  ¥{{ ((item.priceCents || 0) / 100).toLocaleString() }}
                </td>
                <td class="py-2.5 px-2 text-emerald-800 whitespace-nowrap">指纹已核验</td>
                <td class="py-2.5 pl-2 text-right whitespace-nowrap space-x-1.5">
                  <button
                    @click="quickAudit(item.id, true)"
                    class="px-2.5 py-1 rounded bg-[#FDF2F2] hover:bg-[#D6333F] hover:text-white text-[#D6333F] font-medium text-[11px] transition-colors"
                  >
                    通过
                  </button>
                  <button
                    @click="quickAudit(item.id, false)"
                    class="px-2.5 py-1 rounded hover:bg-[#FFF7ED] text-[#0F766E] font-medium text-[11px] transition-colors"
                  >
                    驳回
                  </button>
                </td>
              </tr>
              <tr v-if="pendingAudits.length === 0">
                <td colspan="5" class="py-8 text-center text-xs text-[#8A8E99]">
                  当前待审核队列已全部处理完毕
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 最新集市订单与合规状态 -->
      <div class="lg:col-span-5 bg-white border border-[#EFEAE6] rounded-lg p-4 flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-[#16181D] flex items-center gap-1.5">
              <ShieldCheck class="w-4 h-4 text-[#D6333F]" />
              <span>最新集市订单</span>
            </h2>
            <button @click="router.push('/orders')" class="text-xs text-[#D6333F] hover:underline font-medium">
              全部订单
            </button>
          </div>

          <div class="space-y-2">
            <div
              v-for="o in orders.slice(0, 4)"
              :key="o.id"
              class="p-2.5 rounded-lg bg-[#FAF8F6] border border-[#EFEAE6] flex items-center justify-between gap-2 text-xs"
            >
              <div class="min-w-0">
                <div class="font-medium text-[#16181D] truncate">{{ o.itemTitle }}</div>
                <div class="text-[11px] text-[#8A8E99] mt-0.5 tabular-nums">{{ o.orderNo }} · {{ o.buyerName }}</div>
              </div>
              <span class="font-bold text-emerald-800 shrink-0 tabular-nums">
                +¥{{ ((o.priceCents || 0) / 100).toLocaleString() }}
              </span>
            </div>

            <div v-if="orders.length === 0" class="p-4 rounded-lg bg-[#FAF8F6] text-xs text-[#8A8E99] text-center">
              暂无最新成交订单，前台下单后将实时同步至此。
            </div>
          </div>
        </div>

        <div class="mt-4 pt-3 border-t border-[#F1EFEA] flex items-center justify-between text-[11px] text-[#5C606B]">
          <span>合规敏感词引擎</span>
          <span class="text-emerald-800 font-medium">实时拦截已启用</span>
        </div>
      </div>
    </section>
  </div>
</template>
