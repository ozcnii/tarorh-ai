import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LocalFsStorage, StorageKeyError } from '@taroth/storage';

let dir: string;
let storage: LocalFsStorage;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'taroth-storage-'));
  storage = new LocalFsStorage(dir, 'https://files.example.com');
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('LocalFsStorage', () => {
  it('put → файл на диске; getUrl — публичная ссылка', async () => {
    await storage.put('cards/1/a.png', Buffer.from('png-данные'));
    expect((await readFile(path.join(dir, 'cards/1/a.png'))).toString()).toBe('png-данные');
    expect(await storage.getUrl('cards/1/a.png')).toBe('https://files.example.com/cards/1/a.png');
  });

  it('delete(prefix) удаляет каталог пользователя (152-ФЗ)', async () => {
    await storage.put('cards/2/a.png', Buffer.from('x'));
    await storage.put('cards/2/b.png', Buffer.from('y'));
    await storage.delete('cards/2');
    await expect(readFile(path.join(dir, 'cards/2/a.png'))).rejects.toThrowError();
  });

  it('негатив: path traversal и мусорные ключи отбиваются', async () => {
    for (const bad of ['../etc/passwd', 'a/../../b', '/abs/path', 'a//b', 'ключ с пробелом']) {
      await expect(storage.put(bad, Buffer.from('x'))).rejects.toThrowError(StorageKeyError);
    }
  });

  it('негатив: getUrl без publicBaseUrl — понятная ошибка', async () => {
    const s = new LocalFsStorage(dir);
    await expect(s.getUrl('cards/1/a.png')).rejects.toThrowError(/STORAGE_PUBLIC_URL/);
  });
});
