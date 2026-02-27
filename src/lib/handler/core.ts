import { chat } from '../ai/chat';
import { generateImage } from '../ai/gemini';
import { analyzeImage } from '../ai/vision';
import { transcribeVoice } from '../ai/voice';
import { webSearch, formatSearchResults } from '../ai/search';
import { roles, models, imageGenPrefixes, searchPrefixes, features } from '@/config';
import {
  getOrCreateActiveConversation,
  deactivateAllConversations,
  saveMessage,
  getRecentMessages,
  updateConversationTitle,
  getUserSettings,
  updateUserSetting,
  updateActiveConversationRole,
  updateActiveConversationModel,
} from '../db/queries';

// 平台操作接口：每个平台（企微/钉钉）提供自己的实现
export interface PlatformActions {
  replyText: (userId: string, content: string) => Promise<void>;
  replyAIResponse: (userId: string, content: string) => Promise<void>;
  replyImage: (userId: string, mediaId: string) => Promise<void>;
  uploadTempImage: (imageBuffer: Buffer, filename: string) => Promise<string>;
  downloadMedia: (mediaId: string) => Promise<Buffer>;
}

// 意图匹配：文生图
export function matchImageGenIntent(content: string): string | null {
  const text = content.trim();
  for (const prefix of imageGenPrefixes) {
    if (text.startsWith(prefix)) {
      const prompt = text.slice(prefix.length).trim();
      if (prompt.length > 0) return prompt;
    }
  }
  return null;
}

// 意图匹配：联网搜索
export function matchSearchIntent(content: string): string | null {
  const text = content.trim();
  for (const prefix of searchPrefixes) {
    if (text.startsWith(prefix)) {
      const query = text.slice(prefix.length).trim();
      if (query.length > 0) return query;
    }
  }
  return null;
}

// 处理文本消息
export async function handleTextMessage(actions: PlatformActions, userId: string, content: string): Promise<void> {
  console.log(`[handler] Text from ${userId}: ${content}`);

  const command = parseCommand(content);
  if (command) {
    await handleCommand(actions, userId, command);
    return;
  }

  if (features.imageGeneration) {
    const imagePrompt = matchImageGenIntent(content);
    if (imagePrompt) {
      await handleImageGeneration(actions, userId, imagePrompt);
      return;
    }
  }

  if (features.webSearch) {
    const searchQuery = matchSearchIntent(content);
    if (searchQuery) {
      await handleSearch(actions, userId, searchQuery);
      return;
    }
  }

  try {
    const settings = await getUserSettings(userId);
    const roleId = settings.default_role as string;
    const model = settings.default_model as string;
    const contextLength = settings.context_length as number;

    const conversation = await getOrCreateActiveConversation(userId, roleId, model);
    const convId = conversation.id as number;
    const convRole = conversation.role_id as string;
    const convModel = conversation.model as string;

    const history = await getRecentMessages(convId, contextLength);

    const systemPrompt = roles[convRole]?.prompt || roles.default.prompt;
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
      ...history.map((m: any) => ({ role: m.role as 'user' | 'assistant', content: m.content as string })),
      { role: 'user', content },
    ];

    const result = await chat(messages, convModel);

    await saveMessage(convId, 'user', content);
    await saveMessage(convId, 'assistant', result.content, result.tokensUsed);

    await updateConversationTitle(convId, content.slice(0, 20));

    await actions.replyAIResponse(userId, result.content);
    console.log(`[handler] Reply sent to ${userId}, tokens: ${result.tokensUsed}`);
  } catch (err) {
    console.error(`[handler] Chat error for ${userId}:`, err);
    await actions.replyText(userId, '抱歉，处理消息时出错了，请稍后重试。');
  }
}

// 处理文生图
async function handleImageGeneration(actions: PlatformActions, userId: string, prompt: string): Promise<void> {
  try {
    await actions.replyText(userId, '正在生成图片，请稍候...');

    const result = await generateImage(prompt);
    const imageBuffer = Buffer.from(result.base64, 'base64');

    const mediaId = await actions.uploadTempImage(imageBuffer, 'generated.png');

    await actions.replyImage(userId, mediaId);

    const settings = await getUserSettings(userId);
    const conv = await getOrCreateActiveConversation(
      userId, settings.default_role as string, settings.default_model as string
    );
    await saveMessage(conv.id as number, 'user', `画 ${prompt}`, null, 'text');
    await saveMessage(conv.id as number, 'assistant', '[图片已生成]', null, 'image_gen', mediaId);

    console.log(`[handler] Image generated for ${userId}: ${prompt}`);
  } catch (err) {
    console.error(`[handler] Image generation error for ${userId}:`, err);
    await actions.replyText(userId, '图片生成失败，请稍后重试。');
  }
}

