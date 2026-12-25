<script setup lang="ts">
import { ref, onMounted } from 'vue';
import {
  NButton,
  NCard,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NTabPane,
  NTabs,
  NTag,
  useMessage
} from 'naive-ui';
import { adminApi } from '@/api/adminApi';
import { useAdminConfirm } from '@/composables/useAdminConfirm';

const message = useMessage();
const { confirmAction } = useAdminConfirm();

const activeTab = ref('redeem');

// 兑换码
const batches = ref<any[]>([]);
const batchModalOpen = ref(false);
const batchForm = ref({
  batchName: '',
  codeType: 'CREDITS',
  creditsAmount: 1000,
  tierCode: 'PRO',
  durationDays: 30,
  quantity: 10,
  expiresAt: ''
});
const viewingCodes = ref<any[]>([]);
const codesModalOpen = ref(false);

// 公告
const announcements = ref<any[]>([]);
const annModalOpen = ref(false);
const annForm = ref<any>({});

// 举报
const reports = ref<any[]>([]);

// 工单
const tickets = ref<any[]>([]);
const replyModalOpen = ref(false);
const replyForm = ref({ id: 0, title: '', reply: '', status: 'REPLIED' });

// 站点配置
const siteSettings = ref<Record<string, string>>({});

async function loadAll() {
  const [bRes, aRes, rRes, tRes, sRes]: any[] = await Promise.all([
    adminApi.get('/admin/redeem-batches').catch(() => null),
    adminApi.get('/admin/announcements').catch(() => null),
    adminApi.get('/admin/reports/page', { params: { page: 1, size: 50 } }).catch(() => null),
    adminApi.get('/admin/tickets/page', { params: { page: 1, size: 50 } }).catch(() => null),
    adminApi.get('/admin/site-settings').catch(() => null)
  ]);
  if (bRes?.code === 0) batches.value = bRes.data || [];
  if (aRes?.code === 0) announcements.value = aRes.data || [];
  if (rRes?.code === 0) reports.value = rRes.data?.records || [];
  if (tRes?.code === 0) tickets.value = tRes.data?.records || [];
  if (sRes?.code === 0) siteSettings.value = sRes.data || {};
}

async function createBatch() {
  try {
    const res: any = await adminApi.post('/admin/redeem-batches', batchForm.value);
    if (res?.code === 0) {
      message.success(`已生成 ${(res.data?.codes || []).length} 个兑换码`);
      batchModalOpen.value = false;
      await loadAll();
    }
  } catch (err: any) {
    message.error(err?.response?.data?.message || err?.message || '生成失败');
  }
}

async function viewBatchCodes(batchId: number) {
  const res: any = await adminApi.get(`/admin/redeem-batches/${batchId}/codes`);
  if (res?.code === 0) {
    viewingCodes.value = res.data || [];
    codesModalOpen.value = true;
  }
}

