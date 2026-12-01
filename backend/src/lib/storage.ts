import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fallbackDir = env.localStorageDir || path.resolve(__dirname, '../../storage/uploads');

let supabaseClient: SupabaseClient | null = null;

function getSupabase(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });
  }
  return supabaseClient;
}

export interface StoredFile {
  storagePath: string;
  storageBucket: 'supabase' | 'local';
}

export async function uploadPrivateCertificate(
  keyPath: string,
  buffer: Buffer,
  contentType: string
): Promise<StoredFile> {
  const supabase = getSupabase();
  if (supabase) {
    const { error } = await supabase.storage
      .from(env.supabaseBucket)
      .upload(keyPath, buffer, { contentType, upsert: true });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    return { storagePath: keyPath, storageBucket: 'supabase' };
  }

  const fullPath = path.join(fallbackDir, keyPath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);
  return { storagePath: keyPath, storageBucket: 'local' };
}

export async function downloadPrivateCertificate(
  storagePath: string,
  bucket: string
): Promise<{ buffer: Buffer; signedUrl?: string }> {
  const supabase = getSupabase();
  if (bucket === 'supabase' && supabase) {
    const { data, error } = await supabase.storage.from(env.supabaseBucket).download(storagePath);
    if (error || !data) {
      throw new Error(`Supabase download failed: ${error?.message || 'File missing'}`);
    }
    const { data: signed } = await supabase.storage
      .from(env.supabaseBucket)
      .createSignedUrl(storagePath, 300);
    const arrayBuffer = await data.arrayBuffer();
    return { buffer: Buffer.from(arrayBuffer), signedUrl: signed?.signedUrl };
  }

  const fullPath = path.join(fallbackDir, storagePath);
  const buffer = await fs.readFile(fullPath);
  return { buffer };
}

export async function deletePrivateCertificate(storagePath: string, bucket: string): Promise<void> {
  const supabase = getSupabase();
  if (bucket === 'supabase' && supabase) {
    await supabase.storage.from(env.supabaseBucket).remove([storagePath]);
    return;
  }
  const fullPath = path.join(fallbackDir, storagePath);
  await fs.rm(fullPath, { force: true });
}
