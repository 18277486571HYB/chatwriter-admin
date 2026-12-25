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
  NSwitch,
  NTabPane,
  NTabs,
  NTag,
  useMessage
} from 'naive-ui';
import { adminApi } from '@/api/adminApi';
import { useAdminConfirm } from '@/composables/useAdminConfirm';

const message = useMessage();
const { confirmAction } = useAdminConfirm();

const activeTab = ref('channels');
const channels = ref<any[]>([]);
const skus = ref<any[]>([]);
const orders = ref<any[]>([]);
const invoices = ref<any[]>([]);
const orderStatusFilter = ref('ALL');
const orderKeyword = ref('');

const skuModalOpen = ref(false);
const skuForm = ref<any>({});

const channelModalOpen = ref(false);
const channelForm = ref<any>({});

const invoiceModalOpen = ref(false);
const invoiceHandleForm = ref({ id: 0, orderNo: '', status: 'ISSUED', invoiceUrl: '', remark: '' });

function yuan(fen: number) {
  return `¥${((Number(fen || 0)) / 100).toFixed(2)}`;
}

async function loadAll() {
  const [cRes, sRes, oRes, iRes]: any[] = await Promise.all([
    adminApi.get('/admin/payment-channels').catch(() => null),
    adminApi.get('/admin/skus').catch(() => null),
    adminApi.get('/admin/payment-orders/page', {
      params: { status: orderStatusFilter.value, keyword: orderKeyword.value || undefined, page: 1, size: 50 }
    }).catch(() => null),
    adminApi.get('/admin/invoices/page', { params: { page: 1, size: 50 } }).catch(() => null)
  ]);
  if (cRes?.code === 0) channels.value = cRes.data || [];
  if (sRes?.code === 0) skus.value = sRes.data || [];
  if (oRes?.code === 0) orders.value = oRes.data?.records || [];
  if (iRes?.code === 0) invoices.value = iRes.data?.records || [];
}

function openEditChannel(ch: any) {
  channelForm.value = {
    channelCode: ch.channelCode,
    displayName: ch.displayName,
    gatewayUrl: ch.gatewayUrl || '',
    appId: ch.appId || '',
    mchId: ch.mchId || '',
    certSerialNo: ch.certSerialNo || '',
    notifyUrl: ch.notifyUrl || '',
    returnUrl: ch.returnUrl || '',
    apiKey: '',
    privateKey: '',
    publicKey: '',
    enabled: Boolean(ch.enabled)
  };
  channelModalOpen.value = true;
}

async function saveChannel() {
  try {
    const res: any = await adminApi.put(
      `/admin/payment-channels/${channelForm.value.channelCode}`,
      channelForm.value
    );
    if (res?.code === 0) {
      message.success('支付通道配置已保存');
      channelModalOpen.value = false;
      await loadAll();
    } else {
      message.error(res?.message || '保存失败');
    }
  } catch (err: any) {
    message.error(err?.response?.data?.message || err?.message || '保存失败');
  }
}

function openNewSku() {
  skuForm.value = {
    skuCode: '',
    name: '',
    description: '',
    skuType: 'RECHARGE',
    amountFen: 1900,
    originalAmountFen: 2900,
    creditsAmount: 10000,
    tierCode: '',
    durationDays: 0,
    badge: '',
    featuresJson: '[]',
    enabled: 1,
    sortOrder: 100
  };
  skuModalOpen.value = true;
}

function openEditSku(sku: any) {
  skuForm.value = { ...sku };
  skuModalOpen.value = true;
}

async function saveSku() {
  try {
    const res: any = await adminApi.post('/admin/skus', skuForm.value);
    if (res?.code === 0) {
      message.success('商品 SKU 已保存');
      skuModalOpen.value = false;
      await loadAll();
    } else {
      message.error(res?.message || '保存失败');
    }
  } catch (err: any) {
    message.error(err?.response?.data?.message || err?.message || '保存失败');
  }
}

