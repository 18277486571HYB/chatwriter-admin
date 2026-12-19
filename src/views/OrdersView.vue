<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { Receipt } from 'lucide-vue-next';
import AdminPagination from '@/components/AdminPagination.vue';
import { adminApi } from '@/api/adminApi';

const orders = ref<any[]>([]);
const page = ref(1);
const size = 20;
const total = ref(0);
const loading = ref(false);
const totalOrdersCount = ref(0);
const totalGmv = ref(0);
const totalFee = ref(0);

async function loadOrders(targetPage = 1) {
  loading.value = true;
  try {
    const res: any = await adminApi.get('/admin/orders/page', { params: { page: targetPage, size } });
    if (res?.code === 0 && res.data) {
      orders.value = Array.isArray(res.data.items) ? res.data.items : [];
      total.value = Number(res.data.total || 0);
      page.value = Number(res.data.page || targetPage);
      if (res.data.summary) {
        totalOrdersCount.value = Number(res.data.summary.totalOrders || 0);
        totalGmv.value = Number(res.data.summary.totalGmvCents || 0);
        totalFee.value = Number(res.data.summary.totalPlatformFeeCents || 0);
      }
    }
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadOrders(1);
});
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-5">
    <div class="pb-4 border-b border-[#EFEAE6]">
      <h1 class="font-serif text-lg font-bold text-[#16181D]">集市订单与分账流水</h1>
      <p class="text-xs text-[#5C606B] mt-1">实时同步创作者前台下单记录、独家买断锁定与平台 15% 技术服务费分成</p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-white rounded-lg border border-[#EFEAE6] p-4">
        <div class="text-xs text-[#5C606B]">累计订单数</div>
        <div class="text-2xl font-bold text-[#16181D] mt-1.5 tabular-nums">{{ totalOrdersCount }} 笔</div>
      </div>
      <div class="bg-white rounded-lg border border-[#EFEAE6] p-4">
        <div class="text-xs text-[#5C606B]">集市成交总额</div>
        <div class="text-2xl font-bold text-[#D6333F] mt-1.5 tabular-nums">¥{{ (totalGmv / 100).toLocaleString() }}</div>
      </div>
      <div class="bg-white rounded-lg border border-[#EFEAE6] p-4">
        <div class="text-xs text-[#5C606B]">平台分成收入 (15%)</div>
        <div class="text-2xl font-bold text-emerald-800 mt-1.5 tabular-nums">¥{{ (totalFee / 100).toLocaleString() }}</div>
      </div>
    </div>

    <div class="bg-white rounded-lg border border-[#EFEAE6] overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-[#FAF8F6] border-b border-[#EFEAE6] text-[#5C606B]">
            <tr>
              <th class="px-4 py-3 font-semibold">订单号</th>
              <th class="px-4 py-3 font-semibold">资产标题</th>
              <th class="px-4 py-3 font-semibold">买家</th>
              <th class="px-4 py-3 font-semibold">成交额</th>
              <th class="px-4 py-3 font-semibold">平台分成</th>
              <th class="px-4 py-3 font-semibold">状态</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#F1EFEA]">
            <tr v-for="o in orders" :key="o.id" class="hover:bg-[#FAF8F6]">
              <td class="px-4 py-3 font-mono text-[#5C606B]">{{ o.orderNo }}</td>
              <td class="px-4 py-3 font-medium text-[#16181D]">{{ o.itemTitle }}</td>
              <td class="px-4 py-3 text-[#5C606B]">{{ o.buyerName || o.buyerUserId }}</td>
              <td class="px-4 py-3 font-semibold text-[#16181D] tabular-nums">
                ¥{{ ((o.priceCents || 0) / 100).toLocaleString() }}
              </td>
              <td class="px-4 py-3 text-emerald-800 font-semibold tabular-nums">
                ¥{{ ((o.platformFeeCents || 0) / 100).toLocaleString() }}
              </td>
              <td class="px-4 py-3">
                <span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-medium">
                  {{ o.orderStatus }}
                </span>
              </td>
            </tr>
            <tr v-if="orders.length === 0">
              <td colspan="6" class="px-4 py-10 text-center text-[#8A8E99]">
                <Receipt class="w-5 h-5 mx-auto mb-1 opacity-50" />
                暂无集市订单，在前台创作集市购买后将实时出现在这里。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <AdminPagination :page="page" :size="size" :total="total" :loading="loading" @update:page="loadOrders" />
    </div>
  </div>
</template>
