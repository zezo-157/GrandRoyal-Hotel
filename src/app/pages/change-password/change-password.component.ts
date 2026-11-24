import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { HotelApiService } from '../../core/services/hotel-api.service';

/** For any signed-in person. Changing it signs out every device, so we go to the login page afterwards. */
@Component({
  selector: 'app-change-password-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
  <main>
    <section class="auth-section">
      <div class="auth-container">
        <div class="auth-welcome">
          <p class="auth-eyebrow">ACCOUNT SECURITY</p>
          <h1>Change Your Password</h1>
          <p>For your security, every device is signed out after the change.</p>
        </div>
        <div class="auth-form-wrapper">
          <div class="auth-form-heading"><p class="auth-eyebrow">PASSWORD</p><h2>Update Password</h2></div>
          <form class="auth-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="auth-group">
              <label for="current-password">Current Password</label>
              <input id="current-password" type="password" formControlName="current" autocomplete="current-password" />
            </div>
            <div class="auth-group">
              <label for="next-password">New Password</label>
              <input id="next-password" type="password" formControlName="next" autocomplete="new-password" placeholder="At least 10 characters" />
              @if (form.controls.next.touched && form.controls.next.invalid) { <small class="field-error">Use 10 to 72 characters.</small> }
            </div>
            <div class="auth-group">
              <label for="repeat-password">Confirm New Password</label>
              <input id="repeat-password" type="password" formControlName="repeat" autocomplete="new-password" />
              @if (form.controls.repeat.touched && mismatch()) { <small class="field-error">Passwords do not match.</small> }
            </div>
            @if (error()) { <p class="form-note form-note-error" role="alert">{{ error() }}</p> }
            <button class="auth-submit" type="submit" [disabled]="busy()">{{ busy() ? 'SAVING…' : 'CHANGE PASSWORD' }} <span>→</span></button>
          </form>
          <div class="auth-switch"><p><a routerLink="/">Back to home</a></p></div>
        </div>
      </div>
    </section>
  </main>`,
})
export class ChangePasswordPageComponent {
  private readonly api = inject(HotelApiService);
  private readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    current: ['', Validators.required],
    next: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
    repeat: ['', Validators.required],
  });
  protected mismatch() { return this.form.value.next !== this.form.value.repeat; }

  constructor() { document.title = 'Change Password | Grand Royal Hotel'; }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.mismatch() || this.busy()) return;
    const v = this.form.getRawValue();
    this.busy.set(true); this.error.set('');
    this.api.changePassword({ currentPassword: v.current, newPassword: v.next }).subscribe({
      next: () => { this.session.clearLocalSession(); void this.router.navigate(['/login'], { queryParams: { changed: 1 } }); },
      error: (e) => { this.busy.set(false); this.error.set(e?.status === 401 ? 'Your current password is incorrect.' : e?.status === 400 ? 'Choose a new password that is different from the current one.' : 'Could not change the password. Try again.'); },
    });
  }
}
