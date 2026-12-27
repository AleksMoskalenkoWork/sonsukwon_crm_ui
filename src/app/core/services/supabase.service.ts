import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  createClient,
  type RealtimeChannel,
  type RealtimePostgresChangesPayload,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js';

import { environment } from '../../../environments/environment';

export interface StorageUploadOptions {
  upsert?: boolean;
  contentType?: string;
}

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

  async getUser() {
    return this.supabase.auth.getUser();
  }

  async getClaims() {
    return this.supabase.auth.getClaims();
  }

  async getSession() {
    return this.supabase.auth.getSession();
  }

  async signInWithPassword(email: string, password: string) {
    return this.supabase.auth.signInWithPassword({ email, password });
  }

  async signUp(email: string, password: string) {
    return this.supabase.auth.signUp({ email, password });
  }

  async signInWithOtp(email: string) {
    return this.supabase.auth.signInWithOtp({ email });
  }

  async signOut() {
    return this.supabase.auth.signOut();
  }

  async updateUser(attributes: { password?: string; data?: Record<string, unknown> }) {
    return this.supabase.auth.updateUser(attributes);
  }

  // --- Storage ---

  async uploadFile(
    bucket: string,
    path: string,
    file: File | Blob,
    options?: StorageUploadOptions,
  ) {
    return this.supabase.storage.from(bucket).upload(path, file, options);
  }

  async downloadFile(bucket: string, path: string) {
    return this.supabase.storage.from(bucket).download(path);
  }

  getPublicUrl(bucket: string, path: string) {
    return this.supabase.storage.from(bucket).getPublicUrl(path);
  }

  async createSignedUrl(bucket: string, path: string, expiresInSeconds: number) {
    return this.supabase.storage.from(bucket).createSignedUrl(path, expiresInSeconds);
  }

  async listFiles(bucket: string, path?: string) {
    return this.supabase.storage.from(bucket).list(path);
  }

  async removeFiles(bucket: string, paths: string[]) {
    return this.supabase.storage.from(bucket).remove(paths);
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
      .on(
        'postgres_changes',
        { event: '*', schema, table },
        callback,
      )
      .subscribe();
  }

  subscribeToBroadcast(
    channelName: string,
    event: string,
    callback: (payload: Record<string, unknown>) => void,
  ): RealtimeChannel {
    return this.supabase
      .channel(channelName)
      .on('broadcast', { event }, callback)
      .subscribe();
  }

  async removeChannel(channel: RealtimeChannel) {
    return this.supabase.removeChannel(channel);
  }

  // --- Edge Functions ---

  async invokeFunction<TResponse = unknown>(
    functionName: string,
    body?: Record<string, unknown>,
  ) {
    return this.supabase.functions.invoke<TResponse>(functionName, { body });
  }
}