function exportCodesCsv() {
  const lines = ['code,type,credits,tier,days,status,usedBy'];
  viewingCodes.value.forEach((c) => {
    lines.push(`${c.code},${c.codeType},${c.creditsAmount},${c.tierCode || ''},${c.durationDays || 0},${c.status},${c.usedByUserId || ''}`);
  });
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `redeem-codes-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function disableCode(codeId: number) {
  await adminApi.post(`/admin/redeem-codes/${codeId}/disable`);
  message.success('已禁用');
  viewingCodes.value = viewingCodes.value.map((c) => (c.id === codeId ? { ...c, status: 'DISABLED' } : c));
}

function openNewAnn() {
  annForm.value = { title: '', content: '', level: 'INFO', linkUrl: '', enabled: 1 };
  annModalOpen.value = true;
}

async function saveAnn() {
  const res: any = await adminApi.post('/admin/announcements', annForm.value);
  if (res?.code === 0) {
    message.success('公告已保存');
    annModalOpen.value = false;
    await loadAll();
  }
}

async function deleteAnn(id: number) {
  const ok = await confirmAction({ title: '删除公告', content: '确认删除该全站公告吗？', positiveText: '删除', type: 'error' });
  if (!ok) return;
  await adminApi.delete(`/admin/announcements/${id}`);
  await loadAll();
}

async function handleReport(reportId: number, action: 'REMOVED' | 'DISMISSED') {
  const ok = await confirmAction({
    title: action === 'REMOVED' ? '下架内容确认' : '驳回举报确认',
    content: action === 'REMOVED' ? '将删除该社区帖子/评论并通知作者与举报人，确认继续？' : '确认该举报暂不构成违规并驳回吗？',
    positiveText: action === 'REMOVED' ? '下架并通知' : '驳回举报',
    type: action === 'REMOVED' ? 'error' : 'warning'
  });
  if (!ok) return;
  await adminApi.post(`/admin/reports/${reportId}/handle`, { action, remark: '' });
  message.success('已处理');
  await loadAll();
}

function openReply(ticket: any) {
  replyForm.value = { id: ticket.id, title: ticket.title, reply: ticket.adminReply || '', status: 'REPLIED' };
  replyModalOpen.value = true;
}

async function submitReply() {
  await adminApi.post(`/admin/tickets/${replyForm.value.id}/reply`, {
    reply: replyForm.value.reply,
    status: replyForm.value.status
  });
  message.success('已回复并通知用户');
  replyModalOpen.value = false;
  await loadAll();
}

async function saveSiteSettings() {
  const res: any = await adminApi.put('/admin/site-settings', siteSettings.value);
  if (res?.code === 0) {
    message.success('合规与客服配置已保存');
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div class="p-6 space-y-4">
    <NTabs v-model:value="activeTab" type="segment">
      <NTabPane name="redeem" tab="兑换码 / 卡密">
        <div class="pt-3 space-y-3">
          <div class="flex justify-end">
            <NButton type="primary" size="small" @click="batchModalOpen = true">批量生成兑换码</NButton>
          </div>
          <div class="bg-white rounded-xl border border-[#EFEAE6] overflow-x-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="text-left text-slate-500 border-b border-[#EFEAE6]">
                  <th class="p-3">批次名称</th>
                  <th class="p-3">类型</th>
                  <th class="p-3">算力 / 等级</th>
                  <th class="p-3">已核销 / 总数</th>
                  <th class="p-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F6F5F2]">
                <tr v-for="b in batches" :key="b.id">
                  <td class="p-3 font-medium">{{ b.batchName }}</td>
                  <td class="p-3">{{ b.codeType }}</td>
                  <td class="p-3">{{ b.creditsAmount }} 点 {{ b.tierCode ? `/ ${b.tierCode} ${b.durationDays}天` : '' }}</td>
                  <td class="p-3 tabular-nums">{{ b.usedCount }} / {{ b.totalCount }}</td>
                  <td class="p-3 text-right"><NButton size="tiny" @click="viewBatchCodes(b.id)">查看 / 导出</NButton></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </NTabPane>

      <NTabPane name="announcements" tab="全站公告">
        <div class="pt-3 space-y-3">
          <div class="flex justify-end">
            <NButton type="primary" size="small" @click="openNewAnn">发布公告</NButton>
          </div>
          <div class="space-y-2.5">
            <NCard v-for="a in announcements" :key="a.id" size="small">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <div class="font-bold text-sm flex items-center gap-2">
                    <NTag size="small">{{ a.level }}</NTag>
                    <span>{{ a.title }}</span>
                  </div>
                  <div class="text-xs text-slate-500 mt-1">{{ a.content }}</div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <NButton size="tiny" @click="annForm = { ...a }; annModalOpen = true">编辑</NButton>
                  <NButton size="tiny" type="error" @click="deleteAnn(a.id)">删除</NButton>
                </div>
              </div>
            </NCard>
          </div>
        </div>
      </NTabPane>

      <NTabPane name="reports" tab="社区举报治理">
        <div class="pt-3 bg-white rounded-xl border border-[#EFEAE6] overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="text-left text-slate-500 border-b border-[#EFEAE6]">
                <th class="p-3">目标</th>
                <th class="p-3">举报原因</th>
                <th class="p-3">说明</th>
                <th class="p-3">状态</th>
                <th class="p-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F6F5F2]">
              <tr v-for="r in reports" :key="r.id">
                <td class="p-3 font-mono">{{ r.targetType }} #{{ r.targetId }}</td>
                <td class="p-3 font-medium">{{ r.reason }}</td>
                <td class="p-3 text-slate-500">{{ r.detail }}</td>
                <td class="p-3"><NTag size="small">{{ r.status }}</NTag></td>
                <td class="p-3 text-right space-x-2">
                  <NButton v-if="r.status === 'PENDING'" size="tiny" type="error" @click="handleReport(r.id, 'REMOVED')">下架内容</NButton>
                  <NButton v-if="r.status === 'PENDING'" size="tiny" @click="handleReport(r.id, 'DISMISSED')">驳回</NButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </NTabPane>

      <NTabPane name="tickets" tab="用户工单反馈">
        <div class="pt-3 bg-white rounded-xl border border-[#EFEAE6] overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="text-left text-slate-500 border-b border-[#EFEAE6]">
                <th class="p-3">分类 / 标题</th>
                <th class="p-3">内容</th>
                <th class="p-3">联系方式 / 单号</th>
                <th class="p-3">状态</th>
                <th class="p-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F6F5F2]">
              <tr v-for="t in tickets" :key="t.id">
                <td class="p-3"><NTag size="small" class="mr-1">{{ t.category }}</NTag>{{ t.title }}</td>
                <td class="p-3 text-slate-600 max-w-xs truncate">{{ t.content }}</td>
                <td class="p-3 font-mono text-slate-500">{{ t.contact }} {{ t.orderNo }}</td>
                <td class="p-3"><NTag size="small">{{ t.status }}</NTag></td>
                <td class="p-3 text-right"><NButton size="tiny" type="primary" @click="openReply(t)">回复</NButton></td>
              </tr>
            </tbody>
          </table>
        </div>
      </NTabPane>

      <NTabPane name="settings" tab="站点合规与客服配置">
        <NCard class="mt-3 max-w-2xl">
          <NForm label-placement="top" size="small">
            <NFormItem label="ICP 备案号"><NInput v-model:value="siteSettings.site_icp_no" /></NFormItem>
            <NFormItem label="公网安备号"><NInput v-model:value="siteSettings.site_police_no" /></NFormItem>
            <NFormItem label="官方客服微信"><NInput v-model:value="siteSettings.site_support_wechat" /></NFormItem>
            <NFormItem label="官方客服邮箱"><NInput v-model:value="siteSettings.site_support_email" /></NFormItem>
            <NFormItem label="客服二维码图片 URL"><NInput v-model:value="siteSettings.site_support_qr_url" /></NFormItem>
            <div class="grid grid-cols-3 gap-3">
              <NFormItem label="邀请人奖励点数"><NInput v-model:value="siteSettings.invite_inviter_bonus" /></NFormItem>
              <NFormItem label="被邀请人奖励点数"><NInput v-model:value="siteSettings.invite_invitee_bonus" /></NFormItem>
              <NFormItem label="免费版每日赠送点数"><NInput v-model:value="siteSettings.free_daily_credits" /></NFormItem>
            </div>
            <NButton type="primary" @click="saveSiteSettings">保存配置</NButton>
          </NForm>
        </NCard>
      </NTabPane>
    </NTabs>

    <NModal v-model:show="batchModalOpen" preset="card" title="批量生成兑换码" class="max-w-md">
      <NForm label-placement="top" size="small">
        <NFormItem label="批次名称"><NInput v-model:value="batchForm.batchName" placeholder="如：小红书内测1000点" /></NFormItem>
        <NFormItem label="兑换类型">
          <NSelect v-model:value="batchForm.codeType" :options="[{ label: '算力点数码', value: 'CREDITS' }, { label: '会员天数码', value: 'TIER' }]" />
        </NFormItem>
        <NFormItem label="算力点数"><NInputNumber v-model:value="batchForm.creditsAmount" class="w-full" /></NFormItem>
        <div v-if="batchForm.codeType === 'TIER'" class="grid grid-cols-2 gap-3">
          <NFormItem label="会员等级"><NSelect v-model:value="batchForm.tierCode" :options="[{ label: 'PRO', value: 'PRO' }, { label: 'STUDIO', value: 'STUDIO' }]" /></NFormItem>
          <NFormItem label="天数"><NInputNumber v-model:value="batchForm.durationDays" class="w-full" /></NFormItem>
        </div>
        <NFormItem label="生成数量（1~500）"><NInputNumber v-model:value="batchForm.quantity" :min="1" :max="500" class="w-full" /></NFormItem>
        <NFormItem label="过期日期（可选 YYYY-MM-DD）"><NInput v-model:value="batchForm.expiresAt" placeholder="如 2027-01-31" /></NFormItem>
        <div class="flex justify-end gap-2">
          <NButton @click="batchModalOpen = false">取消</NButton>
          <NButton type="primary" @click="createBatch">立即生成</NButton>
        </div>
      </NForm>
    </NModal>

    <NModal v-model:show="codesModalOpen" preset="card" title="兑换码明细" class="max-w-2xl">
      <div class="space-y-3">
        <div class="flex justify-end">
          <NButton size="small" @click="exportCodesCsv">导出 CSV</NButton>
        </div>
        <div class="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
          <div v-for="c in viewingCodes" :key="c.id" class="py-2 flex items-center justify-between">
            <span class="font-mono font-semibold">{{ c.code }}</span>
            <div class="flex items-center gap-2">
              <NTag size="small" :type="c.status === 'UNUSED' ? 'success' : 'default'">{{ c.status }}</NTag>
              <NButton v-if="c.status === 'UNUSED'" size="tiny" @click="disableCode(c.id)">禁用</NButton>
            </div>
          </div>
        </div>
      </div>
    </NModal>

    <NModal v-model:show="annModalOpen" preset="card" title="编辑全站公告" class="max-w-md">
      <NForm label-placement="top" size="small">
        <NFormItem label="标题"><NInput v-model:value="annForm.title" /></NFormItem>
        <NFormItem label="级别"><NSelect v-model:value="annForm.level" :options="[{ label: '提示 INFO', value: 'INFO' }, { label: '预警 WARNING', value: 'WARNING' }, { label: '维护 MAINTENANCE', value: 'MAINTENANCE' }]" /></NFormItem>
        <NFormItem label="内容"><NInput v-model:value="annForm.content" type="textarea" :rows="3" /></NFormItem>
        <NFormItem label="状态"><NSelect v-model:value="annForm.enabled" :options="[{ label: '启用', value: 1 }, { label: '停用', value: 0 }]" /></NFormItem>
        <div class="flex justify-end gap-2">
          <NButton @click="annModalOpen = false">取消</NButton>
          <NButton type="primary" @click="saveAnn">保存</NButton>
        </div>
      </NForm>
    </NModal>

    <NModal v-model:show="replyModalOpen" preset="card" :title="`回复工单：${replyForm.title}`" class="max-w-md">
      <NForm label-placement="top" size="small">
        <NFormItem label="回复内容"><NInput v-model:value="replyForm.reply" type="textarea" :rows="4" /></NFormItem>
        <NFormItem label="状态"><NSelect v-model:value="replyForm.status" :options="[{ label: '已回复', value: 'REPLIED' }, { label: '已关闭', value: 'CLOSED' }]" /></NFormItem>
        <div class="flex justify-end gap-2">
          <NButton @click="replyModalOpen = false">取消</NButton>
          <NButton type="primary" @click="submitReply">发送回复</NButton>
        </div>
      </NForm>
    </NModal>
  </div>
</template>
