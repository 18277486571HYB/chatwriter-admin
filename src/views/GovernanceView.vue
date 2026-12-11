<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { Users, BookOpen, Wand2, PlusCircle } from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';

const activeTab = ref<'wallets' | 'books' | 'skills'>('wallets');
const wallets = ref<any[]>([]);
const books = ref<any[]>([]);
const skills = ref<any[]>([]);
const toast = ref('');

function showToast(msg: string) {
  toast.value = msg;
  setTimeout(() => (toast.value = ''), 2500);
}

async function loadAll() {
  const [w, b, s]: any[] = await Promise.all([
    adminApi.get('/admin/wallets'),
    adminApi.get('/admin/books'),
    adminApi.get('/admin/skills')
  ]);
  if (w?.code === 0) wallets.value = w.data || [];
  if (b?.code === 0) books.value = b.data || [];
  if (s?.code === 0) skills.value = s.data || [];
}

async function grantCredits(walletId: number) {
  await adminApi.post(`/admin/wallets/${walletId}/adjust`, { delta: 5000, remark: '运营后台赠送创作者算力激励' });
  showToast('已成功发放 +5,000 算力点');
  await loadAll();
}

async function toggleSkill(skillId: number) {
  await adminApi.post(`/admin/skills/${skillId}/toggle`);
  showToast('写作技能启停状态已更新');
  await loadAll();
}

onMounted(loadAll);
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[#E2E6EF]">
      <div>
        <h1 class="font-serif text-lg font-bold text-[#16181D]">用户钱包、作品与技能治理</h1>
        <p class="text-xs text-[#5C606B] mt-1">创作者算力激励发放、全站作品巡检与技能启停管控</p>
      </div>
      <div class="flex items-center gap-1 bg-white p-1 rounded-lg border border-[#E2E6EF]">
        <button
          @click="activeTab = 'wallets'"
          class="px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors tabular-nums"
          :class="activeTab === 'wallets' ? 'bg-[#2563EB] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          <Users class="w-3.5 h-3.5" /> 创作者钱包 ({{ wallets.length }})
        </button>
        <button
          @click="activeTab = 'books'"
          class="px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors tabular-nums"
          :class="activeTab === 'books' ? 'bg-[#2563EB] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          <BookOpen class="w-3.5 h-3.5" /> 全站作品 ({{ books.length }})
        </button>
        <button
          @click="activeTab = 'skills'"
          class="px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors tabular-nums"
          :class="activeTab === 'skills' ? 'bg-[#2563EB] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          <Wand2 class="w-3.5 h-3.5" /> 技能管控 ({{ skills.length }})
        </button>
      </div>
    </div>

    <div v-if="toast" class="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
      {{ toast }}
    </div>

    <!-- Wallets -->
    <div v-if="activeTab === 'wallets'" class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div
        v-for="w in wallets"
        :key="w.id"
        class="bg-white rounded-lg border border-[#E2E6EF] p-4 flex items-center justify-between gap-3"
      >
        <div>
          <div class="flex items-center gap-2">
            <span class="font-serif text-sm font-bold text-[#16181D]">{{ w.nickname }}</span>
            <span class="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] text-[10.5px] font-medium">{{ w.tier }}</span>
          </div>
          <div class="text-xs text-[#5C606B] mt-1 tabular-nums">
            ID: {{ w.userId }} · 余额 <strong class="text-[#16181D]">{{ Number(w.creditsBalance).toLocaleString() }}</strong> 点
          </div>
        </div>
        <button
          @click="grantCredits(w.id)"
          class="px-3 py-1.5 rounded-lg bg-[#F2F4F8] border border-[#E2E6EF] hover:border-[#2563EB] text-[#2563EB] text-xs font-medium flex items-center gap-1 shrink-0 transition-colors tabular-nums"
        >
          <PlusCircle class="w-3.5 h-3.5" /> +5,000 点
        </button>
      </div>
    </div>

    <!-- Books -->
    <div v-else-if="activeTab === 'books'" class="bg-white rounded-lg border border-[#E2E6EF] overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-[#F2F4F8] border-b border-[#E2E6EF] text-[#5C606B]">
          <tr>
            <th class="px-4 py-3 font-semibold">作品名</th>
            <th class="px-4 py-3 font-semibold">载体定位</th>
            <th class="px-4 py-3 font-semibold">题材分类</th>
            <th class="px-4 py-3 font-semibold">总字数</th>
            <th class="px-4 py-3 font-semibold">状态</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[#F1EFEA]">
          <tr v-for="b in books" :key="b.id" class="hover:bg-[#F2F4F8]">
            <td class="px-4 py-3 font-serif font-semibold text-[#16181D]">{{ b.title }}</td>
            <td class="px-4 py-3 text-[#5C606B]">{{ b.positioning }}</td>
            <td class="px-4 py-3 text-[#5C606B]">{{ b.category }}</td>
            <td class="px-4 py-3 font-mono tabular-nums text-[#16181D]">{{ Number(b.totalWords || 0).toLocaleString() }}</td>
            <td class="px-4 py-3">
              <span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-medium">
                {{ b.status }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Skills -->
    <div v-else class="space-y-2.5">
      <div
        v-for="s in skills"
        :key="s.id"
        class="bg-white rounded-lg border border-[#E2E6EF] p-4 flex items-center justify-between gap-3"
      >
        <div>
          <div class="flex items-center gap-2">
            <span class="font-serif text-sm font-bold text-[#16181D]">{{ s.name }}</span>
            <span class="font-mono text-[11px] px-2 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB]">{{ s.slashCommand }}</span>
            <span class="text-[11px] text-[#8A8E99] tabular-nums">调用 {{ s.installCount }} 次</span>
          </div>
          <div class="text-xs text-[#5C606B] mt-1">{{ s.description }}</div>
        </div>
        <button
          @click="toggleSkill(s.id)"
          class="px-3.5 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors border"
          :class="
            s.enabled === 1
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
              : 'bg-[#F2F4F8] border-[#E2E6EF] text-[#5C606B] hover:border-[#2563EB]'
          "
        >
          {{ s.enabled === 1 ? '已启用（点击停用）' : '已停用（点击启用）' }}
        </button>
      </div>
    </div>
  </div>
</template>
