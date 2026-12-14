<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { NSelect } from 'naive-ui';
import {
  Clock,
  Upload,
  Play,
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Package,
  Power
} from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';

interface AgentOsSkillRow {
  id: string;
  name: string;
  display_name?: string;
  version: string;
  status: string;
  description?: string;
}

interface ScheduleRow {
  id: string;
  name: string;
  description: string;
  cron_expr: string;
  timezone: string;
  instructions: string;
  prompt: string;
  model: string;
  skill_names: string[];
  enabled: boolean;
  next_run_at: string | null;
  last_triggered_at: string | null;
  last_session_id: string | null;
  last_task_id: string | null;
  last_status: string;
  last_error: string;
  run_count: number;
}

const loading = ref(false);
const uploading = ref(false);
const saving = ref(false);
const triggeringId = ref('');
const notice = ref('');
const errorMsg = ref('');

const agentSkills = ref<AgentOsSkillRow[]>([]);
const schedules = ref<ScheduleRow[]>([]);
const modelOptions = ref<{ label: string; value: string }[]>([]);

const createOpen = ref(false);
const form = ref({
  name: '每日爆款榜单采集（番茄/七猫/书旗）',
  description: '每日凌晨定时运行 Python 插件采集公开热榜与试读风格，解析基因卡后通过 MCP 回写平台。',
  cron_expr: '0 4 * * *',
  timezone: 'Asia/Shanghai',
  model: '',
  skill_names: ['daily-hot-rank'],
  prompt:
    '请按照 daily-hot-rank 插件指引执行：先调用 sandbox.run_skill_script 运行 scripts/fetch_ranks.py 获取番茄、七猫、书旗公开热榜与免费试读样章，再为每本书提炼 100% 原创的风格基因卡与示范金句，最后按平台调用 chatwriter_upsert_hot_rank_books 回写至每日爆款榜。',
  enabled: true
});

const skillSelectOptions = computed(() =>
  agentSkills.value.map((s) => ({
    label: `${s.display_name || s.name} (${s.name} v${s.version})`,
    value: s.name
  }))
);

function toast(msg: string, isError = false) {
  if (isError) {
    errorMsg.value = msg;
    notice.value = '';
  } else {
    notice.value = msg;
    errorMsg.value = '';
  }
}

async function loadAll() {
  loading.value = true;
  try {
    const [skRes, schRes, modelRes]: any[] = await Promise.all([
      adminApi.get('/admin/agentos-skills').catch(() => null),
      adminApi.get('/admin/schedules').catch(() => null),
      adminApi.get('/admin/models').catch(() => null)
    ]);
    if (skRes?.code === 0 && skRes.data) {
      agentSkills.value = skRes.data.items || [];
    }
    if (schRes?.code === 0 && schRes.data) {
      schedules.value = schRes.data.items || [];
    }
    if (modelRes?.code === 0 && Array.isArray(modelRes.data)) {
      modelOptions.value = [
        { label: '使用 AgentOS 默认模型', value: '' },
        ...modelRes.data.map((m: any) => ({
          label: `${m.displayName || m.modelId} (${m.modelId})`,
          value: m.modelId
        }))
      ];
    }
  } finally {
    loading.value = false;
  }
}

async function handleZipUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  uploading.value = true;
  try {
    const fd = new FormData();
    fd.append('file', file);
    const res: any = await adminApi.post('/admin/agentos-skills/upload-zip?autoActivate=true', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    if (res?.code === 0) {
      toast(`插件包「${res.data?.name || file.name}」已上传至 AgentOS 并自动启用`);
      await loadAll();
    } else {
      toast(res?.message || '插件包上传失败', true);
    }
  } catch (err: any) {
    toast(err?.response?.data?.message || err?.message || '上传失败', true);
  } finally {
    uploading.value = false;
    input.value = '';
  }
}

async function handleCreateSchedule() {
  if (!form.value.name.trim() || !form.value.cron_expr.trim() || !form.value.prompt.trim()) {
    toast('请填写任务名称、Cron 表达式与执行指令', true);
    return;
  }
  saving.value = true;
  try {
    const res: any = await adminApi.post('/admin/schedules', form.value);
    if (res?.code === 0) {
      toast(`定时任务「${form.value.name}」创建成功`);
      createOpen.value = false;
      await loadAll();
    } else {
      toast(res?.message || '创建定时任务失败', true);
    }
  } catch (err: any) {
    toast(err?.response?.data?.message || err?.message || '创建定时任务失败', true);
  } finally {
    saving.value = false;
  }
}

async function toggleEnabled(row: ScheduleRow) {
  try {
    const res: any = await adminApi.patch(`/admin/schedules/${row.id}`, { enabled: !row.enabled });
    if (res?.code === 0) {
      toast(row.enabled ? '已暂停定时任务' : '已启用定时任务');
      await loadAll();
    }
  } catch (err: any) {
    toast(err?.response?.data?.message || err?.message || '状态更新失败', true);
  }
}

