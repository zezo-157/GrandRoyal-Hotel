import { FeatureBase } from './feature-base';
import { homeForRoles } from '../core/auth/role-home';

/** Public forms: password reset request, contact message, login, registration; nationality dropdown. */
export class AccountFeature extends FeatureBase {
  /** Returns true when one of this feature's forms was handled. */
  submit(event: Event, form: HTMLFormElement): boolean {
    const forgotEmail = form.querySelector<HTMLInputElement>('#forgot-email');
    if (forgotEmail) { this.submit0(event, form, forgotEmail); return true; }
    if (form.classList.contains('contact-form')) { this.submit1(event, form); return true; }
    const loginEmail = form.querySelector<HTMLInputElement>('#login-email');
    if (loginEmail) { this.submit2(event, form, loginEmail); return true; }
    const registerName = form.querySelector<HTMLInputElement>('#fullName');
    if (registerName) { this.submit3(event, form, registerName); return true; }
    return false;
  }

  private submit0(event: Event, form: HTMLFormElement, forgotEmail: any): void {
    event.preventDefault();
    this.hotelApi.requestPasswordReset({ email: forgotEmail.value.trim() }).subscribe({
      next: () => { this.notify('If an account exists for this email, password reset instructions will be sent.'); form.reset(); },
      error: () => this.notify('Password reset could not be requested right now. Please try again later.')
    });
    return;
  }

  private submit1(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value.trim() ?? '';
    const fullName = value('#full-name'); const email = value('#email'); const phone = value('#phone');
    const subject = value('#subject'); const message = value('#message');
    if (!fullName || !email || !subject || !message) { this.notify('Complete your name, email, subject, and message.'); return; }
    this.hotelApi.sendContactMessage({ fullName, email, ...(phone ? { phone } : {}), subject, message }).subscribe({
      next: () => { this.notify('Your message was sent to the hotel team.'); form.reset(); },
      error: () => this.notify('Your message could not be sent. Please try again later or contact the hotel by phone.')
    });
    return;
  }

  private submit2(event: Event, form: HTMLFormElement, loginEmail: any): void {
    event.preventDefault();
    const password = form.querySelector<HTMLInputElement>('#login-password')?.value ?? '';
    this.hotelApi.login({ email: loginEmail.value.trim(), password }).subscribe({
      next: (response) => {
        this.authSession.setSession(response.data);
        const returnUrl = this.router.parseUrl(this.router.url).queryParams['returnUrl'];
        void this.router.navigateByUrl(typeof returnUrl === 'string' && returnUrl.startsWith('/') && !returnUrl.startsWith('//') && !returnUrl.includes('\\') ? returnUrl : homeForRoles(response.data.user.roles));
      },
      error: () => this.notify('Sign in failed. Check your details or confirm that the hotel API is running.')
    });
    return;
  }

  private submit3(event: Event, form: HTMLFormElement, registerName: any): void {
    event.preventDefault();
    const email = form.querySelector<HTMLInputElement>('#registerEmail')?.value.trim() ?? '';
    const phone = form.querySelector<HTMLInputElement>('#phone')?.value.trim() ?? '';
    const password = form.querySelector<HTMLInputElement>('#registerPassword')?.value ?? '';
    const nationalityId = Number(form.querySelector<HTMLSelectElement>('#nationalityId')?.value);
    if (!Number.isInteger(nationalityId) || nationalityId <= 0) { this.notify('Select a nationality loaded from the hotel API before creating an account.'); return; }
    this.hotelApi.register({ fullName: registerName.value.trim(), email, phone, password, nationalityId }).subscribe({
      next: (response) => {
        this.authSession.setSession(response.data);
        const returnUrl = this.router.parseUrl(this.router.url).queryParams['returnUrl'];
        void this.router.navigateByUrl(typeof returnUrl === 'string' && returnUrl.startsWith('/') && !returnUrl.startsWith('//') && !returnUrl.includes('\\') ? returnUrl : homeForRoles(response.data.user.roles));
      },
      error: () => this.notify('Account creation failed. Confirm that the hotel API is running and that the details are valid.')
    });
    return;
  }

  loadNationalityOptions(): void {
    const selects = ['#nationalityId', '#nationality', '#admin-nationality'].map(selector => document.querySelector<HTMLSelectElement>(selector)).filter((item): item is HTMLSelectElement => item !== null);
    if (!selects.length) return;
    this.hotelApi.getNationalities().subscribe({
      next: (response) => {
        selects.forEach(select => {
          select.replaceChildren(new Option('Select your nationality', ''));
          response.data.forEach(nationality => select.add(new Option(nationality.countryName, String(nationality.nationalityId))));
        });
        const bookingForm = document.querySelector<HTMLFormElement>('.booking-form');
        const user = this.authSession.currentUser;
        if (bookingForm && user) {
          const name = bookingForm.querySelector<HTMLInputElement>('#guest-name'); if (name && user.fullName) { name.value = user.fullName; name.readOnly = true; }
          const email = bookingForm.querySelector<HTMLInputElement>('#guest-email'); if (email && user.email) { email.value = user.email; email.readOnly = true; }
          const phone = bookingForm.querySelector<HTMLInputElement>('#guest-phone'); if (phone && user.phone) { phone.value = user.phone; phone.readOnly = true; }
          const nationality = bookingForm.querySelector<HTMLSelectElement>('#nationality'); if (nationality && user.nationalityId) nationality.value = String(user.nationalityId);
        }
      },
      error: () => selects.forEach(select => {
        const unavailable = new Option('Nationalities unavailable — connect the hotel API', ''); unavailable.disabled = true;
        select.replaceChildren(new Option('Select your nationality', ''), unavailable);
      })
    });
  }

}
