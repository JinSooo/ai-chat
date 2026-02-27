import { getAccessToken } from './auth';
import { getWechatApiBase, getProxyHeaders } from './api';

interface MenuItem {
  type: 'click' | 'view';
  name: string;
  key?: string;
  url?: string;
}

export async function createMenu(buttons: MenuItem[]): Promise<void> {
  const token = await getAccessToken();
  const agentId = process.env.WECHAT_AGENT_ID!;

  const resp = await fetch(
    `${getWechatApiBase()}/cgi-bin/menu/create?access_token=${token}&agentid=${agentId}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getProxyHeaders() },
      body: JSON.stringify({
        button: buttons,
      }),
    }
  );

  const data = (await resp.json()) as { errcode: number; errmsg: string };
  if (data.errcode !== 0) {
    throw new Error(`Create menu error: ${data.errcode} ${data.errmsg}`);
  }
  console.log('[menu] Menu created successfully');
}

// 默认菜单配置
export async function setupDefaultMenu(): Promise<void> {
  await createMenu([
    { type: 'click', name: '新对话', key: 'new_chat' },
    { type: 'click', name: '切换角色', key: 'switch_role' },
    { type: 'click', name: '设置', key: 'settings' },
  ]);
}
