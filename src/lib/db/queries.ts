import { sql_client } from './index';

// 获取或创建用户的活跃会话
export async function getOrCreateActiveConversation(
  userId: string,
  roleId: string,
  model: string
) {
  const rows = await sql_client`
    SELECT * FROM conversations
    WHERE user_id = ${userId} AND active = true
    ORDER BY updated_at DESC
    LIMIT 1
  `;

  if (rows.length > 0) {
    return rows[0];
  }

  // 创建新会话
  const newRows = await sql_client`
    INSERT INTO conversations (user_id, role_id, model, active)
    VALUES (${userId}, ${roleId}, ${model}, true)
    RETURNING *
  `;
  return newRows[0];
}

// 结束用户所有活跃会话
export async function deactivateAllConversations(userId: string) {
  await sql_client`
    UPDATE conversations
    SET active = false, updated_at = now()
    WHERE user_id = ${userId} AND active = true
  `;
}

// 保存消息
export async function saveMessage(
  conversationId: number,
  role: string,
  content: string,
  tokensUsed: number | null = null,
  messageType: string = 'text',
  mediaUrl: string | null = null
) {
  await sql_client`
    INSERT INTO messages (conversation_id, role, content, tokens_used, message_type, media_url)
    VALUES (${conversationId}, ${role}, ${content}, ${tokensUsed}, ${messageType}, ${mediaUrl})
  `;
  // 更新会话时间
  await sql_client`
    UPDATE conversations SET updated_at = now() WHERE id = ${conversationId}
  `;
}

// 获取会话的最近 N 条消息
export async function getRecentMessages(conversationId: number, limit: number) {
  const rows = await sql_client`
    SELECT role, content FROM messages
    WHERE conversation_id = ${conversationId}
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  return rows.reverse(); // 按时间正序
}

// 更新会话标题（取首条用户消息的前 20 字）
export async function updateConversationTitle(conversationId: number, title: string) {
  await sql_client`
    UPDATE conversations SET title = ${title} WHERE id = ${conversationId} AND title IS NULL
  `;
}

// 获取/创建用户设置
export async function getUserSettings(userId: string) {
  const rows = await sql_client`
    SELECT * FROM user_settings WHERE user_id = ${userId}
  `;
  if (rows.length > 0) return rows[0];

  const newRows = await sql_client`
    INSERT INTO user_settings (user_id)
    VALUES (${userId})
    RETURNING *
  `;
  return newRows[0];
}

// 更新用户设置
export async function updateUserSetting(
  userId: string,
  field: 'default_model' | 'default_role' | 'context_length',
  value: string | number
) {
  await sql_client`
    UPDATE user_settings
    SET ${sql_client(field)} = ${value}, updated_at = now()
    WHERE user_id = ${userId}
  `;
}

// 更新当前活跃会话的角色
export async function updateActiveConversationRole(userId: string, roleId: string) {
  await sql_client`
    UPDATE conversations
    SET role_id = ${roleId}, updated_at = now()
    WHERE user_id = ${userId} AND active = true
  `;
}

// 更新当前活跃会话的模型
export async function updateActiveConversationModel(userId: string, model: string) {
  await sql_client`
    UPDATE conversations
    SET model = ${model}, updated_at = now()
    WHERE user_id = ${userId} AND active = true
  `;
}
