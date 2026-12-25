<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { NSelect, NSwitch, NModal, NInputNumber } from 'naive-ui';
import {
  Tags,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  Flame,
  CheckCircle2,
  X
} from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';
import { useAdminConfirm } from '@/composables/useAdminConfirm';

interface BookMetaTagItem {
  id: number;
  tagGroup: 'MAIN_CATEGORY' | 'CORE_ELEMENT' | string;
  subGroup: string;
  name: string;
  channelScope: string;
  description: string;
  isHot: boolean;
  enabled: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

const GROUP_OPTIONS = [
  { label: '主分类（题材大类）', value: 'MAIN_CATEGORY' },
  { label: '核心元素（卖点/流派标签）', value: 'CORE_ELEMENT' }
];

const CHANNEL_OPTIONS = [
  { label: '全频道通用', value: 'ALL' },
  { label: '男频', value: 'MALE' },
  { label: '女频', value: 'FEMALE' },
  { label: '短篇', value: 'SHORT' },
  { label: '短剧 / 漫剧', value: 'DRAMA' }
];

const CHANNEL_LABEL_MAP: Record<string, string> = {
  ALL: '全频道',
  MALE: '男频',
  FEMALE: '女频',
  SHORT: '短篇',
  DRAMA: '短剧/漫剧'
};

const SUB_GROUP_PRESETS: Record<string, string[]> = {
  MAIN_CATEGORY: ['男频热门', '悬疑奇幻', '科幻末世', '历史游戏', '女频言情', '短篇漫剧'],
  CORE_ELEMENT: ['金手指外挂', '流派与脑洞', '穿越与身份', '人设与关系', '爽点与情感', '氛围与短剧']
};

const { confirmAction } = useAdminConfirm();
const activeTab = ref<'MAIN_CATEGORY' | 'CORE_ELEMENT'>('MAIN_CATEGORY');
const selectedSubGroup = ref<string>('ALL');
const enabledFilter = ref<'ALL' | 'ENABLED' | 'DISABLED'>('ALL');
const keyword = ref('');

const loading = ref(false);
const tags = ref<BookMetaTagItem[]>([]);
const subGroups = ref<string[]>([]);
const stats = reactive({
  total: 0,
  mainCategoryCount: 0,
  coreElementCount: 0,
  enabledCount: 0,
  hotCount: 0
});

const toast = ref('');
const toastError = ref(false);
let toastTimer: number | null = null;

// 新增 / 编辑弹窗
const modalOpen = ref(false);
const editingId = ref<number | null>(null);
const submitting = ref(false);
const deletingId = ref<number | null>(null);

const form = reactive({
  tagGroup: 'MAIN_CATEGORY' as 'MAIN_CATEGORY' | 'CORE_ELEMENT',
  subGroup: '男频热门',
  name: '',
  channelScope: 'ALL',
  description: '',
  isHot: false,
  enabled: true,
  sortOrder: 100
});

const subGroupSelectOptions = computed(() => [
  { label: '全部分组', value: 'ALL' },
  ...subGroups.value.map((g) => ({ label: g, value: g }))
]);

const suggestedSubGroups = computed(() => {
  const presets = SUB_GROUP_PRESETS[form.tagGroup] || [];
  const merged = new Set<string>([...presets, ...subGroups.value]);
  return Array.from(merged);
});

function showToast(msg: string, isErr = false) {
  toast.value = msg;
  toastError.value = isErr;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.value = '';
  }, 2800);
}

async function fetchTags() {
  loading.value = true;
  try {
    const params: Record<string, any> = {
      tagGroup: activeTab.value
    };
    if (selectedSubGroup.value && selectedSubGroup.value !== 'ALL') {
      params.subGroup = selectedSubGroup.value;
    }
    if (keyword.value.trim()) {
      params.keyword = keyword.value.trim();
    }
    if (enabledFilter.value === 'ENABLED') params.enabled = true;
    if (enabledFilter.value === 'DISABLED') params.enabled = false;

    const res: any = await adminApi.get('/admin/book-meta-tags', { params });
    if (res?.code === 0 && res.data) {
      tags.value = Array.isArray(res.data.tags) ? res.data.tags : [];
      subGroups.value = Array.isArray(res.data.subGroups) ? res.data.subGroups : [];
      if (res.data.stats) {
        stats.total = Number(res.data.stats.total || 0);
        stats.mainCategoryCount = Number(res.data.stats.mainCategoryCount || 0);
        stats.coreElementCount = Number(res.data.stats.coreElementCount || 0);
        stats.enabledCount = Number(res.data.stats.enabledCount || 0);
        stats.hotCount = Number(res.data.stats.hotCount || 0);
      }
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || '加载标签失败', true);
  } finally {
    loading.value = false;
  }
}

