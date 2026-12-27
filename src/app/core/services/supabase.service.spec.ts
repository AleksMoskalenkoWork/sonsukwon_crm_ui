import { TestBed } from '@angular/core/testing';

import { SupabaseService } from './supabase.service';

describe('SupabaseService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('should be created with an initialized client and null initial auth state', () => {
    const service = TestBed.inject(SupabaseService);

    expect(service).toBeTruthy();
    expect(service.client).toBeTruthy();
    expect(service.session()).toBeNull();
    expect(service.user()).toBeNull();
  });
});
