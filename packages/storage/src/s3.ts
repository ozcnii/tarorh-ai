/** S3-совместимый драйвер (любой: Selectel/Yandex/R2/MinIO) — @aws-sdk/client-s3. */
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { assertValidKey, type FileStorage } from './types.js';

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** срок presigned-ссылок, сек (дефолт 24 ч) */
  urlTtlSeconds?: number;
}

export class S3Storage implements FileStorage {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly urlTtl: number;

  constructor(config: S3Config) {
    this.bucket = config.bucket;
    this.urlTtl = config.urlTtlSeconds ?? 24 * 60 * 60;
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true, // совместимость с MinIO/Selectel
    });
  }

  async put(key: string, data: Buffer, contentType?: string): Promise<void> {
    assertValidKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ...(contentType ? { ContentType: contentType } : {}),
      }),
    );
  }

  async getUrl(key: string): Promise<string> {
    assertValidKey(key);
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: this.urlTtl,
    });
  }

  async delete(prefix: string): Promise<void> {
    assertValidKey(prefix);
    // каталоговая семантика как у LocalFS: cards/2 НЕ должен зацепить cards/25
    const dirPrefix = prefix.endsWith('/') ? prefix : `${prefix}/`;
    // ListObjectsV2 отдаёт до 1000 ключей за раз — цикл до исчерпания
    for (;;) {
      const listed = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: dirPrefix }),
      );
      const keys = (listed.Contents ?? []).map((o) => ({ Key: o.Key! }));
      if (keys.length === 0) return;
      await this.client.send(
        new DeleteObjectsCommand({ Bucket: this.bucket, Delete: { Objects: keys } }),
      );
      if (!listed.IsTruncated) return;
    }
  }
}
