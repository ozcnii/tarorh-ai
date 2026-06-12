/** S3-драйвер против реального MinIO (testcontainers) — DoD фичи 04. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MinioContainer, type StartedMinioContainer } from '@testcontainers/minio';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { S3Storage } from '@taroth/storage';

let container: StartedMinioContainer;
let storage: S3Storage;

const BUCKET = 'taroth-test';

beforeAll(async () => {
  container = await new MinioContainer('minio/minio:latest').start();
  const endpoint = container.getConnectionUrl();
  const creds = { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' };
  const admin = new S3Client({
    endpoint,
    region: 'us-east-1',
    credentials: creds,
    forcePathStyle: true,
  });
  await admin.send(new CreateBucketCommand({ Bucket: BUCKET }));
  storage = new S3Storage({
    endpoint,
    region: 'us-east-1',
    bucket: BUCKET,
    ...creds,
  });
}, 180_000);

afterAll(async () => {
  await container?.stop();
});

describe('S3Storage (MinIO)', () => {
  it('put → presigned getUrl отдаёт содержимое', async () => {
    await storage.put('cards/1/a.png', Buffer.from('png-data'), 'image/png');
    const url = await storage.getUrl('cards/1/a.png');
    const res = await fetch(url);
    expect(res.status).toBe(200);
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe('png-data');
  });

  it('delete(prefix) удаляет все объекты пользователя (152-ФЗ)', async () => {
    await storage.put('cards/2/a.png', Buffer.from('x'));
    await storage.put('cards/2/b.png', Buffer.from('y'));
    await storage.put('cards/3/keep.png', Buffer.from('z'));
    await storage.delete('cards/2/');
    const gone = await fetch(await storage.getUrl('cards/2/a.png'));
    expect(gone.status).toBe(404);
    const kept = await fetch(await storage.getUrl('cards/3/keep.png'));
    expect(kept.status).toBe(200); // чужое не задето
  });

  it('негатив: невалидный ключ отбивается до похода в сеть', async () => {
    await expect(storage.put('../evil', Buffer.from('x'))).rejects.toThrowError(/Недопустимый ключ/);
  });
});
