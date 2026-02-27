import { NextRequest, NextResponse, after } from 'next/server';
import { verifySignature, decryptMessage, parseXml } from '@/lib/wechat/crypto';
import { handleTextMessage, handleMenuEvent, handlePendingSelection, handleImageMessage, handleVoiceMessage } from '@/lib/wechat/handler';

export const maxDuration = 60;

// MsgId 去重：防止企微重试导致重复回复
const processedMsgIds = new Set<string>();

function isDuplicate(msgId: string): boolean {
  if (!msgId) return false;
  if (processedMsgIds.has(msgId)) return true;
  processedMsgIds.add(msgId);
  // 5 分钟后清理，避免内存泄漏
  setTimeout(() => processedMsgIds.delete(msgId), 5 * 60 * 1000);
  return false;
}

// GET: 企微 URL 验证
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const msgSignature = searchParams.get('msg_signature') || '';
  const timestamp = searchParams.get('timestamp') || '';
  const nonce = searchParams.get('nonce') || '';
  const echostr = searchParams.get('echostr') || '';

  if (!msgSignature && !echostr) {
    return NextResponse.json({
      status: 'ok',
      message: 'AI Chat WeChat callback is running',
    });
  }

  const token = process.env.WECHAT_TOKEN;
  const encodingAESKey = process.env.WECHAT_ENCODING_AES_KEY;

  if (!token || !encodingAESKey) {
    return new NextResponse('Server configuration error', { status: 500 });
  }

  try {
    const isValid = verifySignature(token, timestamp, nonce, echostr, msgSignature);
    if (!isValid) {
      return new NextResponse('Invalid signature', { status: 403 });
    }
    const decrypted = decryptMessage(encodingAESKey, echostr);
    return new NextResponse(decrypted);
  } catch (err) {
    console.error('[wechat] Verification error:', err);
    return new NextResponse('Verification error', { status: 500 });
  }
}

// POST: 接收消息
export async function POST(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const msgSignature = searchParams.get('msg_signature') || '';
  const timestamp = searchParams.get('timestamp') || '';
  const nonce = searchParams.get('nonce') || '';

  const token = process.env.WECHAT_TOKEN;
  const encodingAESKey = process.env.WECHAT_ENCODING_AES_KEY;

  if (!token || !encodingAESKey) {
    return new NextResponse('success');
  }

  try {
    const body = await request.text();
    const xmlData = parseXml(body);
    let encrypt = xmlData.Encrypt;

    if (!encrypt) {
      const match = body.match(/<Encrypt><!\[CDATA\[([\s\S]*?)\]\]><\/Encrypt>/);
      if (!match) return new NextResponse('success');
      encrypt = match[1];
    }

    const isValid = verifySignature(token, timestamp, nonce, encrypt, msgSignature);
    if (!isValid) {
      return new NextResponse('success');
    }

    const decryptedXml = decryptMessage(encodingAESKey, encrypt);
    const msgData = parseXml(decryptedXml);

    const msgType = msgData.MsgType;
    const fromUser = msgData.FromUserName;
    const msgId = msgData.MsgId;

    // MsgId 去重：企微未收到及时响应会重试，防止重复处理
    if (msgId && isDuplicate(msgId)) {
      console.log(`[wechat] Duplicate MsgId ${msgId}, skip`);
      return new NextResponse('success');
    }

    console.log(`[wechat] ${msgType} from ${fromUser}: ${msgData.Content || msgData.Event || ''}`);

    // 用 after() 注册后台任务，确保响应返回后任务继续执行
    if (msgType === 'text' && fromUser) {
      const content = msgData.Content;
      after(async () => {
        try {
          const handled = await handlePendingSelection(fromUser, content);
          if (!handled) {
            await handleTextMessage(fromUser, content);
          }
        } catch (err) {
          console.error('[wechat] Async process error:', err);
        }
      });
    } else if (msgType === 'event' && fromUser) {
      const event = msgData.Event;
      const eventKey = msgData.EventKey;
      if (event === 'click' && eventKey) {
        after(async () => {
          try {
            await handleMenuEvent(fromUser, eventKey);
          } catch (err) {
            console.error('[wechat] Async process error:', err);
          }
        });
      }
    } else if (msgType === 'image' && fromUser) {
      const mediaId = msgData.MediaId;
      if (mediaId) {
        after(async () => {
          try {
            await handleImageMessage(fromUser, mediaId);
          } catch (err) {
            console.error('[wechat] Async process error:', err);
          }
        });
      }
    } else if (msgType === 'voice' && fromUser) {
      const mediaId = msgData.MediaId;
      const recognition = msgData.Recognition;
      if (mediaId) {
        after(async () => {
          try {
            await handleVoiceMessage(fromUser, mediaId, recognition);
          } catch (err) {
            console.error('[wechat] Async process error:', err);
          }
        });
      }
    } else if (msgType === 'file' && fromUser) {
      after(async () => {
        try {
          const { replyText } = await import('@/lib/wechat/reply');
          await replyText(fromUser, '暂不支持文件类型，请发送文字、图片或语音。');
        } catch (err) {
          console.error('[wechat] Async process error:', err);
        }
      });
    }

    return new NextResponse('success');
  } catch (err) {
    console.error('[wechat] POST error:', err);
    return new NextResponse('success');
  }
}
