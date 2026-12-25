<script setup lang="ts">
import { ref, computed, reactive, watch, onMounted } from 'vue';
import { NSelect } from 'naive-ui';
import {
  Wand2,
  Upload,
  Plus,
  RefreshCw,
  Search,
  Save,
  Trash2,
  FileText,
  FileArchive,
  CheckCircle2,
  X,
  CloudUpload,
  FolderOpen,
  Sparkles,
  Lock
} from 'lucide-vue-next';
import AdminPagination from '@/components/AdminPagination.vue';
import { adminApi } from '@/api/adminApi';
import { useAdminConfirm } from '@/composables/useAdminConfirm';

interface SkillResourceVO {
  path: string;
  content: string;
  charCount: number;
}

interface AdminSkillVO {
  id: number;
  tenantId: string;
  ownerUserId: string;
  name: string;
  slashCommand: string;
  description: string;
  category: string;
  version: string;
  sourceType: 'MANUAL' | 'MARKDOWN' | 'ZIP_PACKAGE' | string;
  promptTemplate: string;
  modelName: string;
  temperature: number;
  contextVars: string[];
  resources: SkillResourceVO[];
  visibility: 'PLATFORM' | 'PUBLIC' | 'PRIVATE' | string;
  encryptedSource: boolean;
  isFree: boolean;
  enabled: boolean;
  isDefault: boolean;
  agentosSkillRef?: string;
  agentosSkillName?: string;
  agentosSyncStatus: string;
  agentosSyncMessage?: string;
  installCount: number;
  charCount: number;
  estimatedTokens: number;
  createdAt?: string;
  updatedAt?: string;
}

const CONTEXT_VAR_OPTIONS = [
  { key: 'chapter_content', label: '当前章正文 (chapter_content)' },
  { key: 'outline', label: '当前大纲节点 (outline)' },
  { key: 'lorebook_context', label: '命中设定档案 (lorebook_context)' },
  { key: 'graph_2hop', label: '两跳人物图谱 (graph_2hop)' },
  { key: 'foreshadowing', label: '待回收伏笔 (foreshadowing)' }
];

const { confirmAction } = useAdminConfirm();
const skills = ref<AdminSkillVO[]>([]);
const stats = reactive({ total: 0, platformCount: 0, enabledCount: 0, defaultCount: 0 });
const filterVisibility = ref<'ALL' | 'PLATFORM' | 'PUBLIC' | 'PRIVATE'>('ALL');
const searchKeyword = ref('');
const currentPage = ref(1);
const pageSize = 20;
const totalCount = ref(0);
const loadingDetail = ref(false);
const loadedDetailId = ref<number | null>(null);
const selectedId = ref<number | null>(null);
const loading = ref(false);
const saving = ref(false);
const syncingId = ref<number | null>(null);
const syncingAll = ref(false);
const deletingId = ref<number | null>(null);
const expandedResourceIdx = ref<number | null>(null);
const toast = ref('');
const toastError = ref(false);

// 上传 / 新建弹窗
const showModal = ref(false);
const modalMode = ref<'UPLOAD' | 'CREATE'>('UPLOAD');
const parsingFile = ref(false);
const submittingModal = ref(false);
const parsedFilename = ref('');
const ignoredFiles = ref<string[]>([]);
const fileInputRef = ref<HTMLInputElement | null>(null);

const draft = reactive({
  name: '',
  slashCommand: '',
  description: '',
  category: '通用创作',
  version: '1.0.0',
  sourceType: 'MANUAL',
  promptTemplate: '',
  modelName: 'gemini-2.5-pro',
  temperature: 0.7,
  contextVars: [] as string[],
  resources: [] as { path: string; content: string }[],
  visibility: 'PLATFORM',
  encryptedSource: false,
  isFree: true,
  enabled: true
});

const modalForm = reactive({
  name: '',
  slashCommand: '',
  description: '',
  category: '平台扩展',
  version: '1.0.0',
  sourceType: 'MANUAL',
  promptTemplate: '',
  modelName: 'gemini-2.5-pro',
  temperature: 0.7,
  contextVars: ['chapter_content', 'outline', 'graph_2hop'] as string[],
  resources: [] as { path: string; content: string }[],
  visibility: 'PLATFORM',
  encryptedSource: false,
  isFree: true,
  enabled: true
});

function showToast(msg: string, isError = false) {
  toast.value = msg;
  toastError.value = isError;
  window.setTimeout(() => {
    toast.value = '';
    toastError.value = false;
  }, 4000);
}

const currentSkill = computed(
  () => skills.value.find((s) => s.id === selectedId.value) || skills.value[0] || null
);

async function fetchSkillDetail(id: number) {
  if (!id || id <= 0) return;
  loadingDetail.value = true;
  try {
    const res: any = await adminApi.get(`/admin/platform-skills/${id}`);
    if (res?.code === 0 && res.data) {
      const detail: AdminSkillVO = res.data;
      const idx = skills.value.findIndex((s) => s.id === detail.id);
      if (idx >= 0) {
        skills.value[idx] = detail;
      }
      loadedDetailId.value = detail.id;
      if (selectedId.value === detail.id) {
        draft.promptTemplate = detail.promptTemplate || '';
        draft.resources = (detail.resources || []).map((r) => ({ path: r.path, content: r.content }));
      }
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || '加载 Skill 详情失败', true);
  } finally {
    loadingDetail.value = false;
  }
}

