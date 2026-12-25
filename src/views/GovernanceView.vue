<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { Users, BookOpen, Wand2, PlusCircle, HardDrive, CheckCircle2, RefreshCw, Search } from 'lucide-vue-next';
import AdminPagination from '@/components/AdminPagination.vue';
import { adminApi } from '@/api/adminApi';
import { useAdminConfirm } from '@/composables/useAdminConfirm';

const { confirmAction } = useAdminConfirm();

const activeTab = ref<'wallets' | 'books' | 'skills' | 'storage'>('wallets');
const wallets = ref<any[]>([]);
const walletsTotal = ref(0);
const walletsPage = ref(1);
const books = ref<any[]>([]);
const booksTotal = ref(0);
const booksPage = ref(1);
const skills = ref<any[]>([]);
const skillsTotal = ref(0);
const skillsPage = ref(1);
const keyword = ref('');
const pageSize = 20;
const loadingTab = ref(false);
const storageStatus = ref<any>(null);
const switchingStorage = ref(false);
const toast = ref('');
const toastError = ref(false);

const storageModes = [
  {
    id: 'local',
    name: '本地文件系统 (Local)',
    desc: '按租户与作品目录落盘为纯文本 .txt，支持 AgentOS 直接 grep 检索，零外部依赖。',
    readyKey: 'localReady'
  },
  {
    id: 'minio',
    name: 'MinIO 对象存储',
    desc: '适合私有化集群与多节点水平扩展，按桶隔离管理百万级章节正文文档。',
    readyKey: 'minioConfigured'
  },
  {
    id: 'oss',
    name: '阿里云 OSS 对象存储',
    desc: '云端高可用对象存储，支持跨地域冗余与海量创作者高并发读写。',
    readyKey: 'ossConfigured'
  },
  {
    id: 'auto',
    name: '智能自动路由 (Auto)',
    desc: '自动优先选用已配置的 OSS / MinIO，未配置或远端异常时平滑降级至本地存储。',
    readyKey: 'localReady'
  }
] as const;

function showToast(msg: string, isError = false) {
  toast.value = msg;
  toastError.value = isError;
  setTimeout(() => {
    toast.value = '';
    toastError.value = false;
  }, 3000);
}

async function loadWallets(page = 1) {
  loadingTab.value = true;
  try {
    const res: any = await adminApi.get('/admin/wallets/page', {
      params: { keyword: keyword.value.trim() || undefined, page, size: pageSize }
    });
    if (res?.code === 0 && res.data) {
      wallets.value = res.data.items || [];
      walletsTotal.value = Number(res.data.total || 0);
      walletsPage.value = Number(res.data.page || page);
    }
  } finally {
    loadingTab.value = false;
  }
}

async function loadBooks(page = 1) {
  loadingTab.value = true;
  try {
    const res: any = await adminApi.get('/admin/books/page', {
      params: { keyword: keyword.value.trim() || undefined, page, size: pageSize }
    });
    if (res?.code === 0 && res.data) {
      books.value = res.data.items || [];
      booksTotal.value = Number(res.data.total || 0);
      booksPage.value = Number(res.data.page || page);
    }
  } finally {
    loadingTab.value = false;
  }
}

async function loadSkills(page = 1) {
  loadingTab.value = true;
  try {
    const res: any = await adminApi.get('/admin/skills/page', {
      params: { keyword: keyword.value.trim() || undefined, page, size: pageSize }
    });
    if (res?.code === 0 && res.data) {
      skills.value = res.data.items || [];
      skillsTotal.value = Number(res.data.total || 0);
      skillsPage.value = Number(res.data.page || page);
    }
  } finally {
    loadingTab.value = false;
  }
}

async function loadStorage() {
  const st: any = await adminApi.get('/admin/storage');
  if (st?.code === 0 && st.data) storageStatus.value = st.data;
}

async function loadCurrentTab(page = 1) {
  if (activeTab.value === 'wallets') return loadWallets(page);
  if (activeTab.value === 'books') return loadBooks(page);
  if (activeTab.value === 'skills') return loadSkills(page);
  return loadStorage();
}

