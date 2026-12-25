<script setup lang="ts">
import { ref, onMounted, watch, inject, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { Banknote, Users, TrendingUp, Cpu, ShieldCheck, ArrowRight } from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';

const router = useRouter();
const timeRange = inject<Ref<'1d' | '7d' | '30d'>>('adminTimeRange', ref('30d'));

const bi = ref<any>({
  days: 30,
  totalUsers: 0,
  gmvFen: 0,
  refundedFen: 0,
  paidOrderCount: 0,
  payingUsers: 0,
  estimatedCostFen: 0,
  grossProfitFen: 0,
  grossMarginPct: 0,
  totalInputTokens: 0,
  totalOutputTokens: 0,
  totalConsumedCredits: 0,
  payConversionRatePct: 0,
  funnel: [],
  topModels: []
});

const overview = ref<any>({
  totalBooks: 0,
  totalSkills: 0,
  pendingAudits: 0,
  gatewayHealth: { status: 'UP', latencyMs: 0 },
  agentOsHealth: { status: 'UP', latencyMs: 0 },
  chatAuthHealth: { status: 'UP', latencyMs: 0 }
});

function yuan(fen: number) {
  return `¥${((Number(fen || 0)) / 100).toFixed(2)}`;
}

function rangeDays() {
  if (timeRange.value === '1d') return 1;
  if (timeRange.value === '7d') return 7;
  return 30;
}

async function loadData() {
  const [ovRes, biRes]: any[] = await Promise.all([
    adminApi.get('/admin/overview').catch(() => null),
    adminApi.get('/admin/analytics/commercial', { params: { days: rangeDays() } }).catch(() => null)
  ]);
  if (ovRes?.code === 0 && ovRes.data) overview.value = ovRes.data;
  if (biRes?.code === 0 && biRes.data) bi.value = biRes.data;
}

function funnelBarWidth(count: number): string {
  const max = Math.max(1, ...(bi.value.funnel || []).map((f: any) => Number(f.count || 0)));
  return `${Math.max(4, Math.round((Number(count || 0) / max) * 100))}%`;
}

watch(timeRange, () => {
  void loadData();
});

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="max-w-7xl mx-auto space-y-5">
    <!-- 核心商业指标卡 -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4 space-y-1">
        <div class="text-xs text-[#71717A] flex items-center justify-between">
          <span>周期真实 GMV</span>
          <Banknote class="w-4 h-4 text-[#D6333F]" />
        </div>
        <div class="text-2xl font-bold text-[#16181D] tabular-nums">{{ yuan(bi.gmvFen) }}</div>
        <div class="text-[11px] text-[#8A8E99] tabular-nums">已付 {{ bi.paidOrderCount }} 单 · 退款 {{ yuan(bi.refundedFen) }}</div>
      </div>

      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4 space-y-1">
        <div class="text-xs text-[#71717A] flex items-center justify-between">
          <span>估算模型 Token 成本</span>
          <Cpu class="w-4 h-4 text-amber-600" />
        </div>
        <div class="text-2xl font-bold text-[#16181D] tabular-nums">{{ yuan(bi.estimatedCostFen) }}</div>
        <div class="text-[11px] text-[#8A8E99] tabular-nums">
          入 {{ Number(bi.totalInputTokens).toLocaleString() }} / 出 {{ Number(bi.totalOutputTokens).toLocaleString() }} tok
        </div>
      </div>

      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4 space-y-1">
        <div class="text-xs text-[#71717A] flex items-center justify-between">
          <span>估算毛利 / 毛利率</span>
          <TrendingUp class="w-4 h-4 text-emerald-600" />
        </div>
        <div class="text-2xl font-bold text-emerald-700 tabular-nums">{{ yuan(bi.grossProfitFen) }}</div>
        <div class="text-[11px] text-[#8A8E99] tabular-nums">毛利率 {{ bi.grossMarginPct }}%</div>
      </div>

      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4 space-y-1">
        <div class="text-xs text-[#71717A] flex items-center justify-between">
          <span>付费转化率</span>
          <Users class="w-4 h-4 text-sky-600" />
        </div>
        <div class="text-2xl font-bold text-[#16181D] tabular-nums">{{ bi.payConversionRatePct }}%</div>
        <div class="text-[11px] text-[#8A8E99] tabular-nums">付费 {{ bi.payingUsers }} 人 / 总 {{ bi.totalUsers }} 人</div>
      </div>
    </div>

    <!-- 商业转化漏斗 + Top 模型成本 -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-6 bg-white rounded-xl border border-[#EFEAE6] p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="font-serif text-base font-bold text-[#16181D]">商业化转化漏斗（近 {{ bi.days }} 天）</h2>
        </div>
        <div class="space-y-3">
          <div v-for="step in bi.funnel" :key="step.code" class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium text-[#16181D]">{{ step.stage }}</span>
              <span class="font-bold tabular-nums text-[#D6333F]">{{ step.count }}</span>
            </div>
            <div class="h-2.5 rounded-full bg-[#F4F1EC] overflow-hidden">
              <div class="h-full rounded-full bg-[#D6333F] transition-all" :style="{ width: funnelBarWidth(step.count) }" />
            </div>
          </div>
        </div>
      </div>

      <div class="lg:col-span-6 bg-white rounded-xl border border-[#EFEAE6] p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="font-serif text-base font-bold text-[#16181D]">Top 模型 Token 成本与消耗</h2>
          <button @click="router.push('/models')" class="text-xs text-[#D6333F] hover:underline flex items-center gap-1">
            配置单价 <ArrowRight class="w-3 h-3" />
          </button>
        </div>
        <div v-if="!bi.topModels?.length" class="py-10 text-center text-xs text-[#8A8E99]">暂无 AI Token 消耗数据</div>
        <table v-else class="w-full text-xs">
          <thead>
            <tr class="text-left text-[#8A8E99] border-b border-[#F1EFEA]">
              <th class="py-2">模型</th>
              <th class="py-2">调用</th>
              <th class="py-2">扣除点数</th>
              <th class="py-2 text-right">估算成本</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#F6F5F2]">
            <tr v-for="m in bi.topModels" :key="m.modelId">
              <td class="py-2 font-mono">{{ m.modelId }}</td>
              <td class="py-2 tabular-nums">{{ m.calls }}</td>
              <td class="py-2 tabular-nums">{{ m.consumedCredits }}</td>
              <td class="py-2 text-right font-semibold tabular-nums">{{ yuan(m.estimatedCostFen) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 系统健康状态与快捷入口 -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4 flex items-center justify-between text-xs">
        <div class="flex items-center gap-2"><ShieldCheck class="w-4 h-4 text-emerald-600" /> 统一认证中心</div>
        <span class="font-mono text-emerald-700">{{ overview.chatAuthHealth?.status || 'UP' }}</span>
      </div>
      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4 flex items-center justify-between text-xs">
        <div class="flex items-center gap-2"><Cpu class="w-4 h-4 text-emerald-600" /> Agent 调度引擎</div>
        <span class="font-mono text-emerald-700">{{ overview.agentOsHealth?.status || 'UP' }}</span>
      </div>
      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4 flex items-center justify-between text-xs">
        <div class="flex items-center gap-2"><Banknote class="w-4 h-4 text-[#D6333F]" /> 待审 / 支付运营</div>
        <div class="flex items-center gap-2">
          <button @click="router.push('/payments')" class="text-[#D6333F] hover:underline">支付配置</button>
          <button @click="router.push('/ops')" class="text-[#D6333F] hover:underline">商业运营</button>
        </div>
      </div>
    </div>
  </div>
</template>