function switchTab(tab: 'MAIN_CATEGORY' | 'CORE_ELEMENT') {
  activeTab.value = tab;
  selectedSubGroup.value = 'ALL';
  void fetchTags();
}

function openCreateModal() {
  editingId.value = null;
  form.tagGroup = activeTab.value;
  form.subGroup = SUB_GROUP_PRESETS[activeTab.value]?.[0] || '通用';
  form.name = '';
  form.channelScope = 'ALL';
  form.description = '';
  form.isHot = false;
  form.enabled = true;
  form.sortOrder = tags.value.length > 0 ? (tags.value[tags.value.length - 1].sortOrder || 100) + 10 : 100;
  modalOpen.value = true;
}

function openEditModal(item: BookMetaTagItem) {
  editingId.value = item.id;
  form.tagGroup = item.tagGroup === 'CORE_ELEMENT' ? 'CORE_ELEMENT' : 'MAIN_CATEGORY';
  form.subGroup = item.subGroup || '通用';
  form.name = item.name;
  form.channelScope = item.channelScope || 'ALL';
  form.description = item.description || '';
  form.isHot = Boolean(item.isHot);
  form.enabled = Boolean(item.enabled);
  form.sortOrder = Number(item.sortOrder ?? 100);
  modalOpen.value = true;
}

async function submitForm() {
  if (submitting.value) return;
  if (!form.name.trim()) {
    showToast('请输入标签名称', true);
    return;
  }
  if (!form.subGroup.trim()) {
    showToast('请输入或选择二级分组', true);
    return;
  }
  submitting.value = true;
  try {
    const payload = {
      tagGroup: form.tagGroup,
      subGroup: form.subGroup.trim(),
      name: form.name.trim(),
      channelScope: form.channelScope,
      description: form.description.trim(),
      isHot: form.isHot,
      enabled: form.enabled,
      sortOrder: Number(form.sortOrder ?? 100)
    };
    const res: any = editingId.value
      ? await adminApi.put(`/admin/book-meta-tags/${editingId.value}`, payload)
      : await adminApi.post('/admin/book-meta-tags', payload);
    if (res?.code !== 0) {
      throw new Error(res?.message || '保存失败');
    }
    modalOpen.value = false;
    showToast(editingId.value ? `已更新标签「${payload.name}」` : `已新增标签「${payload.name}」`);
    await fetchTags();
  } catch (err: any) {
    showToast(err?.response?.data?.message || err?.message || '保存标签失败', true);
  } finally {
    submitting.value = false;
  }
}

async function handleToggleEnabled(item: BookMetaTagItem, nextVal: boolean) {
  try {
    const res: any = await adminApi.patch(`/admin/book-meta-tags/${item.id}/enabled`, { enabled: nextVal });
    if (res?.code === 0) {
      item.enabled = nextVal;
      stats.enabledCount += nextVal ? 1 : -1;
      showToast(nextVal ? `已启用「${item.name}」` : `已停用「${item.name}」`);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || '状态更新失败', true);
  }
}

async function handleToggleHot(item: BookMetaTagItem, nextVal: boolean) {
  try {
    const res: any = await adminApi.patch(`/admin/book-meta-tags/${item.id}/hot`, { isHot: nextVal });
    if (res?.code === 0) {
      item.isHot = nextVal;
      stats.hotCount += nextVal ? 1 : -1;
      showToast(nextVal ? `已设为热门「${item.name}」` : `已取消热门「${item.name}」`);
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || '热门状态更新失败', true);
  }
}

async function handleDelete(item: BookMetaTagItem) {
  const confirmed = await confirmAction({
    title: '删除标签',
    content: `确定删除标签「${item.name}」吗？删除后前台开书向导与流水线节点将不再显示该选项。`,
    positiveText: '确认删除',
    type: 'error'
  });
  if (!confirmed) {
    return;
  }
  deletingId.value = item.id;
  try {
    const res: any = await adminApi.delete(`/admin/book-meta-tags/${item.id}`);
    if (res?.code === 0) {
      showToast(`已删除标签「${item.name}」`);
      await fetchTags();
    }
  } catch (err: any) {
    showToast(err?.response?.data?.message || '删除标签失败', true);
  } finally {
    deletingId.value = null;
  }
}

onMounted(() => {
  void fetchTags();
});
</script>

