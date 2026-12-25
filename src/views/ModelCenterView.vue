<script setup lang="ts">
import { ref, computed, reactive, onMounted } from 'vue';
import { NSelect } from 'naive-ui';
import {
  Cpu,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Check,
  Search,
  Star,
  KeyRound,
  Link2,
  X
} from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';
import { useAdminConfirm } from '@/composables/useAdminConfirm';

interface AiProviderVO {
  id: number;
  name: string;
  providerType: string;
  baseUrl: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  enabled: boolean;
  modelCount: number;
  exposedCount: number;
  lastSyncAt?: string;
  lastSyncStatus: string;
  lastSyncMessage: string;
}

interface AiModelAdminVO {
  id: number;
  providerId: number;
  providerName: string;
  providerEnabled: boolean;
  modelId: string;
  displayName: string;
  ownedBy: string;
  description: string;
  exposed: boolean;
  isDefault: boolean;
  sortOrder: number;
  contextWindowTokens?: number;
  effectiveContextWindowTokens?: number;
  inputCreditsPer1k?: number;
  outputCreditsPer1k?: number;
  minChargeCredits?: number;
  minTier?: string;
  costFenPer1kInput?: number;
  costFenPer1kOutput?: number;
  updatedAt?: string;
}

const { confirmAction } = useAdminConfirm();
const providers = ref<AiProviderVO[]>([]);
const models = ref<AiModelAdminVO[]>([]);
const loading = ref(false);
const syncingProviderId = ref<number | null>(null);
const savingModelId = ref<number | null>(null);
const toast = ref('');
const toastError = ref(false);

// 过滤状态
const filterProviderId = ref<number>(0);
const filterKeyword = ref('');
const filterVisibility = ref<'all' | 'exposed' | 'hidden'>('all');

// 渠道弹窗表单
const modalOpen = ref(false);
const savingProvider = ref(false);
const showApiKeyInput = ref(false);
const providerForm = reactive({
  id: null as number | null,
  name: '',
  providerType: 'OPENAI_COMPATIBLE',
  baseUrl: '',
  apiKey: '',
  enabled: true
});

// 行内编辑草稿（displayName / description / sortOrder / contextWindowTokens）
const modelDrafts = reactive<
  Record<
    number,
    {
      displayName: string;
      description: string;
      sortOrder: number;
      contextWindowTokens: number;
      inputCreditsPer1k: number;
      outputCreditsPer1k: number;
      minChargeCredits: number;
      minTier: string;
      costFenPer1kInput: number;
      costFenPer1kOutput: number;
    }
  >
>({});

const CONTEXT_WINDOW_PRESETS = [
  { value: 0, label: '自动分级' },
  { value: 128000, label: '128K' },
  { value: 200000, label: '200K' },
  { value: 512000, label: '512K' },
  { value: 1000000, label: '1M' },
  { value: 2000000, label: '2M' }
];

