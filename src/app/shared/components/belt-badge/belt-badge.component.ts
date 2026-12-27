import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { BeltRank, getBeltDefinition } from '../../../core/models/belt.model';

@Component({
  selector: 'app-belt-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="belt-badge"
      role="img"
      [attr.aria-label]="ariaLabel()"
      [attr.title]="ariaLabel()"
    >
      <span
        class="belt-visual"
        [style.background-color]="belt().primaryColor"
        [style.border-color]="belt().borderColor"
        aria-hidden="true"
      >
        @if (belt().stripeColor) {
          <span class="belt-stripe" [style.background-color]="belt().stripeColor"></span>
        }
        @if (belt().isDan) {
          <span class="dan-stripes">
            @for (idx of danStripeIndexes(); track idx) {
              <span class="dan-bar"></span>
            }
          </span>
        }
      </span>
      <span class="belt-text">
        <span class="belt-rank">{{ belt().label }}</span>
        @if (!compact()) {
          <span class="belt-color-name">{{ belt().colorName }}</span>
        }
      </span>
    </span>
  `,
  styles: `
    .belt-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      vertical-align: middle;
    }

    .belt-visual {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: flex-end;
      width: 44px;
      height: 14px;
      border-radius: 3px;
      border: 1.5px solid #94a3b8;
      overflow: hidden;
      flex-shrink: 0;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
    }

    .belt-stripe {
      position: absolute;
      right: 7px;
      top: 0;
      bottom: 0;
      width: 8px;
    }

    .dan-stripes {
      display: inline-flex;
      align-items: stretch;
      gap: 2px;
      height: 100%;
      padding-right: 4px;
    }

    .dan-bar {
      width: 2.5px;
      background-color: #eab308;
      display: block;
    }

    .belt-text {
      display: inline-flex;
      flex-direction: column;
      line-height: 1.2;
    }

    .belt-rank {
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--crm-text);
      white-space: nowrap;
    }

    .belt-color-name {
      font-size: 0.72rem;
      color: var(--crm-text-muted);
      white-space: nowrap;
    }
  `,
})
export class BeltBadgeComponent {
  readonly rank = input.required<BeltRank>();
  readonly compact = input(false);

  protected readonly belt = computed(() => getBeltDefinition(this.rank()));
  protected readonly danStripeIndexes = computed(() =>
    Array.from({ length: this.belt().danStripes }, (_, idx) => idx),
  );
  protected readonly ariaLabel = computed(
    () => `Пояс ${this.belt().label}, колір: ${this.belt().colorName}`,
  );
}
