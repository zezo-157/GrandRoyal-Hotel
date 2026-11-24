import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HotelApiService } from '../../core/services/hotel-api.service';

/** Opened from the email link: /reset-password?token=... */
@Component({
  selector: 'app-reset-password-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
  <main>
    <section class="auth-section">
      <div class="auth-container">
        <div class="auth-welcome">
          <p class="auth-eyebrow">ACCOUNT RECOVERY</p>
          <h1>Choose a New Password</h1>
          <p>Pick a strong password you have not used elsewhere. After saving, you will sign in again on every device.</p>
          <a class="auth-discover-link" routerLink="/rooms">DISCOVER OUR ROOMS →</a>
        </div>
        <div class="auth-form-wrapper">
          <div class="auth-form-heading">
            <p class="auth-eyebrow">RESET PASSWORD</p>
            <h2>New Password</h2>
          </div>
          @if (done()) {
            <p class="form-note form-note-success" role="status">Your password was changed. You can sign in now.</p>
            <a class="auth-submit" routerLink="/login">GO TO SIGN IN <span>→</span></a>
          } @else if (!token) {
            <p class="form-note form-note-error" role="alert">This link is incomplete. Request a new reset link.</p>
            <a class="auth-submit" routerLink="/forgot-password">REQUEST A NEW LINK <span>→</span></a>
          } @else {
            <form class="auth-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
              <div class="auth-group">
                <label for="new-password">New Password</label>
                <input id="new-password" type="password" formControlName="password" autocomplete="new-password" placeholder="At least 10 characters" />
                @if (form.controls.password.touched && form.controls.password.invalid) { <small class="field-error">Use 10 to 72 characters.</small> }
              </div>
              <div class="auth-group">
                <label for="confirm-password">Confirm Password</label>
                <input id="confirm-password" type="password" formControlName="confirm" autocomplete="new-password" placeholder="Repeat the password" />
                @if (form.controls.confirm.touched && mismatch()) { <small class="field-error">Passwords do not match.</small> }
              </div>
              @if (error()) { <p class="form-note form-note-error" role="alert">{{ error() }}</p> }
              <button class="auth-submit" type="submit" [disabled]="busy()">{{ busy() ? 'SAVING…' : 'SAVE PASSWORD' }} <span>→</span></button>
            </form>
          }
        </div>
      </div>
    </section>
  </main>`,
})
export class ResetPasswordPageComponent {
  private readonly api = inject(HotelApiService);
  protected readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token') ?? '';
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(72)]],
    confirm: ['', Validators.required],
  });
  protected mismatch() { return this.form.value.password !== this.form.value.confirm; }

  constructor() { document.title = 'Reset Password | Grand Royal Hotel'; }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.mismatch() || this.busy()) return;
    this.busy.set(true); this.error.set('');
    this.api.resetPassword({ token: this.token, newPassword: this.form.getRawValue().password }).subscribe({
      next: () => { this.busy.set(false); this.done.set(true); },
      error: (e) => { this.busy.set(false); this.error.set(e?.error?.code === 'INVALID_RESET_TOKEN' ? 'This link has expired or was already used. Request a new one.' : 'Could not change the password. Try again.'); },
    });
  }
}