async function refundOrder(order: any) {
  const ok = await confirmAction({
    title: '订单退款确认',
    content: `确定对订单 ${order.orderNo}（${yuan(order.amountFen)}）执行退款并扣回未消耗算力吗？`,
    positiveText: '确认退款',
    type: 'error'
  });
  if (!ok) return;
  try {
    const res: any = await adminApi.post(`/admin/payment-orders/${order.orderNo}/refund`, {
      reason: '管理员后台审核退款'
    });
    if (res?.code === 0) {
      message.success(`已标记退款（回收 ${res.data?.reclaimedCredits || 0} 点）：${res.data?.channelMessage || ''}`);
      await loadAll();
    }
  } catch (err: any) {
    message.error(err?.response?.data?.message || err?.message || '退款失败');
  }
}

function openHandleInvoice(inv: any) {
  invoiceHandleForm.value = {
    id: inv.id,
    orderNo: inv.orderNo,
    status: 'ISSUED',
    invoiceUrl: inv.invoiceUrl || '',
    remark: inv.remark || ''
  };
  invoiceModalOpen.value = true;
}

async function submitHandleInvoice() {
  try {
    const res: any = await adminApi.post(`/admin/invoices/${invoiceHandleForm.value.id}/handle`, invoiceHandleForm.value);
    if (res?.code === 0) {
      message.success('发票状态已更新');
      invoiceModalOpen.value = false;
      await loadAll();
    }
  } catch (err: any) {
    message.error(err?.response?.data?.message || err?.message || '处理失败');
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div class="p-6 space-y-4">
    <NTabs v-model:value="activeTab" type="segment">
      <NTabPane name="channels" tab="支付通道配置">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
          <NCard v-for="ch in channels" :key="ch.channelCode" size="small">
            <div class="flex items-center justify-between gap-2 mb-2">
              <div class="font-bold text-sm">{{ ch.displayName }} <span class="text-xs text-slate-400 font-mono">{{ ch.channelCode }}</span></div>
              <NTag :type="ch.enabled ? 'success' : 'default'" size="small">{{ ch.enabled ? '已启用' : '未启用' }}</NTag>
            </div>
            <div class="text-xs text-slate-500 space-y-1">
              <div>商户号 / PID：{{ ch.mchId || '未配置' }}</div>
              <div>AppID：{{ ch.appId || '未配置' }}</div>
              <div>API Key：{{ ch.apiKeyMasked || '未配置' }}</div>
              <div>回调地址：{{ ch.notifyUrl || '未配置' }}</div>
            </div>
            <div class="mt-3 flex justify-end">
              <NButton size="small" @click="openEditChannel(ch)">配置参数</NButton>
            </div>
          </NCard>
        </div>
      </NTabPane>

      <NTabPane name="skus" tab="商品 SKU 定价">
        <div class="pt-3 space-y-3">
          <div class="flex justify-end">
            <NButton type="primary" size="small" @click="openNewSku">新增商品 SKU</NButton>
          </div>
          <div class="bg-white rounded-xl border border-[#EFEAE6] overflow-x-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="text-left text-slate-500 border-b border-[#EFEAE6]">
                  <th class="p-3">SKU 编码</th>
                  <th class="p-3">名称</th>
                  <th class="p-3">类型</th>
                  <th class="p-3">售价</th>
                  <th class="p-3">算力点数</th>
                  <th class="p-3">等级 / 天数</th>
                  <th class="p-3">状态</th>
                  <th class="p-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F6F5F2]">
                <tr v-for="s in skus" :key="s.id">
                  <td class="p-3 font-mono">{{ s.skuCode }}</td>
                  <td class="p-3 font-medium">{{ s.name }}</td>
                  <td class="p-3">{{ s.skuType }}</td>
                  <td class="p-3 font-semibold text-[#D6333F]">{{ yuan(s.amountFen) }}</td>
                  <td class="p-3 tabular-nums">{{ s.creditsAmount }}</td>
                  <td class="p-3">{{ s.tierCode || '-' }} / {{ s.durationDays || 0 }}天</td>
                  <td class="p-3"><NTag :type="s.enabled ? 'success' : 'default'" size="small">{{ s.enabled ? '上架' : '下架' }}</NTag></td>
                  <td class="p-3 text-right"><NButton size="tiny" @click="openEditSku(s)">编辑</NButton></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </NTabPane>

      <NTabPane name="orders" tab="充值与订阅订单">
        <div class="pt-3 space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <NSelect
              v-model:value="orderStatusFilter"
              size="small"
              class="w-36"
              :options="[
                { label: '全部状态', value: 'ALL' },
                { label: '待支付', value: 'PENDING' },
                { label: '已支付', value: 'PAID' },
                { label: '已退款', value: 'REFUNDED' },
                { label: '已关闭', value: 'CLOSED' }
              ]"
              @update:value="loadAll"
            />
            <NInput v-model:value="orderKeyword" size="small" class="w-60" placeholder="订单号 / 用户ID / 商品名" @keyup.enter="loadAll" />
            <NButton size="small" @click="loadAll">查询</NButton>
          </div>
          <div class="bg-white rounded-xl border border-[#EFEAE6] overflow-x-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="text-left text-slate-500 border-b border-[#EFEAE6]">
                  <th class="p-3">订单号</th>
                  <th class="p-3">用户</th>
                  <th class="p-3">商品</th>
                  <th class="p-3">通道</th>
                  <th class="p-3">金额</th>
                  <th class="p-3">状态</th>
                  <th class="p-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F6F5F2]">
                <tr v-for="o in orders" :key="o.orderNo">
                  <td class="p-3 font-mono">{{ o.orderNo }}</td>
                  <td class="p-3 font-mono text-slate-500">{{ o.userId }}</td>
                  <td class="p-3">{{ o.skuName }}</td>
                  <td class="p-3">{{ o.channelCode }}</td>
                  <td class="p-3 font-semibold">{{ yuan(o.amountFen) }}</td>
                  <td class="p-3"><NTag :type="o.status === 'PAID' ? 'success' : o.status === 'REFUNDED' ? 'error' : 'warning'" size="small">{{ o.status }}</NTag></td>
                  <td class="p-3 text-right">
                    <NButton v-if="o.status === 'PAID'" size="tiny" type="error" @click="refundOrder(o)">退款</NButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </NTabPane>

      <NTabPane name="invoices" tab="发票审核">
        <div class="pt-3 bg-white rounded-xl border border-[#EFEAE6] overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="text-left text-slate-500 border-b border-[#EFEAE6]">
                <th class="p-3">订单号</th>
                <th class="p-3">抬头 / 税号</th>
                <th class="p-3">接收邮箱</th>
                <th class="p-3">金额</th>
                <th class="p-3">状态</th>
                <th class="p-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F6F5F2]">
              <tr v-for="inv in invoices" :key="inv.id">
                <td class="p-3 font-mono">{{ inv.orderNo }}</td>
                <td class="p-3">{{ inv.invoiceTitle }} <div class="text-slate-400 font-mono">{{ inv.taxNo }}</div></td>
                <td class="p-3">{{ inv.email }}</td>
                <td class="p-3 font-semibold">{{ yuan(inv.amountFen) }}</td>
                <td class="p-3"><NTag size="small">{{ inv.status }}</NTag></td>
                <td class="p-3 text-right"><NButton size="tiny" @click="openHandleInvoice(inv)">处理</NButton></td>
              </tr>
            </tbody>
          </table>
        </div>
      </NTabPane>
    </NTabs>

    <!-- 通道配置弹窗 -->
    <NModal v-model:show="channelModalOpen" preset="card" title="配置支付通道参数" class="max-w-xl">
      <NForm label-placement="top" size="small">
        <div class="grid grid-cols-2 gap-3">
          <NFormItem label="通道名称"><NInput v-model:value="channelForm.displayName" /></NFormItem>
          <NFormItem label="启用状态"><NSwitch v-model:value="channelForm.enabled" /></NFormItem>
          <NFormItem label="AppID"><NInput v-model:value="channelForm.appId" /></NFormItem>
          <NFormItem label="商户号 / PID"><NInput v-model:value="channelForm.mchId" /></NFormItem>
          <NFormItem label="证书序列号（微信V3）"><NInput v-model:value="channelForm.certSerialNo" /></NFormItem>
          <NFormItem label="API / APIv3 密钥（留空不改）"><NInput v-model:value="channelForm.apiKey" type="password" /></NFormItem>
        </div>
        <NFormItem label="网关地址"><NInput v-model:value="channelForm.gatewayUrl" /></NFormItem>
        <NFormItem label="异步回调地址 Notify URL"><NInput v-model:value="channelForm.notifyUrl" /></NFormItem>
        <NFormItem label="同步回跳地址 Return URL"><NInput v-model:value="channelForm.returnUrl" /></NFormItem>
        <NFormItem label="商户私钥 PEM（留空不改）"><NInput v-model:value="channelForm.privateKey" type="textarea" :rows="2" /></NFormItem>
        <NFormItem label="平台/支付宝公钥 PEM（留空不改）"><NInput v-model:value="channelForm.publicKey" type="textarea" :rows="2" /></NFormItem>
        <div class="flex justify-end gap-2">
          <NButton @click="channelModalOpen = false">取消</NButton>
          <NButton type="primary" @click="saveChannel">保存配置</NButton>
        </div>
      </NForm>
    </NModal>

    <!-- SKU 编辑弹窗 -->
    <NModal v-model:show="skuModalOpen" preset="card" title="商品 SKU 定价" class="max-w-xl">
      <NForm label-placement="top" size="small">
        <div class="grid grid-cols-2 gap-3">
          <NFormItem label="SKU 编码"><NInput v-model:value="skuForm.skuCode" /></NFormItem>
          <NFormItem label="商品名称"><NInput v-model:value="skuForm.name" /></NFormItem>
          <NFormItem label="类型">
            <NSelect v-model:value="skuForm.skuType" :options="[{ label: '算力包', value: 'RECHARGE' }, { label: '会员订阅', value: 'SUBSCRIPTION' }]" />
          </NFormItem>
          <NFormItem label="售价（分）"><NInputNumber v-model:value="skuForm.amountFen" class="w-full" /></NFormItem>
          <NFormItem label="划线原价（分）"><NInputNumber v-model:value="skuForm.originalAmountFen" class="w-full" /></NFormItem>
          <NFormItem label="发放算力点数"><NInputNumber v-model:value="skuForm.creditsAmount" class="w-full" /></NFormItem>
          <NFormItem label="会员等级（订阅填）">
            <NSelect v-model:value="skuForm.tierCode" clearable :options="[{ label: 'PRO', value: 'PRO' }, { label: 'STUDIO', value: 'STUDIO' }]" />
          </NFormItem>
          <NFormItem label="有效天数"><NInputNumber v-model:value="skuForm.durationDays" class="w-full" /></NFormItem>
          <NFormItem label="角标文案"><NInput v-model:value="skuForm.badge" /></NFormItem>
          <NFormItem label="上架状态"><NSelect v-model:value="skuForm.enabled" :options="[{ label: '上架', value: 1 }, { label: '下架', value: 0 }]" /></NFormItem>
        </div>
        <NFormItem label="描述"><NInput v-model:value="skuForm.description" /></NFormItem>
        <NFormItem label="权益列表 JSON 数组"><NInput v-model:value="skuForm.featuresJson" type="textarea" :rows="2" /></NFormItem>
        <div class="flex justify-end gap-2">
          <NButton @click="skuModalOpen = false">取消</NButton>
          <NButton type="primary" @click="saveSku">保存 SKU</NButton>
        </div>
      </NForm>
    </NModal>

    <!-- 发票处理弹窗 -->
    <NModal v-model:show="invoiceModalOpen" preset="card" title="处理电子发票申请" class="max-w-md">
      <NForm label-placement="top" size="small">
        <NFormItem label="处理结果">
          <NSelect v-model:value="invoiceHandleForm.status" :options="[{ label: '已开具', value: 'ISSUED' }, { label: '驳回申请', value: 'REJECTED' }]" />
        </NFormItem>
        <NFormItem label="电子发票下载链接"><NInput v-model:value="invoiceHandleForm.invoiceUrl" /></NFormItem>
        <NFormItem label="备注说明"><NInput v-model:value="invoiceHandleForm.remark" type="textarea" :rows="2" /></NFormItem>
        <div class="flex justify-end gap-2">
          <NButton @click="invoiceModalOpen = false">取消</NButton>
          <NButton type="primary" @click="submitHandleInvoice">确认提交</NButton>
        </div>
      </NForm>
    </NModal>
  </div>
</template>
