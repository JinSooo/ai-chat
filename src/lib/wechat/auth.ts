import { getWechatApiBase, getProxyHeaders } from './api';

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

let tokenCache: TokenCache | null = null;

export async function getAccessToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now()) {
    return tokenCache.accessToken;
  }

  const corpId = process.env.WECHAT_CORP_ID!;
  const secret = process.env.WECHAT_SECRET!;
  const base = getWechatApiBase();

  const resp = await fetch(
    `${base}/cgi-bin/gettoken?corpid=${corpId}&corpsecret=${secret}`,
    { headers: { ...getProxyHeaders() } }
  );
  const data = await resp.json() as {
    errcode: number;
    errmsg: string;
    access_token: string;
    expires_in: number;
  };

  if (data.errcode !== 0) {
    throw new Error(`WeChat token error: ${data.errcode} ${data.errmsg}`);
  }

  tokenCache = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in - 200) * 1000,
  };

  return data.access_token;
}
