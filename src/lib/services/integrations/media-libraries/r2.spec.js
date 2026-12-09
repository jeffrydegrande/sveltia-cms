import { describe, expect, test } from 'vitest';
import { getSignedRequest } from './r2';

// Expected values come from an independent Python (hashlib/hmac) SigV4 implementation.
describe('R2 getSignedRequest', () => {
  test('signs an unsigned-payload PUT with an encoded path', async () => {
    const { url, headers } = await getSignedRequest({
      method: 'PUT',
      region: 'auto',
      accessKeyId: 'AKIDEXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
      accountId: 'acc123',
      bucket: 'raizes-uploads',
      path: 'dir/my file (1).png',
      headers: { 'Content-Type': 'image/png' },
      date: new Date('2026-09-09T12:00:00.000Z'),
      unsignedPayload: true,
    });

    expect(url).toBe('https://acc123.r2.cloudflarestorage.com/raizes-uploads/dir/my%20file%20%281%29.png');
    expect(headers['x-amz-content-sha256']).toBe('UNSIGNED-PAYLOAD');
    expect(headers.host).toBeUndefined();
    expect(headers.Authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20260909/auto/s3/aws4_request, ' +
        'SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, ' +
        'Signature=e87233ffcb2247e3cca2888356e9c102cfeb7840bf73131c3db6d2b3bcd3029f',
    );
  });
});
