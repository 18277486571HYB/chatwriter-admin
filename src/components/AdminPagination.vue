<script setup lang="ts">
import { computed } from 'vue';
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';

const props = withDefaults(
  defineProps<{
    page: number;
    size: number;
    total: number;
    loading?: boolean;
  }>(),
  {
    loading: false
  }
);

const emit = defineEmits<{
  (e: 'update:page', page: number): void;
}>();

const totalPages = computed(() => Math.max(1, Math.ceil(Math.max(0, props.total) / Math.max(1, props.size))));

function go(next: number) {
  if (props.loading) return;
  const clamped = Math.max(1, Math.min(totalPages.value, next));
  if (clamped !== props.page) {
    emit('update:page', clamped);
  }
}
</script>

<template>
  <div
    v-if="total > 0"
    class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-t border-[#EFEAE6] bg-[#FAF8F6]/60 text-[11.5px] text-[#5C606B]"
  >
    <span class="tabular-nums">共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
    <div class="flex items-center gap-1.5">
      <button
        type="button"
        :disabled="loading || page <= 1"
        @click="go(page - 1)"
        class="h-7 px-2.5 rounded-md border border-[#E5E0D8] bg-white hover:border-[#D6333F] hover:text-[#D6333F] inline-flex items-center gap-0.5 transition-colors disabled:opacity-40 disabled:pointer-events-none"
      >
        <ChevronLeft class="w-3.5 h-3.5" /> 上一页
      </button>
      <button
        type="button"
        :disabled="loading || page >= totalPages"
        @click="go(page + 1)"
        class="h-7 px-2.5 rounded-md border border-[#E5E0D8] bg-white hover:border-[#D6333F] hover:text-[#D6333F] inline-flex items-center gap-0.5 transition-colors disabled:opacity-40 disabled:pointer-events-none"
      >
        下一页 <ChevronRight class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>
