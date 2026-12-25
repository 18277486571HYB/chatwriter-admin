<script setup lang="ts">
import { ref, computed, reactive, watch, onMounted } from 'vue';
import {
  Bot,
  Save,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
  Wrench,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Plus,
  CheckCircle2,
  Trash2,
  CopyPlus,
  Pencil,
  X,
  Layers
} from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';
import { useAdminConfirm } from '@/composables/useAdminConfirm';

interface AgentPromptVersionVO {
  id: number;
  agentCode: string;
  versionNo: number;
  versionLabel: string;
  sceneTag: string;
  changeNote: string;
  systemPrompt: string;
  defaultPrompt: string;
  allowedTools: string[];
  defaultTools: string[];
  charCount: number;
  estimatedTokens: number;
  isBuiltin: boolean;
  isActive: boolean;
  isCustomized: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface AgentPromptVO {
  agentCode: string;
  name: string;
  roleType: 'COORDINATOR' | 'SPECIALIST' | 'WIZARD';
  description: string;
  systemPrompt: string;
  defaultPrompt: string;
  allowedTools: string[];
  defaultTools: string[];
  activeVersionId?: number;
  activeVersionNo?: number;
  activeVersionLabel?: string;
  isBuiltin: boolean;
  enabled: boolean;
  version: number;
  sortOrder: number;
  charCount: number;
  estimatedTokens: number;
  isCustomized: boolean;
  versionCount: number;
  versions: AgentPromptVersionVO[];
  updatedAt?: string;
}

interface McpToolSummary {
  name: string;
  description: string;
}

const prompts = ref<AgentPromptVO[]>([]);
const mcpTools = ref<McpToolSummary[]>([]);
const selectedCode = ref<string>('CHIEF_EDITOR');
const selectedVersionId = ref<number | null>(null);
const { confirmAction } = useAdminConfirm();
const loading = ref(false);
const saving = ref(false);
const activatingId = ref<number | null>(null);
const resetting = ref(false);
const deletingId = ref<number | null>(null);
const showBaseline = ref(false);
const showAgentMetaEdit = ref(false);
const toast = ref('');
const toastError = ref(false);

const showNewVersionModal = ref(false);
const creatingVersion = ref(false);
const showNewAgentModal = ref(false);
const creatingAgent = ref(false);

const agentMetaDraft = reactive({
  name: '',
  description: ''
});

const versionDraft = reactive({
  versionLabel: '',
  sceneTag: '',
  changeNote: '',
  systemPrompt: '',
  allowedTools: [] as string[]
});

const newVersionForm = reactive({
  versionLabel: '',
  sceneTag: '自定义场景',
  changeNote: '',
  systemPrompt: '',
  allowedTools: [] as string[],
  activateImmediately: true
});

const newAgentForm = reactive({
  agentCode: '',
  name: '',
  description: '',
  versionLabel: 'v1.0 初始实战版',
  sceneTag: '自定义专员',
  changeNote: '后台创建自定义专职 Agent',
  systemPrompt: '',
  allowedTools: [] as string[],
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

const currentAgent = computed(
  () => prompts.value.find((p) => p.agentCode === selectedCode.value) || prompts.value[0] || null
);

const currentVersion = computed(() => {
  const agent = currentAgent.value;
  if (!agent || !agent.versions?.length) return null;
  return (
    agent.versions.find((v) => v.id === selectedVersionId.value) ||
    agent.versions.find((v) => v.isActive) ||
    agent.versions[0]
  );
});

watch(
  currentAgent,
  (agent) => {
    if (!agent) return;
    agentMetaDraft.name = agent.name;
    agentMetaDraft.description = agent.description || '';
    const hasSelected = agent.versions?.some((v) => v.id === selectedVersionId.value);
    if (!hasSelected) {
      const active = agent.versions?.find((v) => v.isActive) || agent.versions?.[0];
      selectedVersionId.value = active ? active.id : null;
    }
  },
  { immediate: true }
);

watch(
  currentVersion,
  (ver) => {
    if (!ver) return;
    versionDraft.versionLabel = ver.versionLabel || '';
    versionDraft.sceneTag = ver.sceneTag || '';
    versionDraft.changeNote = ver.changeNote || '';
    versionDraft.systemPrompt = ver.systemPrompt || '';
    versionDraft.allowedTools = [...(ver.allowedTools || [])];
    showBaseline.value = false;
  },
  { immediate: true }
);

const draftChars = computed(() => versionDraft.systemPrompt.trim().length);
const draftTokens = computed(() => Math.max(1, Math.ceil(draftChars.value * 1.35)));

const isVersionDirty = computed(() => {
  const ver = currentVersion.value;
  if (!ver) return false;
  const toolsChanged =
    JSON.stringify([...versionDraft.allowedTools].sort()) !==
    JSON.stringify([...(ver.allowedTools || [])].sort());
  return (
    versionDraft.versionLabel.trim() !== (ver.versionLabel || '').trim() ||
    versionDraft.sceneTag.trim() !== (ver.sceneTag || '').trim() ||
    versionDraft.changeNote.trim() !== (ver.changeNote || '').trim() ||
    versionDraft.systemPrompt.trim() !== (ver.systemPrompt || '').trim() ||
    toolsChanged
  );
});

async function loadAll(preferredAgentCode?: string, preferredVersionId?: number | null) {
  loading.value = true;
  try {
    const res: any = await adminApi.get('/admin/agent-prompts');
    if (res?.code === 0 && res.data) {
      prompts.value = res.data.prompts || [];
      mcpTools.value = res.data.mcpTools || [];
      if (preferredAgentCode && prompts.value.some((p) => p.agentCode === preferredAgentCode)) {
        selectedCode.value = preferredAgentCode;
      } else if (
        prompts.value.length > 0 &&
        !prompts.value.some((p) => p.agentCode === selectedCode.value)
      ) {
        selectedCode.value = prompts.value[0].agentCode;
      }
      if (preferredVersionId) {
        selectedVersionId.value = preferredVersionId;
      } else {
        const agent = prompts.value.find((p) => p.agentCode === selectedCode.value);
        if (agent && !agent.versions?.some((v) => v.id === selectedVersionId.value)) {
          const active = agent.versions?.find((v) => v.isActive) || agent.versions?.[0];
          selectedVersionId.value = active ? active.id : null;
        }
      }
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '加载 Agent 提示词失败', true);
  } finally {
    loading.value = false;
  }
}

function selectAgent(agentCode: string) {
  selectedCode.value = agentCode;
  showAgentMetaEdit.value = false;
  const agent = prompts.value.find((p) => p.agentCode === agentCode);
  const active = agent?.versions?.find((v) => v.isActive) || agent?.versions?.[0];
  selectedVersionId.value = active ? active.id : null;
}

function toggleArrayItem(arr: string[], value: string) {
  const idx = arr.indexOf(value);
  if (idx >= 0) {
    arr.splice(idx, 1);
  } else {
    arr.push(value);
  }
}

async function toggleAgentEnabled(agent: AgentPromptVO) {
  try {
    const nextEnabled = !agent.enabled;
    const res: any = await adminApi.put(`/admin/agent-prompts/${agent.agentCode}`, {
      enabled: nextEnabled
    });
    if (res?.code === 0) {
      showToast(
        `已${nextEnabled ? '启用' : '停用'}「${agent.name}」，将在下次对话编译时生效`
      );
      await loadAll(agent.agentCode, selectedVersionId.value);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '更新启停状态失败', true);
  }
}

async function saveAgentMeta() {
  const agent = currentAgent.value;
  if (!agent) return;
  if (!agentMetaDraft.name.trim()) {
    showToast('角色展示名称不能为空', true);
    return;
  }
  try {
    const res: any = await adminApi.put(`/admin/agent-prompts/${agent.agentCode}`, {
      name: agentMetaDraft.name.trim(),
      description: agentMetaDraft.description.trim()
    });
    if (res?.code === 0) {
      showAgentMetaEdit.value = false;
      showToast(`已更新「${agentMetaDraft.name.trim()}」基础信息`);
      await loadAll(agent.agentCode, selectedVersionId.value);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '保存角色基础信息失败', true);
  }
}

async function saveCurrentVersion() {
  const agent = currentAgent.value;
  const ver = currentVersion.value;
  if (!agent || !ver) return;
  if (!versionDraft.systemPrompt.trim()) {
    showToast('系统提示词不能为空', true);
    return;
  }
  saving.value = true;
  try {
    const res: any = await adminApi.put(
      `/admin/agent-prompts/${agent.agentCode}/versions/${ver.id}`,
      {
        versionLabel: versionDraft.versionLabel.trim() || ver.versionLabel,
        sceneTag: versionDraft.sceneTag.trim() || ver.sceneTag,
        changeNote: versionDraft.changeNote.trim(),
        systemPrompt: versionDraft.systemPrompt.trim(),
        allowedTools: agent.roleType === 'COORDINATOR' || agent.roleType === 'WIZARD' ? [] : versionDraft.allowedTools
      }
    );
    if (res?.code === 0) {
      showToast(
        ver.isActive
          ? `已保存生效版本「${versionDraft.versionLabel || ver.versionLabel}」，全站会话将热同步更新`
          : `已保存待命版本「${versionDraft.versionLabel || ver.versionLabel}」`
      );
      await loadAll(agent.agentCode, ver.id);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '保存版本失败', true);
  } finally {
    saving.value = false;
  }
}

async function activateVersion(ver: AgentPromptVersionVO) {
  const agent = currentAgent.value;
  if (!agent || ver.isActive) return;
  activatingId.value = ver.id;
  try {
    const res: any = await adminApi.post(
      `/admin/agent-prompts/${agent.agentCode}/versions/${ver.id}/activate`
    );
    if (res?.code === 0) {
      showToast(
        `已将「${agent.name}」的生效版本切换为 v${ver.versionNo}（${ver.versionLabel}），全站热同步生效`
      );
      await loadAll(agent.agentCode, ver.id);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '切换生效版本失败', true);
  } finally {
    activatingId.value = null;
  }
}

async function resetCurrentVersionBaseline() {
  const agent = currentAgent.value;
  const ver = currentVersion.value;
  if (!agent || !ver || !ver.isBuiltin) return;
  const confirmed = await confirmAction({
    title: '恢复初始提示词',
    content: `确认把 v${ver.versionNo}（${ver.versionLabel}）恢复为系统初始预置提示词吗？`,
    positiveText: '确认恢复',
    type: 'warning'
  });
  if (!confirmed) {
    return;
  }
  resetting.value = true;
  try {
    const res: any = await adminApi.post(
      `/admin/agent-prompts/${agent.agentCode}/versions/${ver.id}/reset`
    );
    if (res?.code === 0) {
      showToast(`已将 v${ver.versionNo} 恢复为系统初始基线`);
      await loadAll(agent.agentCode, ver.id);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '恢复基线失败', true);
  } finally {
    resetting.value = false;
  }
}

async function deleteCustomVersion(ver: AgentPromptVersionVO) {
  const agent = currentAgent.value;
  if (!agent || ver.isBuiltin || ver.isActive) return;
  const confirmed = await confirmAction({
    title: '删除自定义版本',
    content: `确认删除自定义版本 v${ver.versionNo}（${ver.versionLabel}）吗？`,
    positiveText: '确认删除',
    type: 'error'
  });
  if (!confirmed) {
    return;
  }
  deletingId.value = ver.id;
  try {
    const res: any = await adminApi.delete(
      `/admin/agent-prompts/${agent.agentCode}/versions/${ver.id}`
    );
    if (res?.code === 0) {
      showToast(`已删除版本 v${ver.versionNo}（${ver.versionLabel}）`);
      const nextId = selectedVersionId.value === ver.id ? null : selectedVersionId.value;
      await loadAll(agent.agentCode, nextId);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '删除版本失败', true);
  } finally {
    deletingId.value = null;
  }
}

async function deleteCustomAgent(agent: AgentPromptVO) {
  if (agent.isBuiltin) return;
  const confirmed = await confirmAction({
    title: '删除自定义角色',
    content: `确认删除自定义角色「${agent.name} (${agent.agentCode})」及其全部版本吗？`,
    positiveText: '确认删除',
    type: 'error'
  });
  if (!confirmed) {
    return;
  }
  try {
    const res: any = await adminApi.delete(`/admin/agent-prompts/${agent.agentCode}`);
    if (res?.code === 0) {
      showToast(`已删除自定义 Agent「${agent.name}」`);
      selectedCode.value = 'CHIEF_EDITOR';
      selectedVersionId.value = null;
      await loadAll('CHIEF_EDITOR', null);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '删除自定义 Agent 失败', true);
  }
}

function openNewVersionModal(cloneFromCurrent = false) {
  const agent = currentAgent.value;
  if (!agent) return;
  const nextNo = Math.max(0, ...(agent.versions || []).map((v) => v.versionNo)) + 1;
  newVersionForm.versionLabel = cloneFromCurrent && currentVersion.value
    ? `v${nextNo}.0 基于「${currentVersion.value.versionLabel}」微调版`
    : `v${nextNo}.0 自定义提示词版本`;
  newVersionForm.sceneTag = cloneFromCurrent && currentVersion.value ? currentVersion.value.sceneTag : '自定义场景';
  newVersionForm.changeNote = '';
  newVersionForm.systemPrompt = cloneFromCurrent ? versionDraft.systemPrompt : '';
  newVersionForm.allowedTools = cloneFromCurrent
    ? [...versionDraft.allowedTools]
    : [...(agent.allowedTools || [])];
  newVersionForm.activateImmediately = true;
  showNewVersionModal.value = true;
}

async function submitNewVersion() {
  const agent = currentAgent.value;
  if (!agent) return;
  if (!newVersionForm.versionLabel.trim() || !newVersionForm.systemPrompt.trim()) {
    showToast('版本名称和系统提示词不能为空', true);
    return;
  }
  creatingVersion.value = true;
  try {
    const res: any = await adminApi.post(`/admin/agent-prompts/${agent.agentCode}/versions`, {
      versionLabel: newVersionForm.versionLabel.trim(),
      sceneTag: newVersionForm.sceneTag.trim() || '自定义',
      changeNote: newVersionForm.changeNote.trim(),
      systemPrompt: newVersionForm.systemPrompt.trim(),
      allowedTools: agent.roleType === 'COORDINATOR' || agent.roleType === 'WIZARD' ? [] : newVersionForm.allowedTools,
      activateImmediately: newVersionForm.activateImmediately
    });
    if (res?.code === 0 && res.data) {
      showNewVersionModal.value = false;
      const versions: AgentPromptVersionVO[] = res.data.versions || [];
      const newest = versions.reduce<AgentPromptVersionVO | null>(
        (acc, cur) => (!acc || cur.versionNo > acc.versionNo ? cur : acc),
        null
      );
      showToast(
        newVersionForm.activateImmediately
          ? `已新增版本并切换生效：「${newVersionForm.versionLabel}」`
          : `已新增待命版本：「${newVersionForm.versionLabel}」`
      );
      await loadAll(agent.agentCode, newest ? newest.id : null);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '新增版本失败', true);
  } finally {
    creatingVersion.value = false;
  }
}

function openNewAgentModal() {
  newAgentForm.agentCode = '';
  newAgentForm.name = '';
  newAgentForm.description = '';
  newAgentForm.versionLabel = 'v1.0 初始实战版';
  newAgentForm.sceneTag = '自定义专员';
  newAgentForm.changeNote = '初始化自定义专职子 Agent';
  newAgentForm.systemPrompt = '';
  newAgentForm.allowedTools = ['chatwriter_get_chapter', 'chatwriter_get_book_bible'];
  newAgentForm.enabled = true;
  showNewAgentModal.value = true;
}

async function submitNewAgent() {
  if (!newAgentForm.agentCode.trim() || !newAgentForm.name.trim() || !newAgentForm.systemPrompt.trim()) {
    showToast('Agent 编码、名称与系统提示词均不能为空', true);
    return;
  }
  creatingAgent.value = true;
  try {
    const res: any = await adminApi.post('/admin/agent-prompts', {
      agentCode: newAgentForm.agentCode.trim().toUpperCase(),
      name: newAgentForm.name.trim(),
      description: newAgentForm.description.trim(),
      versionLabel: newAgentForm.versionLabel.trim() || 'v1.0 初始实战版',
      sceneTag: newAgentForm.sceneTag.trim() || '自定义',
      changeNote: newAgentForm.changeNote.trim(),
      systemPrompt: newAgentForm.systemPrompt.trim(),
      allowedTools: newAgentForm.allowedTools,
      enabled: newAgentForm.enabled
    });
    if (res?.code === 0 && res.data) {
      showNewAgentModal.value = false;
      showToast(`已创建自定义专职 Agent「${res.data.name}」，v1 已自动设为生效版本`);
      await loadAll(res.data.agentCode, res.data.activeVersionId || null);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '创建自定义 Agent 失败', true);
  } finally {
    creatingAgent.value = false;
  }
}

onMounted(() => loadAll());
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-5">
    <!-- 顶部栏 -->
    <div class="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[#EFEAE6]">
      <div>
        <h1 class="font-serif text-lg font-bold text-[#16181D]">Agent 系统提示词与版本中心</h1>
        <p class="text-xs text-[#5C606B] mt-1">
          系统初始化预置 5 大内置 Agent 与多套实战场景版本（默认 v1 生效），支持随时切换生效版本、编辑调优与新增自定义角色或版本
        </p>
      </div>
      <div class="flex items-center gap-2">
        <button
          @click="loadAll()"
          class="px-3 py-1.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#D6333F] text-xs font-medium text-[#5C606B] hover:text-[#16181D] inline-flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="loading ? 'animate-spin' : ''" />
          <span>刷新列表</span>
        </button>
        <button
          @click="openNewAgentModal"
          class="px-3.5 py-1.5 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>新增自定义 Agent</span>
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

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- 左侧：内置 + 自定义 Agent 列表 -->
      <div class="lg:col-span-4 space-y-2.5">
        <button
          v-for="item in prompts"
          :key="item.agentCode"
          @click="selectAgent(item.agentCode)"
          class="w-full text-left rounded-xl border p-4 transition-colors space-y-2.5"
          :class="
            selectedCode === item.agentCode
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
            <span
              class="px-2 py-0.5 rounded text-[10px] font-medium shrink-0"
              :class="
                item.roleType === 'COORDINATOR'
                  ? 'bg-[#FDF2F2] text-[#D6333F]'
                  : item.roleType === 'WIZARD'
                    ? 'bg-[#EDF7F6] border border-[#CBE5E2] text-[#1D6F6A]'
                    : item.isBuiltin
                      ? 'bg-[#FAF8F6] border border-[#EFEAE6] text-[#5C606B]'
                      : 'bg-amber-50 border border-amber-200 text-amber-800'
              "
            >
              {{
                item.roleType === 'COORDINATOR'
                  ? '总控主编'
                  : item.roleType === 'WIZARD'
                    ? '开书向导'
                    : item.isBuiltin
                      ? '内置专员'
                      : '自定义专员'
              }}
            </span>
          </div>

          <p class="text-[11.5px] text-[#5C606B] line-clamp-2 leading-relaxed">
            {{ item.description || '未填写职责描述' }}
          </p>

          <!-- 当前生效版本显著标注 -->
          <div class="px-2.5 py-1.5 rounded-lg bg-[#EFF8F7] border border-[#CBE7E4] flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0 text-[11px] font-medium text-[#1D6F6A]">
              <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
              <span class="truncate">生效中 · v{{ item.activeVersionNo }} {{ item.activeVersionLabel }}</span>
            </div>
          </div>

          <div class="flex items-center justify-between text-[10.5px] text-[#8A8E99] pt-1 border-t border-[#F4F0EC] tabular-nums">
            <span class="font-mono truncate">{{ item.agentCode }}</span>
            <div class="flex items-center gap-2 shrink-0">
              <span>共 {{ item.versionCount }} 个版本</span>
              <span>·</span>
              <span>{{ item.charCount }} 字</span>
            </div>
          </div>
        </button>
      </div>

      <!-- 右侧：Agent 版本切换与提示词编辑器 -->
      <div v-if="currentAgent" class="lg:col-span-8 space-y-4">
        <!-- 1. Agent 头部与启停/基础信息 -->
        <div class="bg-white rounded-xl border border-[#EFEAE6] overflow-hidden">
          <div class="px-5 py-4 bg-[#FAF8F6] border-b border-[#EFEAE6] flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-8 h-8 rounded-lg bg-[#D6333F] text-white flex items-center justify-center shrink-0">
                <Bot class="w-4 h-4" />
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-serif text-sm font-bold text-[#16181D]">{{ currentAgent.name }}</span>
                  <span class="text-[11px] font-mono text-[#8A8E99]">{{ currentAgent.agentCode }}</span>
                  <span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10.5px] font-medium text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 class="w-3 h-3" />
                    <span>当前生效：v{{ currentAgent.activeVersionNo }} · {{ currentAgent.activeVersionLabel }}</span>
                  </span>
                </div>
                <div class="text-[11px] text-[#5C606B] mt-0.5">
                  {{ currentAgent.description }}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                @click="showAgentMetaEdit = !showAgentMetaEdit"
                class="px-2.5 py-1 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#D6333F] text-[11px] text-[#5C606B] hover:text-[#16181D] inline-flex items-center gap-1"
              >
                <Pencil class="w-3 h-3" />
                <span>改名/简介</span>
              </button>
              <button
                v-if="!currentAgent.isBuiltin"
                type="button"
                @click="deleteCustomAgent(currentAgent)"
                class="px-2.5 py-1 rounded-lg bg-white border border-[#F8D4D7] text-[11px] text-[#D6333F] hover:bg-[#FDF2F2] inline-flex items-center gap-1"
              >
                <Trash2 class="w-3 h-3" />
                <span>删除角色</span>
              </button>
              <label class="inline-flex items-center gap-1.5 text-xs font-medium text-[#16181D] cursor-pointer">
                <input
                  type="checkbox"
                  :checked="currentAgent.enabled"
                  @change="toggleAgentEnabled(currentAgent)"
                  class="accent-[#D6333F] w-4 h-4"
                />
                <span>启用编排</span>
              </label>
            </div>
          </div>

          <!-- 可折叠的角色名称简介修改 -->
          <div v-if="showAgentMetaEdit" class="p-4 bg-white border-b border-[#EFEAE6] grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
            <div class="sm:col-span-4">
              <label class="block font-medium text-[#5C606B] mb-1">角色展示名称</label>
              <input
                v-model="agentMetaDraft.name"
                type="text"
                class="w-full px-3 py-1.5 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-6">
              <label class="block font-medium text-[#5C606B] mb-1">职责说明</label>
              <input
                v-model="agentMetaDraft.description"
                type="text"
                class="w-full px-3 py-1.5 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div class="sm:col-span-2">
              <button
                type="button"
                @click="saveAgentMeta"
                class="w-full px-3 py-1.5 rounded-lg bg-[#16181D] text-white font-medium hover:bg-[#2B2E36]"
              >
                保存名称
              </button>
            </div>
          </div>

          <!-- 2. 版本矩阵列表：明确标注哪个版本当前生效，支持一键切换与新增自定义版本 -->
          <div class="p-4 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="text-xs font-semibold text-[#16181D] inline-flex items-center gap-1.5">
                <Layers class="w-3.5 h-3.5 text-[#D6333F]" />
                <span>版本库（共 {{ currentAgent.versions.length }} 个，点击切换查看或一键切换线上生效版本）</span>
              </div>
              <button
                type="button"
                @click="openNewVersionModal(false)"
                class="px-2.5 py-1 rounded-lg bg-[#FAF8F6] border border-[#EFEAE6] hover:border-[#D6333F] text-[11px] font-medium text-[#16181D] inline-flex items-center gap-1 transition-colors"
              >
                <Plus class="w-3 h-3 text-[#D6333F]" />
                <span>新增自定义版本</span>
              </button>
            </div>

            <div class="space-y-2">
              <div
                v-for="ver in currentAgent.versions"
                :key="ver.id"
                @click="selectedVersionId = ver.id"
                class="rounded-xl border px-3.5 py-2.5 cursor-pointer transition-colors flex flex-wrap items-center justify-between gap-3"
                :class="
                  currentVersion?.id === ver.id
                    ? 'bg-[#FAF8F6] border-[#D6333F]'
                    : ver.isActive
                      ? 'bg-[#F3FAF9] border-[#B8DFDB] hover:border-[#1D6F6A]'
                      : 'bg-white border-[#EFEAE6] hover:border-[#D6D0C8]'
                "
              >
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      v-if="ver.isActive"
                      class="px-2 py-0.5 rounded-full bg-[#1D6F6A] text-white text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 class="w-3 h-3" />
                      <span>当前生效</span>
                    </span>
                    <span
                      v-else
                      class="px-2 py-0.5 rounded-full bg-[#F4F0EC] text-[#5C606B] text-[10px] font-medium"
                    >
                      待命版本
                    </span>
                    <span class="font-mono text-[11px] font-bold text-[#16181D]">v{{ ver.versionNo }}</span>
                    <span class="text-xs font-semibold text-[#16181D] truncate">{{ ver.versionLabel }}</span>
                    <span class="px-1.5 py-0.5 rounded bg-white border border-[#EFEAE6] text-[10px] text-[#5C606B]">
                      {{ ver.sceneTag }}
                    </span>
                    <span
                      class="px-1.5 py-0.5 rounded text-[10px]"
                      :class="ver.isBuiltin ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-700'"
                    >
                      {{ ver.isBuiltin ? '系统预置' : '自定义' }}
                    </span>
                    <span
                      v-if="ver.isBuiltin && ver.isCustomized"
                      class="text-[10px] text-[#B45309] font-medium"
                    >
                      · 已改写
                    </span>
                  </div>
                  <div class="text-[11px] text-[#8A8E99] truncate">
                    {{ ver.changeNote || '暂无版本说明' }} · {{ ver.charCount }} 字
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0" @click.stop>
                  <button
                    v-if="!ver.isActive"
                    type="button"
                    @click="activateVersion(ver)"
                    :disabled="activatingId === ver.id"
                    class="px-2.5 py-1 rounded-lg bg-[#1D6F6A] hover:bg-[#165955] text-white text-[11px] font-medium transition-colors disabled:opacity-50"
                  >
                    {{ activatingId === ver.id ? '切换中...' : '设为生效' }}
                  </button>
                  <button
                    v-if="!ver.isBuiltin && !ver.isActive"
                    type="button"
                    @click="deleteCustomVersion(ver)"
                    :disabled="deletingId === ver.id"
                    title="删除此自定义版本"
                    class="p-1.5 rounded-lg border border-[#EFEAE6] hover:border-[#D6333F] text-[#8A8E99] hover:text-[#D6333F] bg-white transition-colors"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. 当前选中版本的详细提示词编辑器 -->
        <div v-if="currentVersion" class="bg-white rounded-xl border border-[#EFEAE6] overflow-hidden">
          <!-- 状态横幅：告知是否正在编辑线上生效版本 -->
          <div
            class="px-5 py-2.5 border-b text-xs flex flex-wrap items-center justify-between gap-2"
            :class="
              currentVersion.isActive
                ? 'bg-[#EFF8F7] border-[#CBE7E4] text-[#1D6F6A]'
                : 'bg-[#FAF8F6] border-[#EFEAE6] text-[#5C606B]'
            "
          >
            <div class="font-medium inline-flex items-center gap-1.5">
              <CheckCircle2 v-if="currentVersion.isActive" class="w-3.5 h-3.5" />
              <span>
                {{
                  currentVersion.isActive
                    ? `正在编辑「当前生效版本 v${currentVersion.versionNo}」，保存后通过 BookBible 哈希比对热同步至全站会话`
                    : `正在编辑「待命版本 v${currentVersion.versionNo}」，保存仅更新版本库，不影响线上正在使用的版本`
                }}
              </span>
            </div>
            <span class="text-[11px] font-mono">Version ID: {{ currentVersion.id }}</span>
          </div>

          <div class="p-5 space-y-4 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div class="sm:col-span-5">
                <label class="block font-medium text-[#5C606B] mb-1">版本名称</label>
                <input
                  v-model="versionDraft.versionLabel"
                  type="text"
                  class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
                />
              </div>
              <div class="sm:col-span-3">
                <label class="block font-medium text-[#5C606B] mb-1">适用场景标签</label>
                <input
                  v-model="versionDraft.sceneTag"
                  type="text"
                  placeholder="如：网文连载 / 漫剧剧本"
                  class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
                />
              </div>
              <div class="sm:col-span-4">
                <label class="block font-medium text-[#5C606B] mb-1">版本说明 / 调优备注</label>
                <input
                  v-model="versionDraft.changeNote"
                  type="text"
                  placeholder="说明本版本核心侧重点"
                  class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
                />
              </div>
            </div>

            <!-- 提示词正文 -->
            <div>
              <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label class="font-medium text-[#16181D] inline-flex items-center gap-1.5">
                  <Sparkles class="w-3.5 h-3.5 text-[#D6333F]" />
                  <span>系统提示词（System Prompt）</span>
                </label>
                <div class="flex items-center gap-3 text-[11px] text-[#8A8E99] tabular-nums">
                  <span>{{ draftChars }} 字 · 约 {{ draftTokens }} Tokens</span>
                  <span v-if="draftChars > 900" class="text-[#B45309] font-medium">
                    建议控制在 700 字以内，为长篇正文的上下文保留空间
                  </span>
                </div>
              </div>
              <textarea
                v-model="versionDraft.systemPrompt"
                rows="9"
                class="w-full px-3.5 py-3 rounded-xl border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white text-[13px] leading-[1.75] text-[#16181D] outline-none focus:border-[#D6333F] resize-y"
                placeholder="输入该版本 Agent 的角色定位、创作红线与工具调用纪律..."
              />
            </div>

            <!-- 授权工具子集 -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-medium text-[#16181D] inline-flex items-center gap-1.5">
                  <Wrench class="w-3.5 h-3.5 text-[#1D6F6A]" />
                  <span>本版本授权 MCP 工具子集</span>
                </span>
                <span class="text-[11px] text-[#8A8E99]">
                  {{
                    currentAgent.roleType === 'COORDINATOR'
                      ? '总控主编统一编排并按子 Agent 所勾选工具下发 tool_names'
                      : currentAgent.roleType === 'WIZARD'
                        ? '开书向导由 Spring AI 网关适配器直接调用，JSON 输出契约已自动保护'
                        : `已勾选 ${versionDraft.allowedTools.length} / ${mcpTools.length} 个工具（防越权隔离）`
                  }}
                </span>
              </div>

              <div
                v-if="currentAgent.roleType === 'COORDINATOR' || currentAgent.roleType === 'WIZARD'"
                class="px-3.5 py-2.5 rounded-xl bg-[#FAF8F6] border border-[#EFEAE6] text-[11.5px] text-[#5C606B] flex items-center gap-2"
              >
                <ShieldCheck class="w-4 h-4 text-[#1D6F6A] shrink-0" />
                <span>
                  {{
                    currentAgent.roleType === 'WIZARD'
                      ? '该向导提示词直连 Spring AI 模型网关生成结构化开书资产，无需绑定 MCP 工具；系统会在执行时自动附加固定 JSON Schema 约束，可放心调整业务提示词。'
                      : '主编 Agent 自身不限制工具，派活时将严格按对应专员当前生效版本中勾选的工具下发授权。'
                  }}
                </span>
              </div>

              <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-1">
                <label
                  v-for="tool in mcpTools"
                  :key="tool.name"
                  class="flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors"
                  :class="
                    versionDraft.allowedTools.includes(tool.name)
                      ? 'bg-[#EFF8F7]/70 border-[#BBE0DD]'
                      : 'bg-[#FAF8F6] border-[#EFEAE6] hover:bg-white'
                  "
                >
                  <input
                    type="checkbox"
                    :checked="versionDraft.allowedTools.includes(tool.name)"
                    @change="toggleArrayItem(versionDraft.allowedTools, tool.name)"
                    class="accent-[#1D6F6A] mt-0.5 shrink-0"
                  />
                  <div class="min-w-0">
                    <div class="font-mono text-[11px] font-semibold text-[#16181D] truncate">{{ tool.name }}</div>
                    <div class="text-[10.5px] text-[#8A8E99] line-clamp-1">{{ tool.description }}</div>
                  </div>
                </label>
              </div>
            </div>

            <!-- 内置版本初始基线参考 -->
            <div v-if="currentVersion.isBuiltin" class="rounded-xl border border-[#EFEAE6] overflow-hidden">
              <button
                type="button"
                @click="showBaseline = !showBaseline"
                class="w-full px-3.5 py-2.5 bg-[#FAF8F6] flex items-center justify-between text-[11.5px] font-medium text-[#5C606B] hover:text-[#16181D]"
              >
                <span>查看 SQL 初始化预置基线（v{{ currentVersion.versionNo }} 出厂默认参考）</span>
                <ChevronDown v-if="showBaseline" class="w-4 h-4" />
                <ChevronRight v-else class="w-4 h-4" />
              </button>
              <div v-if="showBaseline" class="p-3.5 bg-white border-t border-[#EFEAE6] text-[12px] leading-[1.7] text-[#5C606B] whitespace-pre-wrap">
                {{ currentVersion.defaultPrompt }}
              </div>
            </div>
          </div>

          <!-- 底部操作栏 -->
          <div class="px-5 py-3.5 bg-[#FAF8F6] border-t border-[#EFEAE6] flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex flex-wrap items-center gap-2">
              <button
                v-if="currentVersion.isBuiltin"
                type="button"
                @click="resetCurrentVersionBaseline"
                :disabled="resetting || !currentVersion.isCustomized"
                class="px-3 py-1.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#D6333F] text-xs font-medium text-[#5C606B] hover:text-[#D6333F] inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RotateCcw class="w-3.5 h-3.5" />
                <span>{{ resetting ? '恢复中...' : '恢复出厂基线' }}</span>
              </button>

              <button
                type="button"
                @click="openNewVersionModal(true)"
                class="px-3 py-1.5 rounded-lg bg-white border border-[#EFEAE6] hover:border-[#1D6F6A] text-xs font-medium text-[#5C606B] hover:text-[#1D6F6A] inline-flex items-center gap-1.5 transition-colors"
              >
                <CopyPlus class="w-3.5 h-3.5" />
                <span>另存为新版本</span>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                v-if="!currentVersion.isActive"
                type="button"
                @click="activateVersion(currentVersion)"
                :disabled="activatingId === currentVersion.id || isVersionDirty"
                :title="isVersionDirty ? '请先保存当前修改再切换生效' : ''"
                class="px-3.5 py-2 rounded-lg bg-[#1D6F6A] hover:bg-[#165955] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <CheckCircle2 class="w-3.5 h-3.5" />
                <span>设为当前生效</span>
              </button>

              <button
                type="button"
                @click="saveCurrentVersion"
                :disabled="saving || !isVersionDirty"
                class="px-4 py-2 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Save class="w-3.5 h-3.5" />
                <span>{{ saving ? '保存中...' : currentVersion.isActive ? '保存并热生效' : '保存版本草稿' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 弹窗 1：新增自定义版本（纯白实底） -->
    <div
      v-if="showNewVersionModal && currentAgent"
      class="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div class="bg-white rounded-2xl border border-[#EFEAE6] shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 bg-[#FAF8F6] border-b border-[#EFEAE6] flex items-center justify-between">
          <div>
            <h3 class="font-serif text-sm font-bold text-[#16181D]">
              为「{{ currentAgent.name }}」新增自定义版本
            </h3>
            <p class="text-[11px] text-[#5C606B] mt-0.5">新增后可保留多套场景提示词随时一键切换生效</p>
          </div>
          <button @click="showNewVersionModal = false" class="p-1 text-[#8A8E99] hover:text-[#16181D]">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block font-medium text-[#5C606B] mb-1">版本名称 *</label>
              <input
                v-model="newVersionForm.versionLabel"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div>
              <label class="block font-medium text-[#5C606B] mb-1">适用场景标签</label>
              <input
                v-model="newVersionForm.sceneTag"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
          </div>

          <div>
            <label class="block font-medium text-[#5C606B] mb-1">调优说明</label>
            <input
              v-model="newVersionForm.changeNote"
              type="text"
              placeholder="例如：强化末世题材冷峻描写与短句节奏"
              class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
            />
          </div>

          <div>
            <label class="block font-medium text-[#5C606B] mb-1">系统提示词（System Prompt） *</label>
            <textarea
              v-model="newVersionForm.systemPrompt"
              rows="7"
              placeholder="输入本版本的完整系统指令..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white text-[13px] leading-[1.7] outline-none focus:border-[#D6333F]"
            />
          </div>

          <div v-if="currentAgent.roleType !== 'COORDINATOR' && currentAgent.roleType !== 'WIZARD'" class="space-y-1.5">
            <div class="font-medium text-[#5C606B]">授权 MCP 工具子集</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-1 border border-[#EFEAE6] rounded-xl bg-[#FAF8F6]">
              <label
                v-for="tool in mcpTools"
                :key="tool.name"
                class="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white cursor-pointer"
              >
                <input
                  type="checkbox"
                  :checked="newVersionForm.allowedTools.includes(tool.name)"
                  @change="toggleArrayItem(newVersionForm.allowedTools, tool.name)"
                  class="accent-[#1D6F6A]"
                />
                <span class="font-mono text-[11px] text-[#16181D] truncate">{{ tool.name }}</span>
              </label>
            </div>
          </div>

          <label class="inline-flex items-center gap-2 cursor-pointer font-medium text-[#16181D]">
            <input v-model="newVersionForm.activateImmediately" type="checkbox" class="accent-[#1D6F6A] w-4 h-4" />
            <span>创建后立即设为当前生效版本（热同步全站）</span>
          </label>
        </div>

        <div class="px-5 py-3.5 bg-[#FAF8F6] border-t border-[#EFEAE6] flex justify-end gap-2">
          <button
            @click="showNewVersionModal = false"
            class="px-3.5 py-2 rounded-lg bg-white border border-[#EFEAE6] text-xs font-medium text-[#5C606B]"
          >
            取消
          </button>
          <button
            @click="submitNewVersion"
            :disabled="creatingVersion"
            class="px-4 py-2 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium disabled:opacity-50"
          >
            {{ creatingVersion ? '创建中...' : '确认创建版本' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 弹窗 2：新增自定义专职 Agent（纯白实底） -->
    <div
      v-if="showNewAgentModal"
      class="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div class="bg-white rounded-2xl border border-[#EFEAE6] shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-5 py-4 bg-[#FAF8F6] border-b border-[#EFEAE6] flex items-center justify-between">
          <div>
            <h3 class="font-serif text-sm font-bold text-[#16181D]">新增自定义专职子 Agent</h3>
            <p class="text-[11px] text-[#5C606B] mt-0.5">
              创建后会自动挂载到主编 Agent 调度池，并生成默认生效的 v1 版本
            </p>
          </div>
          <button @click="showNewAgentModal = false" class="p-1 text-[#8A8E99] hover:text-[#16181D]">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 overflow-y-auto space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block font-medium text-[#5C606B] mb-1">Agent 编码（大写英文/下划线） *</label>
              <input
                v-model="newAgentForm.agentCode"
                type="text"
                placeholder="例如：STORYBOARD_AGENT"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] font-mono outline-none focus:border-[#D6333F]"
              />
            </div>
            <div>
              <label class="block font-medium text-[#5C606B] mb-1">角色名称 *</label>
              <input
                v-model="newAgentForm.name"
                type="text"
                placeholder="例如：分镜台本子Agent"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block font-medium text-[#5C606B] mb-1">初始版本名称</label>
              <input
                v-model="newAgentForm.versionLabel"
                type="text"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
            <div>
              <label class="block font-medium text-[#5C606B] mb-1">职责说明</label>
              <input
                v-model="newAgentForm.description"
                type="text"
                placeholder="简述主编应在何种场景委派它"
                class="w-full px-3 py-2 rounded-lg border border-[#EFEAE6] outline-none focus:border-[#D6333F]"
              />
            </div>
          </div>

          <div>
            <label class="block font-medium text-[#5C606B] mb-1">初始系统提示词（System Prompt） *</label>
            <textarea
              v-model="newAgentForm.systemPrompt"
              rows="6"
              placeholder="输入该自定义专员的工作边界、创作规范与工具调用要求..."
              class="w-full px-3.5 py-2.5 rounded-xl border border-[#EFEAE6] bg-[#FAF8F6] focus:bg-white text-[13px] leading-[1.7] outline-none focus:border-[#D6333F]"
            />
          </div>

          <div class="space-y-1.5">
            <div class="font-medium text-[#5C606B]">授权 MCP 工具子集</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-1 border border-[#EFEAE6] rounded-xl bg-[#FAF8F6]">
              <label
                v-for="tool in mcpTools"
                :key="tool.name"
                class="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white cursor-pointer"
              >
                <input
                  type="checkbox"
                  :checked="newAgentForm.allowedTools.includes(tool.name)"
                  @change="toggleArrayItem(newAgentForm.allowedTools, tool.name)"
                  class="accent-[#1D6F6A]"
                />
                <span class="font-mono text-[11px] text-[#16181D] truncate">{{ tool.name }}</span>
              </label>
            </div>
          </div>
        </div>

        <div class="px-5 py-3.5 bg-[#FAF8F6] border-t border-[#EFEAE6] flex justify-end gap-2">
          <button
            @click="showNewAgentModal = false"
            class="px-3.5 py-2 rounded-lg bg-white border border-[#EFEAE6] text-xs font-medium text-[#5C606B]"
          >
            取消
          </button>
          <button
            @click="submitNewAgent"
            :disabled="creatingAgent"
            class="px-4 py-2 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium disabled:opacity-50"
          >
            {{ creatingAgent ? '创建中...' : '确认创建并启用' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