watch(
  currentSkill,
  (item) => {
    if (!item) return;
    draft.name = item.name || '';
    draft.slashCommand = item.slashCommand || '';
    draft.description = item.description || '';
    draft.category = item.category || '通用创作';
    draft.version = item.version || '1.0.0';
    draft.sourceType = item.sourceType || 'MANUAL';
    draft.promptTemplate = item.promptTemplate || '';
    draft.modelName = item.modelName || 'gemini-2.5-pro';
    draft.temperature = Number(item.temperature ?? 0.7);
    draft.contextVars = [...(item.contextVars || [])];
    draft.resources = (item.resources || []).map((r) => ({ path: r.path, content: r.content }));
    draft.visibility = item.visibility || 'PLATFORM';
    draft.encryptedSource = Boolean(item.encryptedSource);
    draft.isFree = Boolean(item.isFree);
    draft.enabled = Boolean(item.enabled);
    expandedResourceIdx.value = null;
    if (item.id > 0 && loadedDetailId.value !== item.id && !item.promptTemplate) {
      void fetchSkillDetail(item.id);
    }
  },
  { immediate: true }
);

const draftChars = computed(() => draft.promptTemplate.trim().length);
const draftTokens = computed(() => Math.max(1, Math.ceil(draftChars.value * 1.35)));

const isDirty = computed(() => {
  const item = currentSkill.value;
  if (!item || loadingDetail.value) return false;
  return (
    draft.name.trim() !== (item.name || '').trim() ||
    draft.slashCommand.trim() !== (item.slashCommand || '').trim() ||
    draft.description.trim() !== (item.description || '').trim() ||
    draft.category.trim() !== (item.category || '').trim() ||
    draft.version.trim() !== (item.version || '').trim() ||
    draft.promptTemplate.trim() !== (item.promptTemplate || '').trim() ||
    draft.modelName.trim() !== (item.modelName || '').trim() ||
    Number(draft.temperature) !== Number(item.temperature ?? 0.7) ||
    draft.visibility !== item.visibility ||
    draft.encryptedSource !== Boolean(item.encryptedSource) ||
    draft.isFree !== Boolean(item.isFree) ||
    draft.enabled !== Boolean(item.enabled) ||
    JSON.stringify([...draft.contextVars].sort()) !==
      JSON.stringify([...(item.contextVars || [])].sort()) ||
    JSON.stringify(draft.resources) !==
      JSON.stringify((item.resources || []).map((r) => ({ path: r.path, content: r.content })))
  );
});

async function loadAll(preferredId?: number | null, targetPage?: number) {
  loading.value = true;
  if (typeof targetPage === 'number' && targetPage >= 1) {
    currentPage.value = targetPage;
  }
  try {
    const params: Record<string, string | number> = {
      page: currentPage.value,
      size: pageSize
    };
    if (filterVisibility.value !== 'ALL') params.visibility = filterVisibility.value;
    if (searchKeyword.value.trim()) params.keyword = searchKeyword.value.trim();
    const res: any = await adminApi.get('/admin/platform-skills', { params });
    if (res?.code === 0 && res.data) {
      skills.value = res.data.skills || res.data.items || [];
      totalCount.value = Number(res.data.total ?? skills.value.length);
      loadedDetailId.value = null;
      if (res.data.stats) {
        stats.total = Number(res.data.stats.total || 0);
        stats.platformCount = Number(res.data.stats.platformCount || 0);
        stats.enabledCount = Number(res.data.stats.enabledCount || 0);
        stats.defaultCount = Number(res.data.stats.defaultCount || 0);
      }
      if (preferredId && skills.value.some((s) => s.id === preferredId)) {
        selectedId.value = preferredId;
      } else if (skills.value.length > 0 && !skills.value.some((s) => s.id === selectedId.value)) {
        selectedId.value = skills.value[0].id;
      } else if (skills.value.length === 0) {
        selectedId.value = null;
      }
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '加载平台 Skill 列表失败', true);
  } finally {
    loading.value = false;
  }
}

function toggleListVar(list: string[], key: string) {
  const idx = list.indexOf(key);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(key);
}

function addDraftResource() {
  const idx = draft.resources.length + 1;
  draft.resources.push({
    path: `references/guide-${idx}.md`,
    content: '# 参考规范\n\n在此填写附带参考资料内容...'
  });
  expandedResourceIdx.value = draft.resources.length - 1;
}

function removeDraftResource(idx: number) {
  draft.resources.splice(idx, 1);
  if (expandedResourceIdx.value === idx) expandedResourceIdx.value = null;
}

