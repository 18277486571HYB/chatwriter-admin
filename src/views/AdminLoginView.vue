<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NButton, NCard, NForm, NFormItem, NInput, useMessage } from 'naive-ui';
import { ShieldCheck } from 'lucide-vue-next';
import { adminApi } from '@/api/adminApi';

const route = useRoute();
const router = useRouter();
const message = useMessage();

const account = ref('');
const password = ref('');
const loading = ref(false);
const errorMsg = ref('');

async function handleLogin() {
  if (!account.value.trim() || !password.value) {
    errorMsg.value = '请输入管理员账号和密码';
    return;
  }
  loading.value = true;
  errorMsg.value = '';
  try {
    const loginRes: any = await adminApi.post('/auth/login', {
      provider: 'password',
      account: account.value.trim(),
      credential: password.value
    });
    const token =
      loginRes?.data?.accessToken || loginRes?.data?.access_token || '';
    if (!token) {
      throw new Error(loginRes?.message || '登录凭证签发失败');
    }
    localStorage.setItem('cw_admin_token', token);
    const meRes: any = await adminApi.get('/admin/auth/me');
    if (meRes?.code !== 0) {
      localStorage.removeItem('cw_admin_token');
      throw new Error(meRes?.message || '该账号不具备运营管理员权限');
    }
    localStorage.setItem('cw_admin_user', JSON.stringify(meRes.data || {}));
    message.success('管理员登录成功');
    const redirect =
      typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
        ? route.query.redirect
        : '/';
    await router.replace(redirect);
  } catch (err: any) {
    const status = err?.response?.status;
    if (status === 403) {
      localStorage.removeItem('cw_admin_token');
      errorMsg.value = '该账号不具备运营管理员权限（需要 writer:admin:manage）';
    } else {
      errorMsg.value = err?.response?.data?.message || err?.message || '登录失败';
    }
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen w-screen bg-[#FAF8F6] flex items-center justify-center p-6">
    <NCard class="max-w-md w-full rounded-2xl shadow-sm border border-[#EFEAE6]">
      <div class="text-center space-y-2 mb-6">
        <div class="w-11 h-11 rounded-xl bg-[#D6333F] text-white flex items-center justify-center mx-auto">
          <ShieldCheck class="w-6 h-6" />
        </div>
        <h1 class="font-serif text-xl font-bold text-[#16181D]">ChatWriter 运营管理后台</h1>
        <p class="text-xs text-[#8A8E99]">请使用具备管理员权限的平台账号登录</p>
      </div>

      <NForm @submit.prevent="handleLogin">
        <NFormItem label="管理员账号">
          <NInput v-model:value="account" placeholder="请输入邮箱或管理员账号" />
        </NFormItem>
        <NFormItem label="登录密码">
          <NInput
            v-model:value="password"
            type="password"
            show-password-on="click"
            placeholder="请输入密码"
            @keyup.enter="handleLogin"
          />
        </NFormItem>
        <p v-if="errorMsg" class="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-4">
          {{ errorMsg }}
        </p>
        <NButton type="primary" block :loading="loading" attr-type="submit" @click="handleLogin">
          登录管理后台
        </NButton>
      </NForm>
    </NCard>
  </div>
</template>
