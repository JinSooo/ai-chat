import { NextRequest, NextResponse, after } from 'next/server';
import { verifySignature } from '@/lib/dingtalk/crypto';
import {
  handleTextMessage,
  handlePendingSelection,
  handleImageMessage,
  handleVoiceMessage,
} from '@/lib/dingtalk/handler';

export const maxDuration = 60;

// 钉钉回调消息体类型
interface DingTalkCallbackBody {
  msgtype?: string;
  text?: { content?: string };
  content?: {
    downloadCode?: string;
    pictureDownloadCode?: string;
  };
  senderStaffId?: string;
  msgId?: string;
  conversationId?: string;
}

// MsgId 去重：防止钉钉重试导致重复回复
const processedMsgIds = new Set<string>();

function isDuplicate(msgId: string): boolean {
  if (!msgId) return false;
  if (processedMsgIds.has(msgId)) return true;
  processedMsgIds.add(msgId);
  setTimeout(() => processedMsgIds.delete(msgId), 5 * 60 * 1000);
  return false;
}

// GET: 健康检查
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    message: 'AI Chat DingTalk callback is running',
  });
}

// POST: 接收钉钉机器人回调消息
export async function POST(request: NextRequest) {
  const timestamp = request.headers.get('timestamp') || '';
  const sign = request.headers.get('sign') || '';
  const appSecret = process.env.DINGTALK_APP_SECRET;

  if (!appSecret) {
    console.error('[dingtalk] DINGTALK_APP_SECRET not configured');
    return NextResponse.json({ msgtype: 'empty' });
  }

  // 验证签名（必须提供 timestamp 和 sign）
  if (!timestamp || !sign) {
    console.error('[dingtalk] Missing timestamp or sign headers');
    return NextResponse.json({ error: 'Missing signature' }, { status: 403 });
  }

  if (!verifySignature(timestamp, appSecret, sign)) {
    console.error('[dingtalk] Invalid signature');
    return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
  }

  try {
    const body = (await request.json()) as DingTalkCallbackBody;
    const { msgtype, text, content, senderStaffId, msgId } = body;

    if (msgId && isDuplicate(msgId)) {
      console.log(`[dingtalk] Duplicate msgId ${msgId}, skip`);
      return NextResponse.json({ msgtype: 'empty' });
    }

    console.log(`[dingtalk] ${msgtype} from ${senderStaffId}: ${text?.content || ''}`);

    if (msgtype === 'text' && senderStaffId) {
      const textContent = (text?.content || '').trim();
      if (textContent) {
        after(async () => {
          try {
            const handled = await handlePendingSelection(senderStaffId, textContent);
            if (!handled) {
              await handleTextMessage(senderStaffId, textContent);
            }
          } catch (err) {
            console.error('[dingtalk] Async process error:', err);
          }
        });
      }
    } else if (msgtype === 'picture' && senderStaffId) {
      const downloadCode = content?.pictureDownloadCode || content?.downloadCode;
      if (downloadCode) {
        after(async () => {
          try {
            await handleImageMessage(senderStaffId, downloadCode);
          } catch (err) {
            console.error('[dingtalk] Async process error:', err);
          }
        });
      } else {
        console.warn(`[dingtalk] Picture message from ${senderStaffId} missing downloadCode`);
      }
    } else if (msgtype === 'audio' && senderStaffId) {
      const downloadCode = content?.downloadCode;
      if (downloadCode) {
        after(async () => {
          try {
            await handleVoiceMessage(senderStaffId, downloadCode);
          } catch (err) {
            console.error('[dingtalk] Async process error:', err);
          }
        });
      } else {
        console.warn(`[dingtalk] Audio message from ${senderStaffId} missing downloadCode`);
      }
    } else if (senderStaffId && msgtype !== 'text') {
      after(async () => {
        try {
          const { replyText } = await import('@/lib/dingtalk/reply');
          await replyText(senderStaffId, '暂不支持该消息类型，请发送文字、图片或语音。');
        } catch (err) {
          console.error('[dingtalk] Async process error:', err);
        }
      });
    }

    return NextResponse.json({ msgtype: 'empty' });
  } catch (err) {
    console.error('[dingtalk] POST error:', err);
    return NextResponse.json({ msgtype: 'empty' });
  }
}
