import * as core from '../handler/core';
import { replyText, replyAIResponse } from './reply';
import { downloadMedia, uploadTempImage, replyImage } from './media';

const wechatActions: core.PlatformActions = {
  replyText,
  replyAIResponse,
  replyImage,
  uploadTempImage,
  downloadMedia,
};

export const handleTextMessage = (userId: string, content: string) =>
  core.handleTextMessage(wechatActions, userId, content);

export const handleImageMessage = (userId: string, mediaId: string) =>
  core.handleImageMessage(wechatActions, userId, mediaId);

export const handleVoiceMessage = (userId: string, mediaId: string, recognition?: string) =>
  core.handleVoiceMessage(wechatActions, userId, mediaId, recognition);

export const handleMenuEvent = (userId: string, eventKey: string) =>
  core.handleMenuEvent(wechatActions, userId, eventKey);

export const handlePendingSelection = (userId: string, content: string) =>
  core.handlePendingSelection(wechatActions, userId, content);