async function loadAll() {
  await Promise.all([loadWallets(walletsPage.value), loadStorage()]);
}

watch(activeTab, () => {
  keyword.value = '';
  void loadCurrentTab(1);
});

async function switchStorageMode(mode: string) {
  switchingStorage.value = true;
  try {
    const res: any = await adminApi.put('/admin/storage', { mode });
    if (res?.code === 0 && res.data) {
      storageStatus.value = res.data;
      showToast(`章节存储引擎已切换为 ${res.data.configuredMode}（当前生效：${res.data.effectiveMode}）`);
    } else {
      showToast(res?.message || '切换存储模式失败', true);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '切换存储模式失败', true);
  } finally {
    switchingStorage.value = false;
  }
}

async function grantCredits(walletId: number) {
  await adminApi.post(`/admin/wallets/${walletId}/adjust`, { delta: 5000, remark: '运营后台赠送创作者算力激励' });
  showToast('已成功发放 +5,000 算力点');
  await loadAll();
}

async function toggleWalletFreeze(w: any) {
  const isFrozen = String(w.accountStatus || 'ACTIVE').toUpperCase() === 'FROZEN';
  const ok = await confirmAction({
    title: isFrozen ? '解冻账号确认' : '冻结账号确认',
    content: isFrozen
      ? `确定解冻创作者「${w.nickname}」账号并恢复正常使用吗？`
      : `确定冻结创作者「${w.nickname}」账号吗？冻结后将拦截其全部 AI 调用与付费操作。`,
    positiveText: isFrozen ? '确认解冻' : '确认冻结',
    type: isFrozen ? 'warning' : 'error'
  });
  if (!ok) return;
  await adminApi.post(`/admin/wallets/${w.id}/status`, {
    status: isFrozen ? 'ACTIVE' : 'FROZEN',
    reason: isFrozen ? '' : '管理员风控冻结'
  });
  showToast(isFrozen ? '账号已解冻' : '账号已冻结');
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
    <div class="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[#EFEAE6]">
      <div>
        <h1 class="font-serif text-lg font-bold text-[#16181D]">用户钱包、作品与技能治理</h1>
        <p class="text-xs text-[#5C606B] mt-1">创作者算力激励发放、全站作品巡检与技能启停管控</p>
      </div>
      <div class="flex items-center gap-1 bg-white p-1 rounded-lg border border-[#EFEAE6]">
        <button
          @click="activeTab = 'wallets'"
          class="px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors tabular-nums"
          :class="activeTab === 'wallets' ? 'bg-[#D6333F] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          <Users class="w-3.5 h-3.5" /> 创作者钱包 ({{ walletsTotal || wallets.length }})
        </button>
        <button
          @click="activeTab = 'books'"
          class="px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors tabular-nums"
          :class="activeTab === 'books' ? 'bg-[#D6333F] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          <BookOpen class="w-3.5 h-3.5" /> 全站作品 ({{ booksTotal || books.length }})
        </button>
        <button
          @click="activeTab = 'skills'"
          class="px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors tabular-nums"
          :class="activeTab === 'skills' ? 'bg-[#D6333F] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          <Wand2 class="w-3.5 h-3.5" /> 技能管控 ({{ skillsTotal || skills.length }})
        </button>
        <button
          @click="activeTab = 'storage'"
          class="px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors"
          :class="activeTab === 'storage' ? 'bg-[#D6333F] text-white' : 'text-[#5C606B] hover:text-[#16181D]'"
        >
          <HardDrive class="w-3.5 h-3.5" /> 存储引擎
        </button>
      </div>
    </div>

    <div
      v-if="toast"
      class="px-4 py-2.5 rounded-lg border text-xs font-medium"
      :class="
        toastError
          ? 'bg-[#FDF2F2] border-[#F8D4D7] text-[#D6333F]'
          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
      "
    >
      {{ toast }}
    </div>

    <!-- 通用关键词搜索条 -->
    <div v-if="activeTab !== 'storage'" class="flex items-center gap-2">
      <div class="relative flex-1 max-w-sm">
        <Search class="w-3.5 h-3.5 text-[#8A8E99] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          v-model="keyword"
          type="text"
          @keydown.enter="loadCurrentTab(1)"
          placeholder="输入关键词回车筛选…"
          class="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-[#EFEAE6] text-xs outline-none focus:border-[#D6333F]"
        />
      </div>
      <button
        type="button"
        @click="loadCurrentTab(1)"
        class="h-9 px-3.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#D6333F] text-xs font-medium text-[#16181D]"
      >
        查询
      </button>
    </div>

    <!-- Wallets -->
    <div v-if="activeTab === 'wallets'" class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="w in wallets"
          :key="w.id"
          class="bg-white rounded-lg border border-[#EFEAE6] p-4 flex items-center justify-between gap-3"
        >
          <div>
            <div class="flex items-center gap-2">
              <span class="font-serif text-sm font-bold text-[#16181D]">{{ w.nickname }}</span>
              <span class="px-2 py-0.5 rounded bg-[#FDF2F2] text-[#D6333F] text-[10.5px] font-medium">{{ w.tier }}</span>
            </div>
            <div class="text-xs text-[#5C606B] mt-1 tabular-nums">
              ID: {{ w.userId }} · 余额 <strong class="text-[#16181D]">{{ Number(w.creditsBalance).toLocaleString() }}</strong> 点
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button
              @click="grantCredits(w.id)"
              class="px-3 py-1.5 rounded-lg bg-[#FAF8F6] border border-[#EFEAE6] hover:border-[#D6333F] text-[#D6333F] text-xs font-medium flex items-center gap-1 transition-colors tabular-nums"
            >
              <PlusCircle class="w-3.5 h-3.5" /> +5,000 点
            </button>
            <button
              @click="toggleWalletFreeze(w)"
              class="px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors"
              :class="
                String(w.accountStatus || 'ACTIVE').toUpperCase() === 'FROZEN'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200 bg-rose-50 text-rose-600'
              "
            >
              {{ String(w.accountStatus || 'ACTIVE').toUpperCase() === 'FROZEN' ? '解冻' : '冻结' }}
            </button>
          </div>
        </div>
      </div>
      <div class="bg-white rounded-lg border border-[#EFEAE6] overflow-hidden">
        <AdminPagination :page="walletsPage" :size="pageSize" :total="walletsTotal" :loading="loadingTab" @update:page="loadWallets" />
      </div>
    </div>

    <!-- Books -->
    <div v-else-if="activeTab === 'books'" class="bg-white rounded-lg border border-[#EFEAE6] overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-[#FAF8F6] border-b border-[#EFEAE6] text-[#5C606B]">
            <tr>
              <th class="px-4 py-3 font-semibold">作品名</th>
              <th class="px-4 py-3 font-semibold">载体定位</th>
              <th class="px-4 py-3 font-semibold">题材分类</th>
              <th class="px-4 py-3 font-semibold">总字数</th>
              <th class="px-4 py-3 font-semibold">状态</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#F1EFEA]">
            <tr v-for="b in books" :key="b.id" class="hover:bg-[#FAF8F6]">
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
      <AdminPagination :page="booksPage" :size="pageSize" :total="booksTotal" :loading="loadingTab" @update:page="loadBooks" />
    </div>

    <!-- Skills -->
    <div v-else-if="activeTab === 'skills'" class="space-y-2.5">
      <div
        v-for="s in skills"
        :key="s.id"
        class="bg-white rounded-lg border border-[#EFEAE6] p-4 flex items-center justify-between gap-3"
      >
        <div>
          <div class="flex items-center gap-2">
            <span class="font-serif text-sm font-bold text-[#16181D]">{{ s.name }}</span>
            <span class="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FDF2F2] text-[#D6333F]">{{ s.slashCommand }}</span>
            <span class="text-[11px] text-[#8A8E99] tabular-nums">调用 {{ s.installCount }} 次</span>
          </div>
          <div class="text-xs text-[#5C606B] mt-1">{{ s.category || '通用创作' }} · {{ s.visibility }}</div>
        </div>
        <button
          @click="toggleSkill(s.id)"
          class="px-3.5 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors border"
          :class="
            s.enabled === 1
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
              : 'bg-[#FAF8F6] border-[#EFEAE6] text-[#5C606B] hover:border-[#D6333F]'
          "
        >
          {{ s.enabled === 1 ? '已启用（点击停用）' : '已停用（点击启用）' }}
        </button>
      </div>
      <div class="bg-white rounded-lg border border-[#EFEAE6] overflow-hidden">
        <AdminPagination :page="skillsPage" :size="pageSize" :total="skillsTotal" :loading="loadingTab" @update:page="loadSkills" />
      </div>
    </div>

    <!-- Storage Engine Switcher -->
    <div v-else class="space-y-4">
      <div class="bg-white rounded-lg border border-[#EFEAE6] p-5 flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="text-xs text-[#5C606B]">当前章节正文持久化策略（支持不停机平滑切换）</div>
          <div class="flex flex-wrap items-center gap-2.5 mt-1">
            <span class="font-serif text-base font-bold text-[#16181D]">
              配置模式：<span class="font-mono text-[#D6333F]">{{ storageStatus?.configuredMode || 'local' }}</span>
            </span>
            <span class="px-2 py-0.5 rounded bg-[#EDF7F6] text-[#1D6F6A] border border-[#CBE5E2] text-[11px] font-medium">
              实际生效：{{ storageStatus?.effectiveMode || 'local' }}
            </span>
            <span class="px-2 py-0.5 rounded bg-[#FAF8F6] text-[#5C606B] border border-[#EFEAE6] text-[11px]">
              {{ storageStatus?.fallbackToLocal ? '远端异常自动降级本地已开启' : '严格远端模式' }}
            </span>
          </div>
        </div>
        <button
          @click="loadAll"
          class="px-3 py-1.5 rounded-lg border border-[#EFEAE6] bg-[#FAF8F6] hover:border-[#D6333F] text-xs font-medium text-[#5C606B] hover:text-[#D6333F] inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw class="w-3.5 h-3.5" /> 刷新探测
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="m in storageModes"
          :key="m.id"
          class="bg-white rounded-lg border p-4 flex flex-col justify-between gap-4"
          :class="
            storageStatus?.configuredMode === m.id
              ? 'border-[#D6333F] ring-1 ring-[#D6333F]/20'
              : 'border-[#EFEAE6]'
          "
        >
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="font-serif text-sm font-bold text-[#16181D]">{{ m.name }}</span>
              <span
                class="px-2 py-0.5 rounded text-[10.5px] font-medium border"
                :class="
                  storageStatus?.[m.readyKey]
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-[#FEF7E6] text-[#B45309] border-[#F3DCAB]'
                "
              >
                {{ storageStatus?.[m.readyKey] ? '凭证就绪' : '未配置凭证' }}
              </span>
            </div>
            <p class="text-xs text-[#5C606B] mt-2 leading-relaxed">{{ m.desc }}</p>
          </div>
          <div class="flex items-center justify-between pt-3 border-t border-[#F1EFEA]">
            <span
              v-if="storageStatus?.configuredMode === m.id"
              class="text-xs font-semibold text-[#D6333F] inline-flex items-center gap-1"
            >
              <CheckCircle2 class="w-3.5 h-3.5" /> 当前使用中
            </span>
            <span v-else class="text-[11px] text-[#8A8E99]">点击后立即生效并写入数据库</span>
            <button
              @click="switchStorageMode(m.id)"
              :disabled="switchingStorage || storageStatus?.configuredMode === m.id"
              class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
              :class="
                storageStatus?.configuredMode === m.id
                  ? 'bg-[#F7F6F2] text-[#8A8E99] cursor-default'
                  : 'bg-[#D6333F] hover:bg-[#BE232F] text-white'
              "
            >
              {{ storageStatus?.configuredMode === m.id ? '已生效' : '切换至此模式' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
