<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { CheckCircle, XCircle, ShieldCheck } from 'lucide-vue-next';
import AdminPagination from '@/components/AdminPagination.vue';
import { adminApi } from '@/api/adminApi';

const items = ref<any[]>([]);
const statusFilter = ref<'PENDING' | 'ALL'>('PENDING');
const page = ref(1);
const size = 20;
const total = ref(0);
const loading = ref(false);
const toast = ref('');

async function loadItems(targetPage = 1) {
  loading.value = true;
  try {
    const endpoint = statusFilter.value === 'PENDING' ? '/admin/audits/pending/page' : '/admin/market-items/page';
    const res: any = await adminApi.get(endpoint, { params: { page: targetPage, size } });
    if (res?.code === 0 && res.data) {
      items.value = Array.isArray(res.data.items) ? res.data.items : [];
      total.value = Number(res.data.total || 0);
      page.value = Number(res.data.page || targetPage);
    }
  } finally {
    loading.value = false;
  }
}

async function review(id: number, approved: boolean) {
  await adminApi.post(`/admin/audits/${id}`, {
    approved,
    remark: approved ? '版权存证与合规审核通过' : '请补充试阅内容后重新提交'
  });
  toast.value = approved ? '已批准上架至创作集市' : '已驳回该条目';
  setTimeout(() => (toast.value = ''), 2500);
  await loadItems();
}

onMounted(loadItems);
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[#EFEAE6]">
      <div>
        <h1 class="font-serif text-lg font-bold text-[#16181D]">内容与集市审核队列</h1>
        <p class="text-xs text-[#5C606B] mt-1">核验原创时间戳存证与合规内容，通过后立即上架至创作者前台</p>
      </div>
      <div class="flex items-center gap-1 bg-white p-1 rounded-lg border border-[#EFEAE6]">
        <button
          @click="
            statusFilter = 'PENDING';
            loadItems();
          "
          class="px-3 py-1.5 rounded-md text-xs font-medium transition-colors"
          :class="statusFilter === 'PENDING' ? 'bg-[#D6333F] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          待审核
        </button>
        <button
          @click="
            statusFilter = 'ALL';
            loadItems();
          "
          class="px-3 py-1.5 rounded-md text-xs font-medium transition-colors"
          :class="statusFilter === 'ALL' ? 'bg-[#D6333F] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          全部集市资产
        </button>
      </div>
    </div>

    <div v-if="toast" class="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
      {{ toast }}
    </div>

    <div v-if="items.length === 0" class="bg-white rounded-lg border border-[#EFEAE6] py-12 text-center text-xs text-[#8A8E99]">
      当前没有待审核条目
    </div>

    <div class="space-y-2.5">
      <div
        v-for="item in items"
        :key="item.id"
        class="bg-white rounded-lg border border-[#EFEAE6] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2 py-0.5 rounded bg-[#FDF2F2] text-[#D6333F] text-[10.5px] font-medium">{{ item.itemType }}</span>
            <span
              class="px-2 py-0.5 rounded text-[10.5px] font-medium"
              :class="
                item.auditStatus === 'APPROVED'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : item.auditStatus === 'REJECTED'
                  ? 'bg-[#FFF7ED] text-[#C2410C] border border-[#FDBA74]/70'
                  : 'bg-[#FAF8F6] text-[#5C606B] border border-[#EFEAE6]'
              "
            >
              {{ item.auditStatus }}
            </span>
            <h3 class="font-serif text-sm font-bold text-[#16181D]">{{ item.title }}</h3>
          </div>
          <p class="text-xs text-[#5C606B]">{{ item.summary }}</p>
          <div class="text-[11px] text-[#8A8E99] flex flex-wrap items-center gap-3 tabular-nums">
            <span>创作者：{{ item.sellerName }}</span>
            <span>定价：¥{{ ((item.priceCents || 0) / 100).toLocaleString() }}</span>
            <span class="flex items-center gap-1 font-mono">
              <ShieldCheck class="w-3.5 h-3.5 text-[#D6333F]" /> 指纹：{{ (item.contentSha256 || '').slice(0, 16) }}...
            </span>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            v-if="item.auditStatus !== 'APPROVED'"
            @click="review(item.id, true)"
            class="px-3.5 py-2 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium flex items-center gap-1 transition-colors"
          >
            <CheckCircle class="w-3.5 h-3.5" /> 通过上架
          </button>
          <button
            v-if="item.auditStatus !== 'REJECTED'"
            @click="review(item.id, false)"
            class="px-3.5 py-2 rounded-lg border border-[#FDBA74] bg-[#FFF7ED] hover:bg-[#FFEDD5] text-[#C2410C] text-xs font-medium flex items-center gap-1 transition-colors"
          >
            <XCircle class="w-3.5 h-3.5" /> 驳回下架
          </button>
        </div>
      </div>
    </div>
    <div v-if="total > 0" class="bg-white rounded-lg border border-[#EFEAE6] overflow-hidden">
      <AdminPagination :page="page" :size="size" :total="total" :loading="loading" @update:page="loadItems" />
    </div>
  </div>
</template>
