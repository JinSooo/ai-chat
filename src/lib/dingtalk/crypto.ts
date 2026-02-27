import crypto from 'crypto';

export function verifySignature(
  timestamp: string,
  appSecret: string,
  signature: string
): boolean {
  const stringToSign = timestamp + '\n' + appSecret;
  const hmac = crypto.createHmac('sha256', appSecret);
  hmac.update(stringToSign);
  const computed = hmac.digest('base64');
  return computed === signature;
}
