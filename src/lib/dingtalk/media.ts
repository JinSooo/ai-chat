import { getAccessToken } from './auth';

// 下载钉钉临时素材
export async function downloadMedia(mediaId: string): Promise<Buffer> {
  const token = await getAccessToken();

  const resp = await fetch(
    `https://oapi.dingtalk.com/media/download?access_token=${token}&media_id=${mediaId}`
  );

  if (!resp.ok) {
    throw new Error(`DingTalk media download failed: ${resp.status}`);
  }

  const arrayBuffer = await resp.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

// 上传临时图片素材，返回 media_id
export async function uploadTempImage(
  imageBuffer: Buffer,
  filename = 'image.png'
): Promise<string> {
  const token = await getAccessToken();

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(imageBuffer)], { type: 'image/png' });
  formData.append('media', blob, filename);

  const resp = await fetch(
    `https://oapi.dingtalk.com/media/upload?access_token=${token}&type=image`,
    { method: 'POST', body: formData }
  );

  const data = (await resp.json()) as {
    errcode?: number;
    errmsg?: string;
    media_id?: string;
  };

  if (data.errcode && data.errcode !== 0) {
    throw new Error(`DingTalk media upload failed: ${data.errcode} ${data.errmsg}`);
  }

  return data.media_id!;
}

// 发送图片消息给用户
export async function replyImage(userId: string, mediaId: string): Promise<void> {
  const token = await getAccessToken();
  const agentId = process.env.DINGTALK_AGENT_ID!;

  const resp = await fetch(
    `https://oapi.dingtalk.com/topapi/message/corpconversation/asyncsend_v2?access_token=${token}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_id: agentId,
        userid_list: userId,
        msg: {
          msgtype: 'image',
          image: { media_id: mediaId },
        },
      }),
    }
  );

  const data = (await resp.json()) as { errcode: number; errmsg: string };
  if (data.errcode !== 0) {
    console.error(`[dingtalk-media] replyImage failed: ${data.errcode} ${data.errmsg}`);
  }
}
