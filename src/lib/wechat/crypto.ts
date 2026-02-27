import crypto from 'crypto';

export function verifySignature(
  token: string,
  timestamp: string,
  nonce: string,
  echostr: string,
  msgSignature: string
): boolean {
  const arr = [token, timestamp, nonce, echostr].sort();
  const str = arr.join('');
  const hash = crypto.createHash('sha1').update(str).digest('hex');
  return hash === msgSignature;
}

export function decryptMessage(
  encodingAESKey: string,
  encrypted: string
): string {
  const aesKey = Buffer.from(encodingAESKey + '=', 'base64');
  const iv = aesKey.subarray(0, 16);

  const decipher = crypto.createDecipheriv('aes-256-cbc', aesKey, iv);
  decipher.setAutoPadding(false);

  let decrypted = Buffer.concat([
    decipher.update(encrypted, 'base64'),
    decipher.final(),
  ]);

  // PKCS7 unpadding
  const pad = decrypted[decrypted.length - 1];
  decrypted = decrypted.subarray(0, decrypted.length - pad);

  // 消息格式: 16 bytes random + 4 bytes msg_len + msg + corpid
  const msgLen = decrypted.readUInt32BE(16);
  const msg = decrypted.subarray(20, 20 + msgLen).toString('utf-8');

  return msg;
}

export function parseXml(xml: string): Record<string, string> {
  const result: Record<string, string> = {};
  const inner = xml.replace(/^\s*<xml>([\s\S]*)<\/xml>\s*$/, '$1');
  const regex = /<(\w+)><!\[CDATA\[([\s\S]*?)\]\]><\/\1>|<(\w+)>([\s\S]*?)<\/\3>/g;
  let match;
  while ((match = regex.exec(inner)) !== null) {
    const key = match[1] || match[3];
    const value = match[2] || match[4];
    result[key] = value;
  }
  return result;
}