<template>
  <div class="space-y-5">
    <!-- Toast -->
    <div
      v-if="toast"
      class="fixed top-5 right-5 z-50 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg flex items-center gap-2 border"
      :class="toastError ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'"
    >
      <CheckCircle2 v-if="!toastError" class="w-4 h-4" />
      <span>{{ toast }}</span>
    </div>

    <!-- 顶部统计卡 -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div class="bg-white rounded-xl border border-slate-200/80 p-4">
        <div class="text-xs text-slate-500">主分类总数</div>
        <div class="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{{ stats.mainCategoryCount }}</div>
        <div class="mt-1 text-[11px] text-slate-400">覆盖男频 / 女频 / 悬疑 / 科幻 / 短剧漫剧</div>
      </div>
      <div class="bg-white rounded-xl border border-slate-200/80 p-4">
        <div class="text-xs text-slate-500">核心元素总数</div>
        <div class="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{{ stats.coreElementCount }}</div>
        <div class="mt-1 text-[11px] text-slate-400">金手指 / 流派脑洞 / 身份 / 人设 / 情感爽点</div>
      </div>
      <div class="bg-white rounded-xl border border-slate-200/80 p-4">
        <div class="text-xs text-slate-500">当前已启用</div>
        <div class="mt-1 text-2xl font-bold text-emerald-600 tabular-nums">{{ stats.enabledCount }}</div>
        <div class="mt-1 text-[11px] text-slate-400">共 {{ stats.total }} 个标签，修改即时同步前台</div>
      </div>
      <div class="bg-white rounded-xl border border-slate-200/80 p-4">
        <div class="text-xs text-slate-500">热门推荐标签</div>
        <div class="mt-1 text-2xl font-bold text-rose-600 tabular-nums">{{ stats.hotCount }}</div>
        <div class="mt-1 text-[11px] text-slate-400">在开书向导与流水线首屏优先露出</div>
      </div>
    </div>

    <!-- 主列表卡片 -->
    <div class="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
      <!-- 顶部 Tab 与筛选栏 -->
      <div class="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div class="inline-flex items-center p-1 rounded-xl bg-slate-100">
          <button
            type="button"
            @click="switchTab('MAIN_CATEGORY')"
            class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition"
            :class="activeTab === 'MAIN_CATEGORY' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'"
          >
            主分类管理（{{ stats.mainCategoryCount }}）
          </button>
          <button
            type="button"
            @click="switchTab('CORE_ELEMENT')"
            class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition"
            :class="activeTab === 'CORE_ELEMENT' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'"
          >
            核心元素管理（{{ stats.coreElementCount }}）
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="w-36">
            <NSelect
              v-model:value="selectedSubGroup"
              :options="subGroupSelectOptions"
              size="small"
              @update:value="fetchTags"
            />
          </div>

          <div class="w-28">
            <NSelect
              v-model:value="enabledFilter"
              :options="[
                { label: '全部状态', value: 'ALL' },
                { label: '仅已启用', value: 'ENABLED' },
                { label: '仅已停用', value: 'DISABLED' }
              ]"
              size="small"
              @update:value="fetchTags"
            />
          </div>

          <div class="relative">
            <Search class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              v-model="keyword"
              @keyup.enter="fetchTags"
              type="text"
              placeholder="搜索标签名/说明…"
              class="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-44 outline-none focus:border-rose-400"
            />
          </div>

          <button
            type="button"
            @click="fetchTags"
            class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs inline-flex items-center gap-1"
          >
            <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
            <span>刷新</span>
          </button>

          <button
            type="button"
            @click="openCreateModal"
            class="px-3.5 py-1.5 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
          >
            <Plus class="w-3.5 h-3.5" />
            <span>新增{{ activeTab === 'MAIN_CATEGORY' ? '主分类' : '核心元素' }}</span>
          </button>
        </div>
      </div>

      <!-- 表格 -->
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-slate-50/80 border-b border-slate-100 text-[11.5px] text-slate-500">
              <th class="py-2.5 px-4 font-semibold w-20">排序</th>
              <th class="py-2.5 px-4 font-semibold w-36">标签名称</th>
              <th class="py-2.5 px-4 font-semibold w-32">二级分组</th>
              <th class="py-2.5 px-4 font-semibold w-24">适用频道</th>
              <th class="py-2.5 px-4 font-semibold">创作提示 / 说明</th>
              <th class="py-2.5 px-4 font-semibold w-24 text-center">热门推荐</th>
              <th class="py-2.5 px-4 font-semibold w-24 text-center">启用状态</th>
              <th class="py-2.5 px-4 font-semibold w-28 text-right">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-xs">
            <tr v-if="!loading && tags.length === 0">
              <td colspan="8" class="py-12 text-center text-slate-400">
                <Tags class="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <div>暂无匹配的标签，点击右上角即可新增</div>
              </td>
            </tr>
            <tr
              v-for="item in tags"
              :key="item.id"
              class="hover:bg-slate-50/70 transition"
              :class="!item.enabled ? 'opacity-60' : ''"
            >
              <td class="py-2.5 px-4 font-mono text-slate-500 tabular-nums">{{ item.sortOrder }}</td>
              <td class="py-2.5 px-4">
                <div class="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <span>{{ item.name }}</span>
                  <Flame v-if="item.isHot" class="w-3.5 h-3.5 text-rose-500 shrink-0" />
                </div>
              </td>
              <td class="py-2.5 px-4">
                <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                  {{ item.subGroup }}
                </span>
              </td>
              <td class="py-2.5 px-4">
                <span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px]">
                  {{ CHANNEL_LABEL_MAP[item.channelScope] || item.channelScope }}
                </span>
              </td>
              <td class="py-2.5 px-4 text-slate-500 max-w-md truncate" :title="item.description">
                {{ item.description || '—' }}
              </td>
              <td class="py-2.5 px-4 text-center">
                <NSwitch
                  :value="item.isHot"
                  size="small"
                  @update:value="(v) => handleToggleHot(item, v)"
                />
              </td>
              <td class="py-2.5 px-4 text-center">
                <NSwitch
                  :value="item.enabled"
                  size="small"
                  @update:value="(v) => handleToggleEnabled(item, v)"
                />
              </td>
              <td class="py-2.5 px-4 text-right">
                <div class="inline-flex items-center gap-1">
                  <button
                    type="button"
                    @click="openEditModal(item)"
                    class="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
                    title="编辑标签"
                  >
                    <Pencil class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    :disabled="deletingId === item.id"
                    @click="handleDelete(item)"
                    class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition disabled:opacity-40"
                    title="删除标签"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 新增/编辑标签弹窗 -->
    <NModal v-model:show="modalOpen" :mask-closable="true">
      <div class="w-[480px] max-w-[94vw] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div class="font-bold text-sm text-slate-900">
            {{ editingId ? '编辑标签' : '新增作品标签' }}
          </div>
          <button
            type="button"
            @click="modalOpen = false"
            class="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-5 space-y-4 text-xs">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">标签类型</label>
              <NSelect v-model:value="form.tagGroup" :options="GROUP_OPTIONS" size="small" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">适用频道</label>
              <NSelect v-model:value="form.channelScope" :options="CHANNEL_OPTIONS" size="small" />
            </div>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">标签名称</label>
            <input
              v-model="form.name"
              type="text"
              maxlength="64"
              placeholder="例如：诡异复苏、穿书读心、规则怪谈"
              class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none focus:border-rose-400"
            />
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">二级分组（支持自由输入新分组）</label>
            <input
              v-model="form.subGroup"
              type="text"
              maxlength="64"
              placeholder="例如：男频热门 / 金手指外挂 / 流派与脑洞"
              class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none focus:border-rose-400"
            />
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              <button
                v-for="sg in suggestedSubGroups"
                :key="sg"
                type="button"
                @click="form.subGroup = sg"
                class="px-2 py-0.5 rounded-md text-[11px] border transition"
                :class="
                  form.subGroup === sg
                    ? 'bg-rose-50 border-rose-300 text-rose-700 font-medium'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                "
              >
                {{ sg }}
              </button>
            </div>
          </div>

          <div>
            <label class="block font-semibold text-slate-700 mb-1">创作提示 / 说明（可选）</label>
            <textarea
              v-model="form.description"
              rows="2"
              maxlength="255"
              placeholder="简短描述该分类/元素的卖点，悬停提示给作者看"
              class="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none resize-none focus:border-rose-400"
            />
          </div>

          <div class="grid grid-cols-3 gap-3 items-center pt-1">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">排序值（小靠前）</label>
              <NInputNumber v-model:value="form.sortOrder" :min="0" :max="9999" :step="10" size="small" />
            </div>
            <label class="flex items-center gap-2 pt-4 cursor-pointer">
              <NSwitch v-model:value="form.isHot" size="small" />
              <span class="text-slate-700">首屏热门推荐</span>
            </label>
            <label class="flex items-center gap-2 pt-4 cursor-pointer">
              <NSwitch v-model:value="form.enabled" size="small" />
              <span class="text-slate-700">立即启用</span>
            </label>
          </div>
        </div>

        <div class="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
          <button
            type="button"
            @click="modalOpen = false"
            class="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs"
          >
            取消
          </button>
          <button
            type="button"
            :disabled="submitting"
            @click="submitForm"
            class="px-4 py-1.5 rounded-lg bg-[#D6333F] hover:bg-[#BE232F] text-white text-xs font-semibold disabled:opacity-50"
          >
            {{ submitting ? '保存中…' : editingId ? '保存修改' : '确认新增' }}
          </button>
        </div>
      </div>
    </NModal>
  </div>
</template>