async function saveCurrentSkill() {
  const item = currentSkill.value;
  if (!item) return;
  if (!draft.name.trim() || !draft.slashCommand.trim() || !draft.promptTemplate.trim()) {
    showToast('Skill 名称、快捷指令和提示词正文均不能为空', true);
    return;
  }
  saving.value = true;
  try {
    const res: any = await adminApi.put(`/admin/platform-skills/${item.id}`, {
      name: draft.name.trim(),
      slashCommand: draft.slashCommand.trim(),
      description: draft.description.trim(),
      category: draft.category.trim() || '通用创作',
      version: draft.version.trim() || '1.0.0',
      sourceType: draft.sourceType,
      promptTemplate: draft.promptTemplate.trim(),
      modelName: draft.modelName.trim() || 'gemini-2.5-pro',
      temperature: Number(draft.temperature ?? 0.7),
      contextVars: draft.contextVars,
      resources: draft.resources,
      visibility: draft.visibility,
      encryptedSource: draft.encryptedSource,
      isFree: draft.isFree,
      enabled: draft.enabled
    });
    if (res?.code === 0 && res.data) {
      showToast(`已保存 Skill「${res.data.name}」(${res.data.slashCommand})，全站实时生效`);
      await loadAll(res.data.id);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '保存 Skill 失败', true);
  } finally {
    saving.value = false;
  }
}

async function quickToggleEnabled(skill: AdminSkillVO) {
  try {
    const next = !skill.enabled;
    const res: any = await adminApi.patch(`/admin/platform-skills/${skill.id}/enabled`, { enabled: next });
    if (res?.code === 0) {
      showToast(`已${next ? '启用' : '停用'}「${skill.name}」`);
      await loadAll(skill.id);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '切换启停失败', true);
  }
}

async function syncAgentOs(skill: AdminSkillVO) {
  syncingId.value = skill.id;
  try {
    const res: any = await adminApi.post(`/admin/platform-skills/${skill.id}/sync-agentos`);
    if (res?.code === 0 && res.data) {
      const ok = res.data.agentosSyncStatus === 'SYNCED';
      showToast(
        ok
          ? `「${skill.name}」已成功同步到 AgentOS (${res.data.agentosSkillName || res.data.agentosSkillRef})`
          : `本地已可用；AgentOS 远端同步返回：${res.data.agentosSyncMessage}`,
        !ok
      );
      await loadAll(skill.id);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '同步 AgentOS 失败', true);
  } finally {
    syncingId.value = null;
  }
}

async function syncAllToAgentOs() {
  syncingAll.value = true;
  try {
    const res: any = await adminApi.post('/admin/platform-skills/sync-all');
    if (res?.code === 0 && res.data) {
      const { total = 0, synced = 0, failed = 0 } = res.data;
      showToast(
        `批量注册 AgentOS 完成：共 ${total} 个平台 Skill，成功 ${synced} 个${failed > 0 ? `，失败 ${failed} 个` : ''}`,
        failed > 0
      );
      await loadAll(selectedId.value);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '批量同步 AgentOS 失败', true);
  } finally {
    syncingAll.value = false;
  }
}

async function deleteSkill(skill: AdminSkillVO) {
  const confirmed = await confirmAction({
    title: '删除平台 Skill',
    content: `确认删除 Skill「${skill.name} (${skill.slashCommand})」吗？删除后创作者将不可见。`,
    positiveText: '确认删除',
    type: 'error'
  });
  if (!confirmed) {
    return;
  }
  deletingId.value = skill.id;
  try {
    const res: any = await adminApi.delete(`/admin/platform-skills/${skill.id}`);
    if (res?.code === 0) {
      showToast(`已删除「${skill.name}」`);
      if (selectedId.value === skill.id) selectedId.value = null;
      await loadAll();
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '删除 Skill 失败', true);
  } finally {
    deletingId.value = null;
  }
}

function openModal(mode: 'UPLOAD' | 'CREATE') {
  modalMode.value = mode;
  parsedFilename.value = '';
  ignoredFiles.value = [];
  modalForm.name = '';
  modalForm.slashCommand = '';
  modalForm.description = '';
  modalForm.category = '平台扩展';
  modalForm.version = '1.0.0';
  modalForm.sourceType = 'MANUAL';
  modalForm.promptTemplate = '';
  modalForm.modelName = 'gemini-2.5-pro';
  modalForm.temperature = 0.7;
  modalForm.contextVars = ['chapter_content', 'outline', 'graph_2hop'];
  modalForm.resources = [];
  modalForm.visibility = 'PLATFORM';
  modalForm.encryptedSource = false;
  modalForm.isFree = true;
  modalForm.enabled = true;
  showModal.value = true;
}

async function handleFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  await parseSkillFile(file);
  input.value = '';
}

async function handleFileDrop(event: DragEvent) {
  const file = event.dataTransfer?.files?.[0];
  if (!file) return;
  await parseSkillFile(file);
}