// 处理图片消息（图片理解）
export async function handleImageMessage(actions: PlatformActions, userId: string, mediaId: string): Promise<void> {
  try {
    const imageBuffer = await actions.downloadMedia(mediaId);
    const base64 = imageBuffer.toString('base64');

    const description = await analyzeImage(base64, 'image/jpeg');

    const settings = await getUserSettings(userId);
    const conv = await getOrCreateActiveConversation(
      userId, settings.default_role as string, settings.default_model as string
    );
    await saveMessage(conv.id as number, 'user', '[图片]', null, 'image', mediaId);
    await saveMessage(conv.id as number, 'assistant', description);

    await actions.replyAIResponse(userId, description);
    console.log(`[handler] Image analyzed for ${userId}`);
  } catch (err) {
    console.error(`[handler] Image analysis error for ${userId}:`, err);
    await actions.replyText(userId, '图片识别失败，请稍后重试。');
  }
}

// 处理语音消息
export async function handleVoiceMessage(
  actions: PlatformActions,
  userId: string,
  mediaId: string,
  recognition?: string
): Promise<void> {
  try {
    let transcribedText = '';

    if (recognition) {
      transcribedText = recognition;
    } else {
      const audioBuffer = await actions.downloadMedia(mediaId);
      transcribedText = await transcribeVoice(audioBuffer);
    }

    if (!transcribedText) {
      await actions.replyText(userId, '无法识别语音内容，请重试或输入文字。');
      return;
    }

    await actions.replyText(userId, `【语音识别】${transcribedText}`);

    await handleTextMessage(actions, userId, transcribedText);
    console.log(`[handler] Voice transcribed for ${userId}: ${transcribedText}`);
  } catch (err) {
    console.error(`[handler] Voice processing error for ${userId}:`, err);
    await actions.replyText(userId, '语音处理失败，请重试或输入文字。');
  }
}

// 处理联网搜索
async function handleSearch(actions: PlatformActions, userId: string, query: string): Promise<void> {
  try {
    await actions.replyText(userId, `正在搜索「${query}」...`);

    const results = await webSearch(query);
    const formatted = formatSearchResults(results);

    const summary = await chat([
      { role: 'system', content: '你是一个搜索助手。根据搜索结果，用简洁的中文总结要点，保留关键信息和来源链接。' },
      { role: 'user', content: `搜索关键词：${query}\n\n搜索结果：\n${formatted}` },
    ]);

    await actions.replyAIResponse(userId, summary.content);
    console.log(`[handler] Search completed for ${userId}: ${query}`);
  } catch (err) {
    console.error(`[handler] Search error for ${userId}:`, err);
    await actions.replyText(userId, '搜索失败，请稍后重试。');
  }
}

// 处理菜单事件
export async function handleMenuEvent(actions: PlatformActions, userId: string, eventKey: string): Promise<void> {
  console.log(`[handler] Menu event from ${userId}: ${eventKey}`);

  switch (eventKey) {
    case 'new_chat': {
      await deactivateAllConversations(userId);
      await actions.replyText(userId, '已开启新对话，请开始输入。');
      break;
    }
    case 'switch_role': {
      const roleList = Object.entries(roles)
        .map(([key, r], i) => `${i + 1}. ${r.name}`)
        .join('\n');
      await actions.replyText(userId, `请回复数字选择角色：\n\n${roleList}`);
      await saveWaitingState(userId, 'waiting_role');
      break;
    }
    case 'settings': {
      const settings = await getUserSettings(userId);
      const modelName = models[settings.default_model as string]?.name || settings.default_model;
      const roleName = roles[settings.default_role as string]?.name || settings.default_role;

      const modelList = Object.entries(models)
        .map(([key, m], i) => `${i + 1}. ${m.name}`)
        .join('\n');

      await actions.replyText(
        userId,
        `当前设置：\n` +
        `角色：${roleName}\n` +
        `模型：${modelName}\n` +
        `上下文：最近${settings.context_length}条\n\n` +
        `回复数字切换模型：\n${modelList}`
      );
      await saveWaitingState(userId, 'waiting_model');
      break;
    }
    default:
      console.log(`[handler] Unknown event key: ${eventKey}`);
  }
}

