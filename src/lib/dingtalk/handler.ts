import * as core from '../handler/core';
import { replyText, replyAIResponse } from './reply';
import { downloadMedia, uploadTempImage, replyImage } from './media';

const dingtalkActions: core.PlatformActions = {
  replyText,
  replyAIResponse,
  replyImage,
  uploadTempImage,
  downloadMedia,
};

export const handleTextMessage = (userId: string, content: string) =>
  core.handleTextMessage(dingtalkActions, userId, content);

export const handleImageMessage = (userId: string, mediaId: string) =>
  core.handleImageMessage(dingtalkActions, userId, mediaId);

export const handleVoiceMessage = (userId: string, mediaId: string, recognition?: string) =>
  core.handleVoiceMessage(dingtalkActions, userId, mediaId, recognition);

export const handleMenuEvent = (userId: string, eventKey: string) =>
  core.handleMenuEvent(dingtalkActions, userId, eventKey);

export const handlePendingSelection = (userId: string, content: string) =>
  core.handlePendingSelection(dingtalkActions, userId, content);