async function parseSkillFile(file: File) {
  parsingFile.value = true;
  try {
    const formData = new FormData();
    formData.append('file', file);
    const res: any = await adminApi.post('/admin/platform-skills/parse-upload', formData);
    if (res?.code === 0 && res.data) {
      const p = res.data;
      parsedFilename.value = p.manifestFile || file.name;
      ignoredFiles.value = p.ignoredFiles || [];
      modalForm.name = p.name || '';
      modalForm.slashCommand = p.slashCommand || '';
      modalForm.description = p.description || '';
      modalForm.category = p.category || '平台扩展';
      modalForm.version = p.version || '1.0.0';
      modalForm.sourceType = p.sourceType || 'MARKDOWN';
      modalForm.modelName = p.modelName || 'gemini-2.5-pro';
      modalForm.temperature = Number(p.temperature ?? 0.7);
      modalForm.promptTemplate = p.promptTemplate || '';
      modalForm.resources = (p.resources || []).map((r: SkillResourceVO) => ({
        path: r.path,
        content: r.content
      }));
      showToast(
        `已解析「${parsedFilename.value}」${modalForm.resources.length > 0 ? `，附带 ${modalForm.resources.length} 个参考文件` : ''}`
      );
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '解析 Skill 文件失败', true);
  } finally {
    parsingFile.value = false;
  }
}

async function submitModalSkill() {
  if (!modalForm.name.trim() || !modalForm.slashCommand.trim() || !modalForm.promptTemplate.trim()) {
    showToast('Skill 名称、快捷指令与提示词正文不能为空', true);
    return;
  }
  submittingModal.value = true;
  try {
    const res: any = await adminApi.post('/admin/platform-skills', {
      name: modalForm.name.trim(),
      slashCommand: modalForm.slashCommand.trim(),
      description: modalForm.description.trim(),
      category: modalForm.category.trim() || '平台扩展',
      version: modalForm.version.trim() || '1.0.0',
      sourceType: modalForm.sourceType,
      promptTemplate: modalForm.promptTemplate.trim(),
      modelName: modalForm.modelName.trim() || 'gemini-2.5-pro',
      temperature: Number(modalForm.temperature ?? 0.7),
      contextVars: modalForm.contextVars,
      resources: modalForm.resources,
      visibility: modalForm.visibility,
      encryptedSource: modalForm.encryptedSource,
      isFree: modalForm.isFree,
      enabled: modalForm.enabled
    });
    if (res?.code === 0 && res.data) {
      showModal.value = false;
      showToast(`已发布平台级 Skill「${res.data.name}」(${res.data.slashCommand})，创作者侧即刻可用`);
      await loadAll(res.data.id);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '发布 Skill 失败', true);
  } finally {
    submittingModal.value = false;
  }
}

function visibilityLabel(v: string) {
  if (v === 'PLATFORM') return '平台官方';
  if (v === 'PUBLIC') return '集市/公开';
  return '个人私有';
}

function sourceTypeLabel(s: string) {
  if (s === 'ZIP_PACKAGE') return 'ZIP包';
  if (s === 'MARKDOWN') return 'MD上传';
  return '在线创建';
}