// 简单的等待状态管理（存在内存中，重启会丢失，但对这个场景够用）
const waitingStates = new Map<string, string>();

async function saveWaitingState(userId: string, state: string) {
  waitingStates.set(userId, state);
  setTimeout(() => {
    if (waitingStates.get(userId) === state) {
      waitingStates.delete(userId);
    }
  }, 30000);
}

function getAndClearWaitingState(userId: string): string | null {
  const state = waitingStates.get(userId) || null;
  if (state) waitingStates.delete(userId);
  return state;
}

// 指令解析
type Command =
  | { type: 'new_chat' }
  | { type: 'help' }
  | { type: 'switch_role' }
  | { type: 'settings' }
  | { type: 'current' }
  | null;

function parseCommand(content: string): Command {
  const text = content.trim();
  if (/^(新对话|新会话|重新开始|new)$/i.test(text)) return { type: 'new_chat' };
  if (/^(帮助|help|\?|？)$/i.test(text)) return { type: 'help' };
  if (/^(切换角色|角色|role)$/i.test(text)) return { type: 'switch_role' };
  if (/^(设置|模型|切换模型|model|settings)$/i.test(text)) return { type: 'settings' };
  if (/^(当前|状态|info|status)$/i.test(text)) return { type: 'current' };
  return null;
}

async function handleCommand(actions: PlatformActions, userId: string, command: Command): Promise<void> {
  if (!command) return;

  switch (command.type) {
    case 'new_chat':
      await deactivateAllConversations(userId);
      await actions.replyText(userId, '已开启新对话，请开始输入。');
      break;
    case 'switch_role':
      await handleMenuEvent(actions, userId, 'switch_role');
      break;
    case 'settings':
      await handleMenuEvent(actions, userId, 'settings');
      break;
    case 'current': {
      const settings = await getUserSettings(userId);
      const modelName = models[settings.default_model as string]?.name || settings.default_model;
      const roleName = roles[settings.default_role as string]?.name || settings.default_role;
      await actions.replyText(
        userId,
        `当前状态：\n角色：${roleName}\n模型：${modelName}\n上下文：最近${settings.context_length}条`
      );
      break;
    }
    case 'help':
      await actions.replyText(
        userId,
        '【使用说明】\n\n' +
        '直接输入文字即可与 AI 对话。\n\n' +
        '【图片功能】\n' +
        '画 xxx → AI 生成图片\n' +
        '发送图片 → AI 识别图片内容\n\n' +
        '【语音功能】\n' +
        '发送语音 → 自动转文字并回复\n\n' +
        (features.webSearch ? '【搜索功能】\n搜索 xxx → 联网搜索并总结\n\n' : '') +
        '【指令列表】\n' +
        '新对话 → 清除上下文，开启新对话\n' +
        '切换角色 → 选择 AI 角色\n' +
        '设置 → 查看并切换模型\n' +
        '当前 → 查看当前角色和模型\n' +
        '帮助 → 显示本说明'
      );
      break;
  }
}

// 处理等待状态的选择回复
export async function handlePendingSelection(actions: PlatformActions, userId: string, content: string): Promise<boolean> {
  const state = getAndClearWaitingState(userId);
  if (!state) return false;

  const num = parseInt(content.trim());
  if (isNaN(num) || num < 1) {
    await actions.replyText(userId, '无效的选择，请重试。');
    return true;
  }

  if (state === 'waiting_role') {
    const roleKeys = Object.keys(roles);
    const idx = num - 1;
    if (idx >= roleKeys.length) {
      await actions.replyText(userId, '无效的选择，请重试。');
      return true;
    }
    const selectedKey = roleKeys[idx];
    const selectedRole = roles[selectedKey];

    await updateUserSetting(userId, 'default_role', selectedKey);
    await updateActiveConversationRole(userId, selectedKey);
    await deactivateAllConversations(userId);
    await actions.replyText(userId, `已切换为「${selectedRole.name}」，新对话已开启。`);
    return true;
  }

  if (state === 'waiting_model') {
    const modelKeys = Object.keys(models);
    const idx = num - 1;
    if (idx >= modelKeys.length) {
      await actions.replyText(userId, '无效的选择，请重试。');
      return true;
    }
    const selectedKey = modelKeys[idx];
    const selectedModel = models[selectedKey];

    await updateUserSetting(userId, 'default_model', selectedKey);
    await updateActiveConversationModel(userId, selectedKey);
    await actions.replyText(userId, `已切换为「${selectedModel.name}」模型。`);
    return true;
  }

  return false;
}
