import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  createClient,
  type RealtimeChannel,
  type RealtimePostgresChangesPayload,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js';

import { environment } from '../../../environments/environment';

type StorageBucketClient = ReturnType<SupabaseClient['storage']['from']>;

export interface StorageUploadOptions {
  readonly upsert?: boolean;
  readonly contentType?: string;
}

export type FunctionInvokeResult<TResponse> =
  | { readonly data: TResponse; readonly error: null; readonly response?: Response }
  | { readonly data: null; readonly error: unknown; readonly response?: Response };

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly supabase: SupabaseClient = createClient(
    environment.supabaseUrl,
    environment.supabasePublishableKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    },
  );

  private readonly sessionSignal = signal<Session | null>(null);

  readonly session = this.sessionSignal.asReadonly();
  readonly user = computed(() => this.sessionSignal()?.user ?? null);

  constructor() {
    const {
      data: { subscription },
    } = this.supabase.auth.onAuthStateChange((_event, session) => {
      this.sessionSignal.set(session);
    });

    this.destroyRef.onDestroy(() => {
      subscription.unsubscribe();
    });
  }

  get client(): SupabaseClient {
    return this.supabase;
  }

  // --- Auth ---

  async getUser(): ReturnType<SupabaseClient['auth']['getUser']> {
    return this.supabase.auth.getUser();
  }

  async getClaims(): ReturnType<SupabaseClient['auth']['getClaims']> {
    return this.supabase.auth.getClaims();
  }

  async getSession(): ReturnType<SupabaseClient['auth']['getSession']> {
    return this.supabase.auth.getSession();
  }

  async signInWithPassword(
    email: string,
    password: string,
  ): ReturnType<SupabaseClient['auth']['signInWithPassword']> {
    return this.supabase.auth.signInWithPassword({ email, password });
  }

  async signUp(email: string, password: string): ReturnType<SupabaseClient['auth']['signUp']> {
    return this.supabase.auth.signUp({ email, password });
  }

  async signInWithOtp(email: string): ReturnType<SupabaseClient['auth']['signInWithOtp']> {
    return this.supabase.auth.signInWithOtp({ email });
  }

  async signOut(): ReturnType<SupabaseClient['auth']['signOut']> {
    return this.supabase.auth.signOut();
  }

  async updateUser(attributes: {
    readonly password?: string;
    readonly data?: Record<string, unknown>;
  }): ReturnType<SupabaseClient['auth']['updateUser']> {
    return this.supabase.auth.updateUser(attributes);
  }

  // --- Storage ---

  async uploadFile(
    bucket: string,
    path: string,
    file: File | Blob,
    options?: StorageUploadOptions,
  ): ReturnType<StorageBucketClient['upload']> {
    return this.supabase.storage.from(bucket).upload(path, file, options);
  }

  async downloadFile(
    bucket: string,
    path: string,
  ): Promise<Awaited<ReturnType<StorageBucketClient['download']>>> {
    return this.supabase.storage.from(bucket).download(path);
  }

  getPublicUrl(bucket: string, path: string): ReturnType<StorageBucketClient['getPublicUrl']> {
    return this.supabase.storage.from(bucket).getPublicUrl(path);
  }

  async createSignedUrl(
    bucket: string,
    path: string,
    expiresInSeconds: number,
  ): ReturnType<StorageBucketClient['createSignedUrl']> {
    return this.supabase.storage.from(bucket).createSignedUrl(path, expiresInSeconds);
  }

  async listFiles(bucket: string, path?: string): ReturnType<StorageBucketClient['list']> {
    return this.supabase.storage.from(bucket).list(path);
  }

  async removeFiles(
    bucket: string,
    paths: readonly string[],
  ): ReturnType<StorageBucketClient['remove']> {
    return this.supabase.storage.from(bucket).remove([...paths]);
  }

  // --- Realtime ---

  subscribeToTableChanges(
    channelName: string,
    table: string,
    callback: (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => void,
    schema = 'public',
  ): RealtimeChannel {
    return this.supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema, table }, callback)
      .subscribe();
  }

  subscribeToBroadcast(
    channelName: string,
    event: string,
    callback: (payload: Record<string, unknown>) => void,
  ): RealtimeChannel {
    return this.supabase.channel(channelName).on('broadcast', { event }, callback).subscribe();
  }

  async removeChannel(channel: RealtimeChannel): ReturnType<SupabaseClient['removeChannel']> {
    return this.supabase.removeChannel(channel);
  }

  // --- Edge Functions ---

  async invokeFunction<TResponse = unknown>(
    functionName: string,
    body?: Record<string, unknown>,
  ): Promise<FunctionInvokeResult<TResponse>> {
    return this.supabase.functions.invoke<TResponse>(functionName, { body });
  }
}