onMounted(() => loadAll());
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-5">
    <!-- 顶部栏 -->
    <div class="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[#EFEAE6]">
      <div>
        <h1 class="font-serif text-lg font-bold text-[#16181D] flex items-center gap-2">
          <Wand2 class="w-4 h-4 text-[#D6333F]" />
          <span>平台级 Skill 上传与管理中心</span>
        </h1>
        <p class="text-xs text-[#5C606B] mt-1">
          支持上传 `.md` / `SKILL.md` 或标准 `.zip` 知识包发布全平台通用写作技能，同步面向所有创作者工坊与 Agent 调度生效
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          @click="loadAll()"
          class="px-3 py-1.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#D6333F] text-xs font-medium text-[#5C606B] hover:text-[#16181D] inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="loading ? 'animate-spin' : ''" />
          <span>刷新</span>
        </button>
        <button
          @click="syncAllToAgentOs"
          :disabled="syncingAll"
          class="px-3 py-1.5 rounded-lg bg-white border border-[#BBE0DD] hover:border-[#1D6F6A] text-xs font-medium text-[#1D6F6A] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <CloudUpload class="w-3.5 h-3.5" :class="syncingAll ? 'animate-pulse' : ''" />
          <span>{{ syncingAll ? '同步中...' : '一键全部同步 AgentOS' }}</span>
        </button>
        <button
          @click="openModal('UPLOAD')"
          class="px-3.5 py-1.5 rounded-lg bg-[#1D6F6A] hover:bg-[#165955] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <Upload class="w-3.5 h-3.5" />
          <span>上传 Skill 文件 (.md / .zip)</span>
        </button>
        <button
          @click="openModal('CREATE')"
          class="px-3.5 py-1.5 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>在线新建平台 Skill</span>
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

    <!-- 筛选与统计条 -->
    <div class="bg-white rounded-xl border border-[#EFEAE6] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          v-for="tab in [
            { key: 'ALL', label: `全部 (${stats.total})` },
            { key: 'PLATFORM', label: `平台官方 (${stats.platformCount})` },
            { key: 'PUBLIC', label: '创作者公开' },
            { key: 'PRIVATE', label: '个人私有' }
          ]"
          :key="tab.key"
          @click="
            filterVisibility = tab.key as any;
            loadAll();
          "
          class="px-3 py-1 rounded-lg text-xs font-medium transition-colors"
          :class="
            filterVisibility === tab.key
              ? 'bg-[#16181D] text-white'
              : 'bg-[#FAF8F6] text-[#5C606B] hover:text-[#16181D]'
          "
        >
          {{ tab.label }}
        </button>
        <span class="text-[11px] text-[#8A8E99] ml-2">
          启用中：{{ stats.enabledCount }} 个 · 主编默认：<strong class="text-[#D6333F]">{{ stats.defaultCount }}</strong> 个
        </span>
      </div>

      <div class="flex items-center gap-2">
        <div class="relative">
          <Search class="w-3.5 h-3.5 text-[#8A8E99] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            v-model="searchKeyword"
            @keyup.enter="loadAll()"
            type="text"
            placeholder="搜索名称 / 指令 / 分类..."
            class="pl-8 pr-3 py-1.5 rounded-lg border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white text-xs outline-none focus:border-[#D6333F] w-56"
          />
        </div>
        <button
          @click="loadAll()"
          class="px-3 py-1.5 rounded-lg bg-[#FAF8F6] border border-[#EFEAE6] hover:border-[#D6333F] text-xs font-medium text-[#16181D]"
        >
          查询
        </button>
      </div>
    </div>

    <!-- 主工作区 -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- 左侧：Skill 列表 -->
      <div class="lg:col-span-4 space-y-2.5">
        <div
          v-if="skills.length === 0"
          class="bg-white rounded-xl border border-[#EFEAE6] p-6 text-center text-xs text-[#8A8E99]"
        >
          暂无符合条件的 Skill，可点击右上角上传 `.md` 或 `.zip` 平台技能包
        </div>

        <button
          v-for="item in skills"
          :key="item.id"
          @click="selectedId = item.id"
          class="w-full text-left rounded-xl border p-4 transition-colors space-y-2"
          :class="
            currentSkill?.id === item.id
              ? 'bg-white border-[#D6333F] shadow-xs'
              : 'bg-white/90 border-[#EFEAE6] hover:border-[#D6D0C8] hover:bg-white'
          "
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span
                class="w-2 h-2 rounded-full shrink-0"
                :class="item.enabled ? 'bg-[#1D6F6A]' : 'bg-[#C7C2BA]'"
              ></span>
              <span class="font-semibold text-sm text-[#16181D] truncate">{{ item.name }}</span>
            </div>
            <span class="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FDF2F2] text-[#D6333F] shrink-0">
              {{ item.slashCommand }}
            </span>
          </div>

          <p class="text-[11.5px] text-[#5C606B] line-clamp-2 leading-relaxed">
            {{ item.description || '未填写说明' }}
          </p>

          <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span
              class="px-1.5 py-0.5 rounded font-medium"
              :class="
                item.visibility === 'PLATFORM'
                  ? 'bg-[#EFF8F7] border border-[#BBE0DD] text-[#1D6F6A]'
                  : item.visibility === 'PUBLIC'
                    ? 'bg-amber-50 border border-amber-200 text-amber-800'
                    : 'bg-slate-100 text-slate-600'
              "
            >
              {{ visibilityLabel(item.visibility) }}
            </span>
            <span class="px-1.5 py-0.5 rounded bg-[#FAF8F6] border border-[#EFEAE6] text-[#5C606B]">
              {{ item.category }}
            </span>
            <span class="px-1.5 py-0.5 rounded bg-[#FAF8F6] border border-[#EFEAE6] text-[#8A8E99]">
              {{ sourceTypeLabel(item.sourceType) }} · v{{ item.version }}
            </span>
            <span v-if="item.resources?.length" class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
              {{ item.resources.length }} 资料
            </span>
            <span v-if="item.encryptedSource" class="inline-flex items-center gap-0.5 text-[#C2410C]">
              <Lock class="w-2.5 h-2.5" /> 加密
            </span>
          </div>

          <div class="flex items-center justify-between text-[10.5px] text-[#8A8E99] pt-1 border-t border-[#F4F0EC] tabular-nums">
            <span>{{ item.installCount.toLocaleString() }} 次调用</span>
            <span
              :class="item.agentosSyncStatus === 'SYNCED' ? 'text-[#1D6F6A] font-medium' : 'text-[#8A8E99]'"
            >
              {{
                item.agentosSyncStatus === 'SYNCED'
                  ? `AgentOS: ${item.agentosSkillName || '已注册'}`
                  : '待同步 AgentOS'
              }}
            </span>
          </div>
        </button>
        <div class="bg-white rounded-xl border border-[#EFEAE6] overflow-hidden">
          <AdminPagination
            :page="currentPage"
            :size="pageSize"
            :total="totalCount"
            :loading="loading"
            @update:page="(p) => loadAll(null, p)"
          />
        </div>
      </div>

      <!-- 右侧：Skill 详情编辑与资源管理 -->
      <div v-if="currentSkill" class="lg:col-span-8 bg-white rounded-xl border border-[#EFEAE6] overflow-hidden">
        <div class="px-5 py-4 bg-[#FAF8F6] border-b border-[#EFEAE6] flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-lg bg-[#1D6F6A] text-white flex items-center justify-center shrink-0">
              <FileArchive v-if="currentSkill.sourceType === 'ZIP_PACKAGE'" class="w-4 h-4" />
              <FileText v-else class="w-4 h-4" />
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-serif text-sm font-bold text-[#16181D]">{{ currentSkill.name }}</span>
                <span class="font-mono text-xs text-[#D6333F]">{{ currentSkill.slashCommand }}</span>
                <span class="text-[11px] text-[#8A8E99]">v{{ currentSkill.version }}</span>
                <span
                  v-if="currentSkill.agentosSyncStatus === 'SYNCED' && currentSkill.agentosSkillName"
                  class="px-2 py-0.5 rounded-full bg-[#EFF8F7] border border-[#BBE0DD] font-mono text-[10.5px] text-[#1D6F6A]"
                >
                  AgentOS: {{ currentSkill.agentosSkillName }}
                </span>
              </div>
              <div class="text-[11px] text-[#5C606B] mt-0.5 truncate">
                同步状态：{{ currentSkill.agentosSyncMessage || '本地全站可用' }}
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <label class="inline-flex items-center gap-1.5 text-xs font-medium text-[#16181D] cursor-pointer mr-1">
              <input
                type="checkbox"
                :checked="currentSkill.enabled"
                @change="quickToggleEnabled(currentSkill)"
                class="accent-[#1D6F6A] w-4 h-4"
              />
              <span>全站启用</span>
            </label>
            <button
              type="button"
              @click="syncAgentOs(currentSkill)"
              :disabled="syncingId === currentSkill.id"
              class="px-2.5 py-1.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#1D6F6A] text-[11px] font-medium text-[#5C606B] hover:text-[#1D6F6A] inline-flex items-center gap-1 transition-colors disabled:opacity-50"
            >
              <CloudUpload class="w-3.5 h-3.5" />
              <span>{{ syncingId === currentSkill.id ? '同步中...' : '同步至 AgentOS' }}</span>
            </button>
            <button
              type="button"
              @click="deleteSkill(currentSkill)"
              :disabled="deletingId === currentSkill.id"
              class="px-2.5 py-1.5 rounded-lg bg-white border border-[#F8D4D7] text-[11px] font-medium text-[#D6333F] hover:bg-[#FDF2F2] inline-flex items-center gap-1 transition-colors"
            >
              <Trash2 class="w-3.5 h-3.5" />
              <span>删除</span>
            </button>
          </div>
        </div>

        <div class="p-5 space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div class="sm:col-span-5">
              <label class="block font-medium text-[#5C606B] mb-1">Skill 名称 *</label>
              <input
                v-model="draft.name"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-4">
              <label class="block font-medium text-[#5C606B] mb-1">触发指令 *</label>
              <input
                v-model="draft.slashCommand"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] font-mono outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-3">
              <label class="block font-medium text-[#5C606B] mb-1">版本</label>
              <input
                v-model="draft.version"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] font-mono outline-none focus:border-[#D6333F]"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div class="sm:col-span-4">
              <label class="block font-medium text-[#5C606B] mb-1">分类标签</label>
              <input
                v-model="draft.category"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-4">
              <label class="block font-medium text-[#5C606B] mb-1">发布作用域</label>
              <NSelect
                v-model:value="draft.visibility"
                size="small"
                :options="[
                  { value: 'PLATFORM', label: '平台级官方（全站可见可用）' },
                  { value: 'PUBLIC', label: '集市公开（创作者共享）' },
                  { value: 'PRIVATE', label: '仅内部私有' }
                ]"
              />
            </div>
            <div class="sm:col-span-4">
              <label class="block font-medium text-[#5C606B] mb-1">推荐模型 / 温度</label>
              <div class="flex gap-2">
                <input
                  v-model="draft.modelName"
                  type="text"
                  class="flex-1 px-2.5 py-2 rounded-lg border border-[#EFEAE6] font-mono outline-none focus:border-[#D6333F]"
                />
                <input
                  v-model.number="draft.temperature"
                  type="number"
                  step="0.1"
                  min="0"
                  max="1.5"
                  class="w-16 px-2 py-2 rounded-lg border border-[#EFEAE6] text-center outline-none focus:border-[#D6333F]"
                />
              </div>
            </div>
          </div>

          <div>
            <label class="block font-medium text-[#5C606B] mb-1">用途简介（供作者选择与 AI 发现）</label>
            <input
              v-model="draft.description"
              type="text"
              class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
            />
          </div>

          <div class="flex flex-wrap items-center gap-5">
            <label class="inline-flex items-center gap-2 cursor-pointer font-medium text-[#16181D]">
              <input v-model="draft.isFree" type="checkbox" class="accent-[#1D6F6A] w-4 h-4" />
              <span>免费开放给全站创作者</span>
            </label>
            <label class="inline-flex items-center gap-2 cursor-pointer font-medium text-[#16181D]">
              <input v-model="draft.encryptedSource" type="checkbox" class="accent-[#D6333F] w-4 h-4" />
              <span>黑盒保护（前端仅展示说明，隐藏核心模板原文）</span>
            </label>
          </div>

          <!-- 注入上下文变量 -->
          <div class="space-y-1.5">
            <span class="block font-medium text-[#5C606B]">运行时自动注入的创作上下文</span>
            <div class="flex flex-wrap gap-2">
              <label
                v-for="opt in CONTEXT_VAR_OPTIONS"
                :key="opt.key"
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer text-[11px]"
                :class="
                  draft.contextVars.includes(opt.key)
                    ? 'bg-[#EFF8F7] border-[#BBE0DD] text-[#1D6F6A]'
                    : 'bg-[#FAF8F6] border-[#EFEAE6] text-[#5C606B]'
                "
              >
                <input
                  type="checkbox"
                  :checked="draft.contextVars.includes(opt.key)"
                  @change="toggleListVar(draft.contextVars, opt.key)"
                  class="accent-[#1D6F6A]"
                />
                <span>{{ opt.label }}</span>
              </label>
            </div>
          </div>

          <!-- Skill 提示词模板 -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="font-medium text-[#16181D] inline-flex items-center gap-1.5">
                <Sparkles class="w-3.5 h-3.5 text-[#D6333F]" />
                <span>Skill 指令正文（SKILL.md / Prompt Template）*</span>
              </label>
              <span class="text-[11px] text-[#8A8E99] tabular-nums">
                {{ draftChars }} 字 · 约 {{ draftTokens }} Tokens
              </span>
            </div>
            <textarea
              v-model="draft.promptTemplate"
              rows="8"
              class="w-full px-3.5 py-3 rounded-xl border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white text-[13px] leading-[1.7] text-[#16181D] outline-none focus:border-[#D6333F] resize-y"
            />
          </div>

          <!-- 附带参考资料文件 -->
          <div class="rounded-xl border border-[#EFEAE6] overflow-hidden">
            <div class="px-4 py-2.5 bg-[#FAF8F6] border-b border-[#EFEAE6] flex items-center justify-between">
              <span class="font-medium text-[#16181D] inline-flex items-center gap-1.5">
                <FolderOpen class="w-3.5 h-3.5 text-[#1D6F6A]" />
                <span>附带参考资料包（{{ draft.resources.length }} 个文本资源，运行时随 Skill 注入）</span>
              </span>
              <button
                type="button"
                @click="addDraftResource"
                class="px-2.5 py-1 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#1D6F6A] text-[11px] font-medium text-[#1D6F6A] inline-flex items-center gap-1"
              >
                <Plus class="w-3 h-3" />
                <span>添加参考文件</span>
              </button>
            </div>
            <div v-if="draft.resources.length === 0" class="p-4 text-[11.5px] text-[#8A8E99]">
              暂无附带参考资料文件（上传包含 `references/*.md` 的 `.zip` Skill 包时会自动提取展示在这里）
            </div>
            <div v-else class="divide-y divide-[#F4F0EC]">
              <div v-for="(resItem, idx) in draft.resources" :key="idx" class="p-3.5 space-y-2 bg-white">
                <div class="flex items-center justify-between gap-2">
                  <input
                    v-model="resItem.path"
                    type="text"
                    class="flex-1 px-2.5 py-1 rounded border border-[#EFEAE6] font-mono text-[11.5px] outline-none focus:border-[#D6333F]"
                  />
                  <button
                    type="button"
                    @click="expandedResourceIdx = expandedResourceIdx === idx ? null : idx"
                    class="px-2.5 py-1 rounded border border-[#EFEAE6] text-[11px] text-[#5C606B] hover:text-[#16181D]"
                  >
                    {{ expandedResourceIdx === idx ? '收起正文' : '查看/编辑正文' }}
                  </button>
                  <button
                    type="button"
                    @click="removeDraftResource(idx)"
                    class="p-1 text-[#8A8E99] hover:text-[#D6333F]"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  v-if="expandedResourceIdx === idx"
                  v-model="resItem.content"
                  rows="5"
                  class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white font-mono text-[12px] outline-none focus:border-[#D6333F]"
                />
              </div>
            </div>
          </div>
        </div>

        <div class="px-5 py-3.5 bg-[#FAF8F6] border-t border-[#EFEAE6] flex items-center justify-between">
          <span class="text-[11px] text-[#8A8E99]">
            <CheckCircle2 class="w-3.5 h-3.5 inline mr-1 text-[#1D6F6A]" />
            保存后立即可在创作者端 `/skills` 工坊与编辑器 `@ /` 快捷指令调用
          </span>
          <button
            type="button"
            @click="saveCurrentSkill"
            :disabled="saving || !isDirty"
            class="px-4 py-2 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Save class="w-3.5 h-3.5" />
            <span>{{ saving ? '保存中...' : '保存修改' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 弹窗：上传或在线新建平台级 Skill（纯白实底） -->
    <div
      v-if="showModal"
      class="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div class="bg-white rounded-2xl border border-[#EFEAE6] shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 bg-[#FAF8F6] border-b border-[#EFEAE6] flex items-center justify-between">
          <div>
            <h3 class="font-serif text-sm font-bold text-[#16181D]">
              {{ modalMode === 'UPLOAD' ? '上传平台级 Skill 文件（.md / .zip）' : '在线新建平台级 Skill' }}
            </h3>
            <p class="text-[11px] text-[#5C606B] mt-0.5">
              支持自动解析 YAML Frontmatter（name / description / slash_command / version）与 .zip 包内 references 资料
            </p>
          </div>
          <button @click="showModal = false" class="p-1 text-[#8A8E99] hover:text-[#16181D]">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4 text-xs">
          <!-- 文件拖拽上传区 -->
          <div
            @dragover.prevent
            @drop.prevent="handleFileDrop"
            @click="fileInputRef?.click()"
            class="rounded-xl border-2 border-dashed border-[#D6D0C8] hover:border-[#1D6F6A] bg-[#FAF8F6] px-5 py-5 text-center cursor-pointer transition-colors"
          >
            <input
              ref="fileInputRef"
              type="file"
              accept=".md,.markdown,.txt,.zip"
              class="hidden"
              @change="handleFileSelected"
            />
            <Upload class="w-6 h-6 mx-auto text-[#1D6F6A] mb-2" />
            <div class="font-medium text-[#16181D]">
              {{ parsingFile ? '正在解析文件内容...' : '点击选择或拖拽上传 Skill 文件（支持 SKILL.md / .md / .zip，上限 5MB）' }}
            </div>
            <div class="text-[11px] text-[#8A8E99] mt-1">
              标准 .zip 包需包含根目录或唯一一级目录下的 SKILL.md，附属 references/*.md 将一并收录
            </div>
            <div v-if="parsedFilename" class="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium">
              <CheckCircle2 class="w-3.5 h-3.5" />
              <span>已解析：{{ parsedFilename }}（附带 {{ modalForm.resources.length }} 个参考文件）</span>
            </div>
            <div v-if="ignoredFiles.length > 0" class="text-[10.5px] text-[#B45309] mt-1">
              已跳过非文本文件：{{ ignoredFiles.join(', ') }}
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div class="sm:col-span-5">
              <label class="block font-medium text-[#5C606B] mb-1">Skill 名称 *</label>
              <input
                v-model="modalForm.name"
                type="text"
                placeholder="例如：短剧开篇三秒冲突重构"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-4">
              <label class="block font-medium text-[#5C606B] mb-1">快捷指令 *</label>
              <input
                v-model="modalForm.slashCommand"
                type="text"
                placeholder="/drama-hook"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] font-mono outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-3">
              <label class="block font-medium text-[#5C606B] mb-1">分类标签</label>
              <input
                v-model="modalForm.category"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div class="sm:col-span-7">
              <label class="block font-medium text-[#5C606B] mb-1">用途说明</label>
              <input
                v-model="modalForm.description"
                type="text"
                placeholder="描述该 Skill 适用的题材、输入与效果"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-2">
              <label class="block font-medium text-[#5C606B] mb-1">版本号</label>
              <input
                v-model="modalForm.version"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] font-mono outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-3">
              <label class="block font-medium text-[#5C606B] mb-1">作用域</label>
              <NSelect
                v-model:value="modalForm.visibility"
                size="small"
                :options="[
                  { value: 'PLATFORM', label: '平台官方' },
                  { value: 'PUBLIC', label: '集市公开' }
                ]"
              />
            </div>
          </div>

          <div>
            <label class="block font-medium text-[#5C606B] mb-1">Skill 提示词正文 *</label>
            <textarea
              v-model="modalForm.promptTemplate"
              rows="7"
              placeholder="可直接输入提示词正文，或上方上传 .md / .zip 自动填充..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white text-[13px] leading-[1.7] outline-none focus:border-[#D6333F]"
            />
          </div>

          <div v-if="modalForm.resources.length > 0" class="rounded-xl border border-[#EFEAE6] p-3 bg-[#FAF8F6] space-y-1">
            <div class="font-medium text-[#16181D]">已提取附带参考文件（{{ modalForm.resources.length }}）</div>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-for="r in modalForm.resources"
                :key="r.path"
                class="px-2 py-0.5 rounded bg-white border border-[#EFEAE6] font-mono text-[11px] text-[#5C606B]"
              >
                {{ r.path }} ({{ r.content.length }} 字)
              </span>
            </div>
          </div>
        </div>

        <div class="px-5 py-3.5 bg-[#FAF8F6] border-t border-[#EFEAE6] flex items-center justify-between gap-2">
          <label class="inline-flex items-center gap-2 text-xs font-medium text-[#16181D] cursor-pointer">
            <input v-model="modalForm.enabled" type="checkbox" class="accent-[#1D6F6A] w-4 h-4" />
            <span>发布后立即全站启用</span>
          </label>
          <div class="flex items-center gap-2">
            <button
              @click="showModal = false"
              class="px-3.5 py-2 rounded-lg bg-white border border-[#EFEAE6] text-xs font-medium text-[#5C606B]"
            >
              取消
            </button>
            <button
              @click="submitModalSkill"
              :disabled="submittingModal"
              class="px-4 py-2 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium disabled:opacity-50"
            >
              {{ submittingModal ? '发布中...' : '确认发布至平台' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