function formatWindowLabel(tokens?: number): string {
  const n = Number(tokens || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return '128K';
}

function showToast(msg: string, isError = false) {
  toast.value = msg;
  toastError.value = isError;
  window.setTimeout(() => {
    toast.value = '';
    toastError.value = false;
  }, 3600);
}

function hydrateDrafts(list: AiModelAdminVO[]) {
  for (const m of list) {
    modelDrafts[m.id] = {
      displayName: m.displayName || m.modelId,
      description: m.description || '',
      sortOrder: m.sortOrder ?? 100,
      contextWindowTokens: m.contextWindowTokens ?? 0,
      inputCreditsPer1k: m.inputCreditsPer1k ?? 2,
      outputCreditsPer1k: m.outputCreditsPer1k ?? 6,
      minChargeCredits: m.minChargeCredits ?? 5,
      minTier: m.minTier || 'FREE',
      costFenPer1kInput: m.costFenPer1kInput ?? 1,
      costFenPer1kOutput: m.costFenPer1kOutput ?? 3
    };
  }
}

async function loadAll() {
  loading.value = true;
  try {
    const [pRes, mRes]: any[] = await Promise.all([
      adminApi.get('/admin/model-providers'),
      adminApi.get('/admin/models')
    ]);
    if (pRes?.code === 0) providers.value = pRes.data || [];
    if (mRes?.code === 0) {
      models.value = mRes.data || [];
      hydrateDrafts(models.value);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '加载模型配置失败', true);
  } finally {
    loading.value = false;
  }
}

const totalExposedCount = computed(() => models.value.filter((m) => m.exposed && m.providerEnabled).length);
const defaultModelObj = computed(() => models.value.find((m) => m.isDefault && m.exposed) || null);

const filteredModels = computed(() => {
  const q = filterKeyword.value.trim().toLowerCase();
  return models.value
    .filter((m) => filterProviderId.value === 0 || m.providerId === filterProviderId.value)
    .filter((m) => {
      if (filterVisibility.value === 'exposed') return m.exposed;
      if (filterVisibility.value === 'hidden') return !m.exposed;
      return true;
    })
    .filter(
      (m) =>
        !q ||
        m.modelId.toLowerCase().includes(q) ||
        (m.displayName || '').toLowerCase().includes(q) ||
        (m.providerName || '').toLowerCase().includes(q)
    );
});

function openAddProvider() {
  providerForm.id = null;
  providerForm.name = '';
  providerForm.providerType = 'OPENAI_COMPATIBLE';
  providerForm.baseUrl = 'https://api.openai.com/v1';
  providerForm.apiKey = '';
  providerForm.enabled = true;
  showApiKeyInput.value = false;
  modalOpen.value = true;
}

function openEditProvider(p: AiProviderVO) {
  providerForm.id = p.id;
  providerForm.name = p.name;
  providerForm.providerType = p.providerType || 'OPENAI_COMPATIBLE';
  providerForm.baseUrl = p.baseUrl;
  providerForm.apiKey = '';
  providerForm.enabled = p.enabled;
  showApiKeyInput.value = false;
  modalOpen.value = true;
}

async function saveProvider(syncAfterSave: boolean) {
  if (!providerForm.name.trim() || !providerForm.baseUrl.trim()) {
    showToast('请填写渠道名称和 API Base URL', true);
    return;
  }
  savingProvider.value = true;
  try {
    const res: any = await adminApi.post('/admin/model-providers', {
      id: providerForm.id,
      name: providerForm.name.trim(),
      providerType: providerForm.providerType,
      baseUrl: providerForm.baseUrl.trim(),
      apiKey: providerForm.apiKey.trim(),
      enabled: providerForm.enabled
    });
    if (res?.code !== 0 || !res.data) {
      showToast(res?.message || '保存渠道失败', true);
      return;
    }
    const savedId = res.data.id;
    modalOpen.value = false;
    if (syncAfterSave && savedId) {
      await syncProviderModels(savedId);
    } else {
      showToast('模型 API 渠道配置已保存');
      await loadAll();
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '保存渠道失败', true);
  } finally {
    savingProvider.value = false;
  }
}

async function removeProvider(p: AiProviderVO) {
  const confirmed = await confirmAction({
    title: '删除模型渠道',
    content: `确认删除渠道「${p.name}」及其拉取的 ${p.modelCount} 个模型记录吗？`,
    positiveText: '确认删除',
    type: 'error'
  });
  if (!confirmed) {
    return;
  }
  try {
    const res: any = await adminApi.delete(`/admin/model-providers/${p.id}`);
    if (res?.code === 0) {
      if (filterProviderId.value === p.id) filterProviderId.value = 0;
      showToast(`已删除渠道「${p.name}」`);
      await loadAll();
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '删除失败', true);
  }
}

async function syncProviderModels(providerId: number) {
  syncingProviderId.value = providerId;
  try {
    const res: any = await adminApi.post(`/admin/model-providers/${providerId}/sync`);
    if (res?.code === 0 && res.data) {
      showToast(
        `拉取完成：共发现 ${res.data.fetchedCount} 个模型（新增 ${res.data.addedCount}，更新 ${res.data.updatedCount}）`
      );
      await loadAll();
    } else {
      showToast(res?.message || '拉取模型失败', true);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '拉取上游模型失败，请检查 API 地址与 Key', true);
    await loadAll();
  } finally {
    syncingProviderId.value = null;
  }
}

async function toggleModelExposed(m: AiModelAdminVO) {
  savingModelId.value = m.id;
  try {
    const res: any = await adminApi.put(`/admin/models/${m.id}`, {
      exposed: !m.exposed
    });
    if (res?.code === 0 && res.data) {
      showToast(!m.exposed ? `已对创作者平台展示「${m.displayName || m.modelId}」` : `已隐藏「${m.modelId}」`);
      await loadAll();
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '更新展示状态失败', true);
  } finally {
    savingModelId.value = null;
  }
}

async function setDefaultModel(m: AiModelAdminVO) {
  savingModelId.value = m.id;
  try {
    const res: any = await adminApi.put(`/admin/models/${m.id}`, {
      isDefault: true,
      exposed: true
    });
    if (res?.code === 0) {
      showToast(`已设为全平台默认写作模型：${m.displayName || m.modelId}`);
      await loadAll();
    } else {
      showToast(res?.message || '设置默认模型失败', true);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '设置默认模型失败', true);
  } finally {
    savingModelId.value = null;
  }
}

function isModelDraftDirty(m: AiModelAdminVO): boolean {
  const d = modelDrafts[m.id];
  if (!d) return false;
  return (
    d.displayName.trim() !== (m.displayName || '').trim() ||
    d.description.trim() !== (m.description || '').trim() ||
    Number(d.sortOrder) !== Number(m.sortOrder ?? 100) ||
    Number(d.contextWindowTokens) !== Number(m.contextWindowTokens ?? 0) ||
    Number(d.inputCreditsPer1k) !== Number(m.inputCreditsPer1k ?? 2) ||
    Number(d.outputCreditsPer1k) !== Number(m.outputCreditsPer1k ?? 6) ||
    Number(d.minChargeCredits) !== Number(m.minChargeCredits ?? 5) ||
    d.minTier !== (m.minTier || 'FREE') ||
    Number(d.costFenPer1kInput) !== Number(m.costFenPer1kInput ?? 1) ||
    Number(d.costFenPer1kOutput) !== Number(m.costFenPer1kOutput ?? 3)
  );
}

async function saveModelMeta(m: AiModelAdminVO) {
  const d = modelDrafts[m.id];
  if (!d) return;
  savingModelId.value = m.id;
  try {
    const res: any = await adminApi.put(`/admin/models/${m.id}`, {
      displayName: d.displayName.trim() || m.modelId,
      description: d.description.trim(),
      sortOrder: Number(d.sortOrder) || 100,
      contextWindowTokens: Number(d.contextWindowTokens) || 0,
      inputCreditsPer1k: Number(d.inputCreditsPer1k) || 0,
      outputCreditsPer1k: Number(d.outputCreditsPer1k) || 0,
      minChargeCredits: Number(d.minChargeCredits) || 0,
      minTier: d.minTier || 'FREE',
      costFenPer1kInput: Number(d.costFenPer1kInput) || 0,
      costFenPer1kOutput: Number(d.costFenPer1kOutput) || 0
    });
    if (res?.code === 0) {
      showToast(`已更新模型「${d.displayName || m.modelId}」对外展示信息`);
      await loadAll();
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '保存模型信息失败', true);
  } finally {
    savingModelId.value = null;
  }
}

async function batchExposeCurrentView(exposed: boolean) {
  const ids = filteredModels.value.map((m) => m.id);
  if (ids.length === 0) return;
  try {
    const res: any = await adminApi.post('/admin/models/batch-expose', { modelIds: ids, exposed });
    if (res?.code === 0) {
      showToast(exposed ? `已批量放行当前筛选的 ${ids.length} 个模型` : `已批量隐藏当前筛选的 ${ids.length} 个模型`);
      await loadAll();
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '批量操作失败', true);
  }
}

onMounted(loadAll);
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-6">
    <!-- 顶部标题与概览指标 -->
    <div class="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[#EFEAE6]">
      <div>
        <h1 class="font-serif text-lg font-bold text-[#16181D]">模型 API 渠道与平台展示控制</h1>
        <p class="text-xs text-[#5C606B] mt-1">
          配置上游 API 与 API Key、一键拉取全部模型，并精确决定哪些模型对外展示给创作者平台
        </p>
      </div>
      <div class="flex items-center gap-2">
        <button
          @click="loadAll"
          class="px-3 py-1.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#D6333F] text-xs font-medium text-[#5C606B] hover:text-[#16181D] inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="loading ? 'animate-spin' : ''" />
          <span>刷新目录</span>
        </button>
        <button
          @click="openAddProvider"
          class="px-3.5 py-1.5 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>新增 API 渠道</span>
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

    <!-- 关键指标卡片 -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4">
        <div class="text-[11px] text-[#8A8E99]">已配置 API 渠道</div>
        <div class="text-2xl font-bold text-[#16181D] mt-1 tabular-nums">{{ providers.length }}</div>
      </div>
      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4">
        <div class="text-[11px] text-[#8A8E99]">已拉取上游模型</div>
        <div class="text-2xl font-bold text-[#16181D] mt-1 tabular-nums">{{ models.length }}</div>
      </div>
      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4">
        <div class="text-[11px] text-[#8A8E99]">平台对外展示中</div>
        <div class="text-2xl font-bold text-[#1D6F6A] mt-1 tabular-nums">{{ totalExposedCount }}</div>
      </div>
      <div class="bg-white rounded-xl border border-[#EFEAE6] p-4">
        <div class="text-[11px] text-[#8A8E99]">当前全平台默认模型</div>
        <div class="text-sm font-semibold text-[#D6333F] mt-2 truncate">
          {{ defaultModelObj ? defaultModelObj.displayName || defaultModelObj.modelId : '未设定（将取首位放行模型）' }}
        </div>
      </div>
    </div>

    <!-- 一、上游 API 渠道列表 -->
    <section class="space-y-3">
      <div class="flex items-center justify-between">
        <h2 class="font-serif text-sm font-bold text-[#16181D] flex items-center gap-2">
          <Link2 class="w-4 h-4 text-[#D6333F]" />
          <span>上游模型 API 渠道</span>
        </h2>
        <span class="text-[11px] text-[#8A8E99]">密钥仅保存在服务端数据库，前端展示已强制脱敏</span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="p in providers"
          :key="p.id"
          class="bg-white rounded-xl border p-4 space-y-3 transition-colors"
          :class="p.enabled ? 'border-[#EFEAE6]' : 'border-[#EFEAE6] opacity-75 bg-[#FAF8F6]'"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-semibold text-sm text-[#16181D]">{{ p.name }}</span>
                <span class="px-2 py-0.5 rounded bg-[#FAF8F6] border border-[#EFEAE6] text-[10.5px] font-mono text-[#5C606B]">
                  {{ p.providerType }}
                </span>
                <span
                  class="px-2 py-0.5 rounded text-[10.5px] font-medium"
                  :class="p.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'"
                >
                  {{ p.enabled ? '已启用' : '已停用' }}
                </span>
              </div>
              <div class="text-xs font-mono text-[#5C606B] truncate mt-1" :title="p.baseUrl">
                {{ p.baseUrl }}
              </div>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button
                @click="openEditProvider(p)"
                class="p-1.5 rounded-lg border border-[#EFEAE6] hover:border-[#D6333F] text-[#5C606B] hover:text-[#D6333F]"
                title="编辑渠道与 API Key"
              >
                <Pencil class="w-3.5 h-3.5" />
              </button>
              <button
                @click="removeProvider(p)"
                class="p-1.5 rounded-lg border border-[#EFEAE6] hover:border-[#D6333F] text-[#8A8E99] hover:text-[#D6333F]"
                title="删除渠道"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-[#F4F0EC]">
            <div class="flex items-center gap-3 text-[11px] text-[#5C606B] tabular-nums">
              <span class="inline-flex items-center gap-1 font-mono">
                <KeyRound class="w-3 h-3 text-[#8A8E99]" />
                {{ p.hasApiKey ? p.apiKeyMasked : '未配置 API Key' }}
              </span>
              <span>已拉取 {{ p.modelCount }} · 展示 {{ p.exposedCount }}</span>
            </div>

            <button
              @click="syncProviderModels(p.id)"
              :disabled="syncingProviderId === p.id"
              class="px-3 py-1.5 rounded-lg bg-[#16181D] hover:bg-[#D6333F] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw class="w-3.5 h-3.5" :class="syncingProviderId === p.id ? 'animate-spin' : ''" />
              <span>{{ syncingProviderId === p.id ? '拉取中...' : '拉取模型' }}</span>
            </button>
          </div>

          <div
            v-if="p.lastSyncMessage"
            class="text-[11px] px-2.5 py-1.5 rounded-lg"
            :class="
              p.lastSyncStatus === 'FAILED'
                ? 'bg-[#FDF2F2] text-[#D6333F]'
                : p.lastSyncStatus === 'OK'
                ? 'bg-[#EFF8F7] text-[#1D6F6A]'
                : 'bg-[#FAF8F6] text-[#8A8E99]'
            "
          >
            {{ p.lastSyncMessage }}
          </div>
        </div>
      </div>
    </section>

    <!-- 二、模型目录与平台对外展示控制 -->
    <section class="bg-white rounded-xl border border-[#EFEAE6] overflow-hidden">
      <div class="px-5 py-4 border-b border-[#EFEAE6] bg-[#FAF8F6] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-serif text-sm font-bold text-[#16181D] flex items-center gap-2">
            <Cpu class="w-4 h-4 text-[#D6333F]" />
            <span>已拉取模型目录（决定对外展示给创作者平台）</span>
          </h2>
          <p class="text-[11px] text-[#8A8E99] mt-0.5">
            新拉取的模型默认「隐藏」，只有打开「对外展示」开关且所属渠道已启用时，才会出现在创作台与助手下拉框中
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            @click="batchExposeCurrentView(true)"
            class="px-2.5 py-1.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#1D6F6A] text-[#1D6F6A] text-xs font-medium transition-colors"
          >
            当前列表全放行
          </button>
          <button
            @click="batchExposeCurrentView(false)"
            class="px-2.5 py-1.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#D6333F] text-[#5C606B] hover:text-[#D6333F] text-xs font-medium transition-colors"
          >
            当前列表全隐藏
          </button>
        </div>
      </div>

      <!-- 筛选栏 -->
      <div class="px-5 py-3 border-b border-[#EFEAE6] flex flex-wrap items-center gap-2.5">
        <NSelect
          v-model:value="filterProviderId"
          size="small"
          class="!w-44"
          :options="[
            { value: 0, label: '全部 API 渠道' },
            ...providers.map((p) => ({ value: p.id, label: p.name }))
          ]"
        />

        <div class="relative flex-1 min-w-[200px] max-w-xs">
          <Search class="w-3.5 h-3.5 text-[#8A8E99] absolute left-2.5 top-2" />
          <input
            v-model="filterKeyword"
            type="text"
            placeholder="搜索模型 ID 或对外展示名称..."
            class="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white text-xs outline-none focus:border-[#D6333F]"
          />
        </div>

        <div class="flex items-center gap-1 bg-[#FAF8F6] p-1 rounded-lg border border-[#EFEAE6]">
          <button
            @click="filterVisibility = 'all'"
            class="px-2.5 py-1 rounded text-[11px] font-medium"
            :class="filterVisibility === 'all' ? 'bg-white text-[#16181D] shadow-xs' : 'text-[#5C606B]'"
          >
            全部
          </button>
          <button
            @click="filterVisibility = 'exposed'"
            class="px-2.5 py-1 rounded text-[11px] font-medium"
            :class="filterVisibility === 'exposed' ? 'bg-[#1D6F6A] text-white' : 'text-[#5C606B]'"
          >
            对外展示
          </button>
          <button
            @click="filterVisibility = 'hidden'"
            class="px-2.5 py-1 rounded text-[11px] font-medium"
            :class="filterVisibility === 'hidden' ? 'bg-[#16181D] text-white' : 'text-[#5C606B]'"
          >
            已隐藏
          </button>
        </div>
      </div>

      <!-- 模型清单表格 -->
      <div v-if="filteredModels.length === 0" class="py-12 text-center text-xs text-[#8A8E99]">
        暂无模型数据。请在上方渠道卡片配置 API Key 后点击「拉取模型」。
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-[#EFEAE6] bg-[#FAF8F6]/70 text-[11px] text-[#8A8E99]">
              <th class="py-2.5 px-4 font-medium">上游 Model ID / 来源</th>
              <th class="py-2.5 px-3 font-medium">平台对外展示名称 & 简介</th>
              <th class="py-2.5 px-3 font-medium w-32">上下文窗口</th>
              <th class="py-2.5 px-3 font-medium w-24">排序权重</th>
              <th class="py-2.5 px-3 font-medium w-28">对外展示</th>
              <th class="py-2.5 px-4 font-medium text-right w-40">默认 / 操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#F4F0EC] text-xs">
            <tr v-for="m in filteredModels" :key="m.id" class="hover:bg-[#FAF8F6]/60">
              <td class="py-3 px-4 align-top">
                <div class="font-mono font-semibold text-[#16181D]">{{ m.modelId }}</div>
                <div class="text-[11px] text-[#8A8E99] mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span>{{ m.providerName }}</span>
                  <span v-if="!m.providerEnabled" class="text-[#D6333F]">(渠道已停用)</span>
                  <span v-if="m.ownedBy" class="px-1.5 py-0.2 rounded bg-[#FAF8F6] border border-[#EFEAE6]">
                    {{ m.ownedBy }}
                  </span>
                </div>
              </td>

              <td class="py-3 px-3 align-top space-y-1.5">
                <input
                  v-if="modelDrafts[m.id]"
                  v-model="modelDrafts[m.id].displayName"
                  type="text"
                  placeholder="对外展示名称"
                  class="w-full px-2.5 py-1 rounded border border-[#EFEAE6] bg-white text-xs text-[#16181D] outline-none focus:border-[#D6333F]"
                />
                <input
                  v-if="modelDrafts[m.id]"
                  v-model="modelDrafts[m.id].description"
                  type="text"
                  placeholder="补充简短适用说明（如：适合长篇设定推理 / 日更续写）"
                  class="w-full px-2.5 py-1 rounded border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white text-[11px] text-[#5C606B] outline-none focus:border-[#D6333F]"
                />
              </td>

              <td class="py-3 px-3 align-top space-y-1">
                <NSelect
                  v-if="modelDrafts[m.id]"
                  v-model:value="modelDrafts[m.id].contextWindowTokens"
                  size="small"
                  class="!w-32"
                  :options="
                    CONTEXT_WINDOW_PRESETS.map((opt) => ({
                      value: opt.value,
                      label: opt.value === 0 ? `自动 (${formatWindowLabel(m.effectiveContextWindowTokens)})` : opt.label
                    }))
                  "
                />
                <div class="text-[10px] text-[#8A8E99]">
                  生效：{{ formatWindowLabel(modelDrafts[m.id]?.contextWindowTokens || m.effectiveContextWindowTokens) }}
                </div>
                <div v-if="modelDrafts[m.id]" class="pt-1.5 space-y-1 border-t border-[#F1EFEA] text-[10px] text-[#5C606B]">
                  <div class="flex items-center gap-1">
                    <span>门槛</span>
                    <NSelect
                      v-model:value="modelDrafts[m.id].minTier"
                      size="tiny"
                      class="!w-24"
                      :options="[
                        { label: 'FREE', value: 'FREE' },
                        { label: 'PRO', value: 'PRO' },
                        { label: 'STUDIO', value: 'STUDIO' }
                      ]"
                    />
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <span>入/出点</span>
                    <input v-model.number="modelDrafts[m.id].inputCreditsPer1k" type="number" min="0" class="w-11 px-1 py-0.5 rounded border border-[#EFEAE6]" title="每1K输入Token点数" />
                    <span>/</span>
                    <input v-model.number="modelDrafts[m.id].outputCreditsPer1k" type="number" min="0" class="w-11 px-1 py-0.5 rounded border border-[#EFEAE6]" title="每1K输出Token点数" />
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <span>底价分</span>
                    <input v-model.number="modelDrafts[m.id].costFenPer1kInput" type="number" min="0" class="w-11 px-1 py-0.5 rounded border border-[#EFEAE6]" title="每1K输入成本(分)" />
                    <span>/</span>
                    <input v-model.number="modelDrafts[m.id].costFenPer1kOutput" type="number" min="0" class="w-11 px-1 py-0.5 rounded border border-[#EFEAE6]" title="每1K输出成本(分)" />
                  </div>
                </div>
              </td>

              <td class="py-3 px-3 align-top">
                <input
                  v-if="modelDrafts[m.id]"
                  v-model.number="modelDrafts[m.id].sortOrder"
                  type="number"
                  min="1"
                  max="999"
                  class="w-20 px-2 py-1 rounded border border-[#EFEAE6] bg-white text-xs tabular-nums outline-none focus:border-[#D6333F]"
                />
              </td>

              <td class="py-3 px-3 align-top">
                <button
                  @click="toggleModelExposed(m)"
                  :disabled="savingModelId === m.id"
                  class="px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors"
                  :class="
                    m.exposed
                      ? 'bg-[#EFF8F7] border-[#BBE0DD] text-[#1D6F6A]'
                      : 'bg-[#FAF8F6] border-[#EFEAE6] text-[#8A8E99] hover:text-[#16181D]'
                  "
                >
                  {{ m.exposed ? '对外展示中' : '已隐藏' }}
                </button>
              </td>

              <td class="py-3 px-4 align-top text-right">
                <div class="inline-flex items-center gap-1.5 justify-end">
                  <button
                    v-if="isModelDraftDirty(m)"
                    @click="saveModelMeta(m)"
                    :disabled="savingModelId === m.id"
                    class="px-2.5 py-1 rounded-md bg-[#16181D] hover:bg-[#D6333F] text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <Check class="w-3 h-3" /> 保存
                  </button>
                  <span
                    v-if="m.isDefault && m.exposed"
                    class="px-2.5 py-1 rounded-md bg-[#FDF2F2] border border-[#F6C8CC] text-[#D6333F] text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Star class="w-3 h-3 fill-current" /> 平台默认
                  </span>
                  <button
                    v-else
                    @click="setDefaultModel(m)"
                    :disabled="savingModelId === m.id || !m.providerEnabled"
                    class="px-2.5 py-1 rounded-md bg-white border border-[#EFEAE6] hover:border-[#D6333F] text-[#5C606B] hover:text-[#D6333F] text-[11px] font-medium transition-colors disabled:opacity-45"
                  >
                    设为默认
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 新增 / 编辑 API 渠道弹窗 -->
    <div
      v-if="modalOpen"
      class="fixed inset-0 z-50 bg-[#16181D]/45 flex items-center justify-center p-4"
      @click.self="modalOpen = false"
    >
      <div class="w-full max-w-lg rounded-2xl bg-white border border-[#EFEAE6] shadow-2xl overflow-hidden">
        <div class="px-5 py-3.5 bg-[#FAF8F6] border-b border-[#EFEAE6] flex items-center justify-between">
          <h3 class="font-serif text-sm font-bold text-[#16181D]">
            {{ providerForm.id ? '编辑模型 API 渠道' : '新增模型 API 渠道' }}
          </h3>
          <button @click="modalOpen = false" class="p-1 text-[#8A8E99] hover:text-[#16181D]">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label class="block font-medium text-[#5C606B] mb-1">渠道名称</label>
              <input
                v-model="providerForm.name"
                type="text"
                placeholder="例如：New API 主网关 / DeepSeek 官方"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div>
              <label class="block font-medium text-[#5C606B] mb-1">接口协议类型</label>
              <NSelect
                v-model:value="providerForm.providerType"
                size="small"
                :options="[
                  { value: 'NEW_API', label: 'New API / One API' },
                  { value: 'OPENAI_COMPATIBLE', label: 'OpenAI 兼容接口' },
                  { value: 'SILICONFLOW', label: 'SiliconFlow / 中转站' },
                  { value: 'DEEPSEEK', label: 'DeepSeek 官方' }
                ]"
              />
            </div>
          </div>

          <div>
            <label class="block font-medium text-[#5C606B] mb-1">API Base URL（用于拉取 /models）</label>
            <input
              v-model="providerForm.baseUrl"
              type="text"
              placeholder="例如：http://127.0.0.1:3000/v1 或 https://api.openai.com/v1"
              class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] font-mono outline-none focus:border-[#D6333F]"
            />
          </div>

          <div>
            <label class="block font-medium text-[#5C606B] mb-1">API Key</label>
            <div class="relative">
              <input
                v-model="providerForm.apiKey"
                :type="showApiKeyInput ? 'text' : 'password'"
                :placeholder="providerForm.id ? '留空则保持原有 API Key 不变' : '输入 sk-...'"
                class="w-full pl-3 pr-9 py-2 rounded-lg border border-[#EFEAE6] font-mono outline-none focus:border-[#D6333F]"
              />
              <button
                type="button"
                @click="showApiKeyInput = !showApiKeyInput"
                class="absolute right-2.5 top-2 text-[#8A8E99] hover:text-[#16181D]"
              >
                <EyeOff v-if="showApiKeyInput" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input v-model="providerForm.enabled" type="checkbox" class="accent-[#D6333F] w-4 h-4" />
            <span class="font-medium text-[#16181D]">启用此渠道（停用后该渠道下所有模型自动对前台隐藏）</span>
          </label>
        </div>

        <div class="px-5 py-3.5 bg-[#FAF8F6] border-t border-[#EFEAE6] flex items-center justify-end gap-2">
          <button
            @click="modalOpen = false"
            class="px-3.5 py-1.5 rounded-lg bg-white border border-[#EFEAE6] text-xs font-medium text-[#5C606B]"
          >
            取消
          </button>
          <button
            @click="saveProvider(false)"
            :disabled="savingProvider"
            class="px-3.5 py-1.5 rounded-lg bg-white border border-[#D6333F] text-[#D6333F] text-xs font-medium hover:bg-[#FDF2F2] disabled:opacity-50"
          >
            仅保存配置
          </button>
          <button
            @click="saveProvider(true)"
            :disabled="savingProvider"
            class="px-4 py-1.5 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium disabled:opacity-50"
          >
            保存并立即拉取模型
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
