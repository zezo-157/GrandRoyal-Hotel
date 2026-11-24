import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthSessionService } from '../core/services/auth-session.service';
import { BookingDemoStore } from '../core/services/booking-demo.store';
import { HotelApiService } from '../core/services/hotel-api.service';
import type { Features } from './index';

/** Common tools every feature needs: the API, the session, the router, and toast / secret dialogs. */
export abstract class FeatureBase {
  protected readonly hotelApi = inject(HotelApiService);
  protected readonly authSession = inject(AuthSessionService);
  protected readonly bookingStore = inject(BookingDemoStore);
  protected readonly router = inject(Router);
  /** The other features (set by createFeatures). */
  f!: Features;

  /** Small non-blocking message (replaces alert()). Errors stay a bit longer. */
  notify(message: string, kind?: 'success' | 'error' | 'info'): void {
    const type = kind ?? (/could not|cannot|failed|not been|unable|no \w+ found|error|invalid|refused|not found/i.test(message) ? 'error' : 'success');
    let host = document.getElementById('toast-host');
    if (!host) { host = document.createElement('div'); host.id = 'toast-host'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const text = document.createElement('span'); text.textContent = message;
    const close = document.createElement('button'); close.type = 'button'; close.setAttribute('aria-label', 'Dismiss'); close.textContent = '×';
    const remove = () => { toast.classList.add('toast-out'); setTimeout(() => toast.remove(), 250); };
    close.addEventListener('click', remove);
    toast.append(text, close); host.appendChild(toast);
    setTimeout(remove, type === 'error' ? 8000 : 5000);
  }

  /** Shows a value that will never be shown again (a temporary password) with a copy button. */
  showSecret(title: string, note: string, secret: string): void {
    const dialog = document.createElement('dialog'); dialog.className = 'secret-dialog';
    const h = document.createElement('h3'); h.textContent = title;
    const p = document.createElement('p'); p.textContent = note;
    const code = document.createElement('code'); code.textContent = secret;
    const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'gold-button'; copy.textContent = 'COPY';
    copy.addEventListener('click', () => { void navigator.clipboard?.writeText(secret); copy.textContent = 'COPIED'; });
    const done = document.createElement('button'); done.type = 'button'; done.className = 'ghost-button'; done.textContent = 'DONE';
    done.addEventListener('click', () => { dialog.close(); dialog.remove(); });
    const row = document.createElement('div'); row.className = 'secret-actions'; row.append(copy, done);
    dialog.append(h, p, code, row); document.body.appendChild(dialog); dialog.showModal();
  }
}