async function triggerNow(row: ScheduleRow) {
  triggeringId.value = row.id;
  try {
    const res: any = await adminApi.post(`/admin/schedules/${row.id}/trigger`);
    if (res?.code === 0) {
      toast(`已投递至 AgentOS 队列执行（Task: ${res.data?.task_id || '已排队'}）`);
      await loadAll();
    } else {
      toast(res?.message || '手动触发失败', true);
    }
  } catch (err: any) {
    toast(err?.response?.data?.message || err?.message || '手动触发失败', true);
  } finally {
    triggeringId.value = '';
  }
}

async function deleteRow(row: ScheduleRow) {
  try {
    const res: any = await adminApi.delete(`/admin/schedules/${row.id}`);
    if (res?.code === 0) {
      toast(`已删除定时任务「${row.name}」`);
      await loadAll();
    }
  } catch (err: any) {
    toast(err?.response?.data?.message || err?.message || '删除失败', true);
  }
}

function formatTime(iso: string | null) {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 19);
}

onMounted(loadAll);
</script>

<template>
  <div class="space-y-5">
    <!-- 顶部提示 -->
    <div
      v-if="notice"
      class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2"
    >
      <CheckCircle2 class="w-4 h-4 shrink-0" />
      <span>{{ notice }}</span>
    </div>
    <div
      v-if="errorMsg"
      class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 flex items-center gap-2"
    >
      <AlertCircle class="w-4 h-4 shrink-0" />
      <span>{{ errorMsg }}</span>
    </div>

    <!-- 1. AgentOS Python 插件包（Skill Zip）上传区 -->
    <section class="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-bold text-[#111827] flex items-center gap-2">
            <Package class="w-4 h-4 text-[#D6333F]" />
            <span>AgentOS Python 脚本插件包（Skill Zip）</span>
          </h2>
          <p class="text-xs text-[#6B7280] mt-1">
            上传含 <code class="px-1 py-0.5 rounded bg-[#F3F4F6]">SKILL.md</code> 与
            <code class="px-1 py-0.5 rounded bg-[#F3F4F6]">scripts/*.py</code> 的压缩包至 AgentOS，Agent 可通过隔离沙箱定时运行脚本并回写数据。
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            @click="loadAll"
            class="h-9 px-3 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151] inline-flex items-center gap-1.5"
          >
            <RefreshCw class="w-3.5 h-3.5" :class="loading ? 'animate-spin' : ''" />
            刷新
          </button>
          <label
            class="h-9 px-4 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload class="w-3.5 h-3.5" />
            <span>{{ uploading ? '正在上传...' : '上传 .zip 插件包' }}</span>
            <input type="file" accept=".zip" class="hidden" :disabled="uploading" @change="handleZipUpload" />
          </label>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <div
          v-for="s in agentSkills"
          :key="s.id"
          class="rounded-lg border border-[#EAECEF] bg-[#FAFAFA] p-3.5 space-y-1.5"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-[#111827] truncate">{{ s.display_name || s.name }}</span>
            <span
              class="text-[10.5px] px-2 py-0.5 rounded-full font-medium shrink-0"
              :class="
                s.status === 'active'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-zinc-100 text-zinc-600'
              "
            >
              {{ s.status }}
            </span>
          </div>
          <div class="text-[11px] font-mono text-[#6B7280]">{{ s.name }} · v{{ s.version }}</div>
          <p class="text-[11.5px] text-[#4B5563] line-clamp-2">{{ s.description || '无描述' }}</p>
        </div>

        <div
          v-if="agentSkills.length === 0"
          class="col-span-full py-6 text-center text-xs text-[#9CA3AF] border border-dashed border-[#E5E7EB] rounded-lg"
        >
          暂无已上传至 AgentOS 的平台 Skill / Python 插件包。
        </div>
      </div>
    </section>

    <!-- 2. AgentOS 定时任务调度列表 -->
    <section class="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-sm font-bold text-[#111827] flex items-center gap-2">
            <Clock class="w-4 h-4 text-[#D6333F]" />
            <span>AgentOS 定时任务（Cron Schedules）</span>
          </h2>
          <p class="text-xs text-[#6B7280] mt-1">
            到点自动创建 Agent 会话、挂载指定 Python 插件包并向模型下发指令，支持随时手动触发一次。
          </p>
        </div>

        <button
          type="button"
          @click="createOpen = !createOpen"
          class="h-9 px-4 rounded-lg bg-[#111827] hover:bg-[#1F2937] text-white text-xs font-medium inline-flex items-center gap-1.5"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>{{ createOpen ? '收起新建表单' : '新建定时任务' }}</span>
        </button>
      </div>

      <!-- 新建定时任务表单 -->
      <div v-if="createOpen" class="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-3">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-medium text-[#374151] mb-1">任务名称</label>
            <input
              v-model="form.name"
              class="w-full h-9 px-3 rounded-lg bg-white border border-[#E5E7EB] text-xs outline-none focus:border-[#D6333F]"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-[#374151] mb-1">Cron 表达式（分 时 日 月 周）</label>
            <input
              v-model="form.cron_expr"
              placeholder="0 4 * * *"
              class="w-full h-9 px-3 rounded-lg bg-white border border-[#E5E7EB] text-xs font-mono outline-none focus:border-[#D6333F]"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-[#374151] mb-1">执行模型</label>
            <NSelect v-model:value="form.model" size="small" :options="modelOptions" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-[#374151] mb-1">挂载的 AgentOS 插件 / Skill</label>
          <NSelect
            v-model:value="form.skill_names"
            multiple
            filterable
            tag
            size="small"
            :options="skillSelectOptions"
            placeholder="选择或输入 Skill 名称，例如 daily-hot-rank"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-[#374151] mb-1">定时触发指令（发送给 Agent）</label>
          <textarea
            v-model="form.prompt"
            rows="3"
            class="w-full p-3 rounded-lg bg-white border border-[#E5E7EB] text-xs outline-none focus:border-[#D6333F]"
          />
        </div>

        <div class="flex items-center justify-end gap-2">
          <button
            type="button"
            @click="createOpen = false"
            class="h-8 px-3.5 rounded-lg border border-[#E5E7EB] bg-white text-xs text-[#4B5563]"
          >
            取消
          </button>
          <button
            type="button"
            :disabled="saving"
            @click="handleCreateSchedule"
            class="h-8 px-4 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium disabled:opacity-50"
          >
            {{ saving ? '保存中...' : '保存并启用定时任务' }}
          </button>
        </div>
      </div>

      <!-- 定时任务列表 -->
      <div class="space-y-3">
        <article
          v-for="row in schedules"
          :key="row.id"
          class="rounded-xl border border-[#EAECEF] bg-white p-4 space-y-3"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="space-y-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h3 class="text-sm font-semibold text-[#111827]">{{ row.name }}</h3>
                <span class="px-2 py-0.5 rounded bg-[#F3F4F6] text-[#374151] font-mono text-[11px]">
                  {{ row.cron_expr }} ({{ row.timezone }})
                </span>
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-medium"
                  :class="row.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'"
                >
                  {{ row.enabled ? '已启用' : '已暂停' }}
                </span>
              </div>
              <p class="text-xs text-[#6B7280] line-clamp-2">{{ row.prompt }}</p>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                :disabled="triggeringId === row.id"
                @click="triggerNow(row)"
                class="h-8 px-3 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Play class="w-3.5 h-3.5" />
                <span>{{ triggeringId === row.id ? '触发中...' : '立即运行' }}</span>
              </button>
              <button
                type="button"
                @click="toggleEnabled(row)"
                class="h-8 px-3 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151] inline-flex items-center gap-1"
              >
                <Power class="w-3.5 h-3.5" />
                <span>{{ row.enabled ? '暂停' : '启用' }}</span>
              </button>
              <button
                type="button"
                @click="deleteRow(row)"
                class="h-8 w-8 rounded-lg border border-[#E5E7EB] bg-white hover:bg-rose-50 hover:text-rose-600 text-[#6B7280] inline-flex items-center justify-center"
                title="删除任务"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2.5 border-t border-[#F3F4F6] text-[11.5px]">
            <div>
              <div class="text-[#9CA3AF]">挂载插件</div>
              <div class="font-mono text-[#374151] mt-0.5">{{ row.skill_names.join(', ') || '无' }}</div>
            </div>
            <div>
              <div class="text-[#9CA3AF]">下次计划触发</div>
              <div class="text-[#111827] mt-0.5 tabular-nums">{{ formatTime(row.next_run_at) }}</div>
            </div>
            <div>
              <div class="text-[#9CA3AF]">最近触发 / 累计次数</div>
              <div class="text-[#111827] mt-0.5 tabular-nums">
                {{ formatTime(row.last_triggered_at) }} · {{ row.run_count }} 次
              </div>
            </div>
            <div>
              <div class="text-[#9CA3AF]">最近状态</div>
              <div class="font-medium mt-0.5" :class="row.last_status === 'FAILED' ? 'text-rose-600' : 'text-emerald-700'">
                {{ row.last_status || 'IDLE' }}
              </div>
            </div>
          </div>

          <div v-if="row.last_error" class="text-[11px] text-rose-600 bg-rose-50 px-3 py-1.5 rounded-lg">
            最近异常：{{ row.last_error }}
          </div>
        </article>

        <div
          v-if="schedules.length === 0"
          class="py-10 text-center text-xs text-[#9CA3AF] border border-dashed border-[#E5E7EB] rounded-xl"
        >
          还没有配置 AgentOS 定时任务，点击右上角「新建定时任务」即可为已上传的 Python 插件配置 Cron 自动运行。
        </div>
      </div>
    </section>
  </div>
</template>
