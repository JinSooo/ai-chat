export function getWechatApiBase(): string {
  return process.env.WECHAT_API_PROXY || 'https://qyapi.weixin.qq.com';
}

export function getProxyHeaders(): Record<string, string> {
  const secret = process.env.WECHAT_PROXY_SECRET;
  if (secret) {
    return { 'x-proxy-secret': secret };
  }
  return {};
}
