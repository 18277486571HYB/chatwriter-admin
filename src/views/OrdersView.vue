<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { Receipt } from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';

const orders = ref<any[]>([]);

const totalGmv = computed(() => orders.value.reduce((acc, o) => acc + (o.priceCents || 0), 0));
const totalFee = computed(() => orders.value.reduce((acc, o) => acc + (o.platformFeeCents || 0), 0));

onMounted(async () => {
  const res: any = await adminApi.get('/admin/orders');
  if (res?.code === 0 && Array.isArray(res.data)) {
    orders.value = res.data;
  }
});
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-5">
    <div class="pb-4 border-b border-[#E2E6EF]">
      <h1 class="font-serif text-lg font-bold text-[#16181D]">集市订单与分账流水</h1>
      <p class="text-xs text-[#5C606B] mt-1">实时同步创作者前台下单记录、独家买断锁定与平台 15% 技术服务费分成</p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div class="bg-white rounded-lg border border-[#E2E6EF] p-4">
        <div class="text-xs text-[#5C606B]">累计订单数</div>
        <div class="text-2xl font-bold text-[#16181D] mt-1.5 tabular-nums">{{ orders.length }} 笔</div>
      </div>
      <div class="bg-white rounded-lg border border-[#E2E6EF] p-4">
        <div class="text-xs text-[#5C606B]">集市成交总额</div>
        <div class="text-2xl font-bold text-[#2563EB] mt-1.5 tabular-nums">¥{{ (totalGmv / 100).toLocaleString() }}</div>
      </div>
      <div class="bg-white rounded-lg border border-[#E2E6EF] p-4">
        <div class="text-xs text-[#5C606B]">平台分成收入 (15%)</div>
        <div class="text-2xl font-bold text-emerald-800 mt-1.5 tabular-nums">¥{{ (totalFee / 100).toLocaleString() }}</div>
      </div>
    </div>

    <div class="bg-white rounded-lg border border-[#E2E6EF] overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-[#F2F4F8] border-b border-[#E2E6EF] text-[#5C606B]">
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
            <tr v-for="o in orders" :key="o.id" class="hover:bg-[#F2F4F8]">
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
    </div>
  </div>
</template>
