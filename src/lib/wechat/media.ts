import { getAccessToken } from './auth';
import { getWechatApiBase, getProxyHeaders } from './api';

// 下载企微临时素材
export async function downloadMedia(mediaId: string): Promise<Buffer> {
  const token = await getAccessToken();
  const base = getWechatApiBase();

  const resp = await fetch(
    `${base}/cgi-bin/media/get?access_token=${token}&media_id=${mediaId}`,
    { headers: { ...getProxyHeaders() } }
  );

  if (!resp.ok) {
    throw new Error(`Media download failed: ${resp.status}`);
  }

  const arrayBuffer = await resp.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

// 上传临时图片素材，返回 media_id（有效期 3 天）
export async function uploadTempImage(
  imageBuffer: Buffer,
  filename = 'image.png'
): Promise<string> {
  const token = await getAccessToken();
  const base = getWechatApiBase();

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(imageBuffer)], { type: 'image/png' });
  formData.append('media', blob, filename);

  const resp = await fetch(
    `${base}/cgi-bin/media/upload?access_token=${token}&type=image`,
    { method: 'POST', headers: { ...getProxyHeaders() }, body: formData }
  );

  const data = (await resp.json()) as {
    errcode?: number;
    errmsg?: string;
    media_id?: string;
  };

  if (data.errcode && data.errcode !== 0) {
    throw new Error(`Media upload failed: ${data.errcode} ${data.errmsg}`);
  }

  return data.media_id!;
}

// 发送图片消息给用户
export async function replyImage(userId: string, mediaId: string): Promise<void> {
  const token = await getAccessToken();
  const agentId = process.env.WECHAT_AGENT_ID!;
  const base = getWechatApiBase();

  const resp = await fetch(
    `${base}/cgi-bin/message/send?access_token=${token}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getProxyHeaders() },
      body: JSON.stringify({
        touser: userId,
        msgtype: 'image',
        agentid: Number(agentId),
        image: { media_id: mediaId },
      }),
    }
  );

  const data = (await resp.json()) as { errcode: number; errmsg: string };
  if (data.errcode !== 0) {
    console.error(`[media] replyImage failed: ${data.errcode} ${data.errmsg}`);
  }
}
