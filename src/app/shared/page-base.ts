import { Directive, HostListener, OnInit, AfterViewInit, inject } from '@angular/core';
import { BookingDemoStore } from '../core/services/booking-demo.store';
import { AuthSessionService } from '../core/services/auth-session.service';
import { HotelApiService } from '../core/services/hotel-api.service';
import { Router } from '@angular/router';
import { homeForRoles } from '../core/auth/role-home';
import { Booking, Invoice, IssueStatus, RequestStatus } from '../core/models/hotel-api.contract';

type BookingRecord = {
  reference?: string; status?: string; checkIn?: string; checkOut?: string; roomType?: string;
  guests?: string | number; guestName?: string; fullName?: string; guestEmail?: string; email?: string;
  guestPhone?: string; phone?: string; nationality?: string; specialRequests?: string; priceAtBooking?: number; currency?: string;
  [key: string]: unknown;
};

const ROOM_INFO: Record<string, { name: string; description: string; image: string; features: string }> = {
  deluxe: { name: 'Deluxe Room', description: 'Luxury accommodation with elegant interiors.', image: 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=85', features: 'Comfortable Stay · King Bed · Free Wi-Fi' },
  executive: { name: 'Executive Suite', description: 'Premium comfort with exclusive facilities.', image: 'https://images.unsplash.com/photo-1590490359683-658d3d23f972?auto=format&fit=crop&w=1000&q=85', features: 'Premium Stay · King Bed · Free Wi-Fi' },
  presidential: { name: 'Royal Presidential Suite', description: 'The ultimate luxury experience and privacy.', image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1000&q=85', features: 'Luxury Suite · King Bed · Exclusive Facilities' }
};

const DEPARTMENT_ROLE: Record<string, string> = { Reception: 'Receptionist', Housekeeping: 'Housekeeping', Maintenance: 'Maintenance', Restaurant: 'Staff', Management: 'Admin' };
const roleForDepartment = (department: string): string => DEPARTMENT_ROLE[department] ?? 'Staff';
const departmentForRole = (role: string): string => Object.entries(DEPARTMENT_ROLE).find(([, r]) => r === role)?.[0] ?? role;

@Directive()
export abstract class PageBase implements OnInit, AfterViewInit {
  private readonly bookingStore = inject(BookingDemoStore);
  private readonly authSession = inject(AuthSessionService);
  private readonly hotelApi = inject(HotelApiService);
  private readonly router = inject(Router);
  private apiBookingRecords: BookingRecord[] | null = null;
  protected readonly pageTitle: string = 'Grand Royal Hotel';

  ngOnInit(): void {
    document.title = this.pageTitle;
    document.documentElement.classList.add('has-js');
  }

  ngAfterViewInit(): void {
    this.validateDateFields();
    this.validatePasswordConfirmation();
    this.applyTableFilters();
    this.loadGuestBookings();
    this.loadGuestDashboard();
    this.loadAdminBookings();
    this.loadAdminRooms();
    this.loadAdminStaff();
    this.populateBookingDetails();
    this.loadBookingDetailsFromApi();
    this.populateModifyBooking();
    this.populateCancelBooking();
    this.restoreAdminBookingDemoRows();
    this.loadGuestServiceRequests();
    this.loadAdminServiceRequests();
    this.loadAdminMaintenanceIssues();
    this.loadAssignedCleaningTasks();
    this.loadAssignedServiceRequests();
    this.loadMyMaintenanceIssues();
    this.populateStaffIdentity();
    this.populateGuestIdentity();
    this.populateAdminIdentity();
    this.populateReceptionIdentity();
    this.loadNationalityOptions();
    this.loadBookingRoomTypes();
    this.loadAdminBookingRoomTypes();
    this.loadAdminPolicies();
    this.loadAdminDashboardStats();
    this.loadAdminInvoices();
    this.loadPublicRoomTypes();
    this.populateBookingSearchFromQuery();
  }


  /** Small non-blocking message (replaces alert()). Errors stay a bit longer. */
  protected notify(message: string, kind?: 'success' | 'error' | 'info'): void {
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
  protected showSecret(title: string, note: string, secret: string): void {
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

  printPage(event?: Event): void {
    event?.preventDefault();
    window.print();
  }

  @HostListener('submit', ['$event'])
  handleFormSubmit(event: Event): void {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;

    // Refresh cross-field date rules immediately before validating/submitting.
    this.validateDateFields();
    if (!form.checkValidity()) {
      form.reportValidity();
      event.preventDefault();
      return;
    }

    // The homepage has a compact availability form, not the full guest booking form.
    // Preserve its search criteria when routing the guest to the detailed booking page.
    if (form.classList.contains('booking-form') && !form.querySelector('#guest-name')) {
      event.preventDefault();
      const checkInDate = form.querySelector<HTMLInputElement>('#checkin')?.value ?? '';
      const checkOutDate = form.querySelector<HTMLInputElement>('#checkout')?.value ?? '';
      const guestsCount = Number(form.querySelector<HTMLSelectElement>('#guests')?.value ?? 1);
      const today = this.toIsoDate(new Date());
      if (!checkInDate || !checkOutDate || checkInDate < today || checkOutDate <= checkInDate || !Number.isInteger(guestsCount) || guestsCount < 1) {
        this.notify('Choose a check-in date today or later, a later check-out date, and a valid guest count.');
        return;
      }
      void this.router.navigate(['/booking'], { queryParams: { checkInDate, checkOutDate, guestsCount } });
      return;
    }

    const forgotEmail = form.querySelector<HTMLInputElement>('#forgot-email');
    if (forgotEmail) {
      event.preventDefault();
      this.hotelApi.requestPasswordReset({ email: forgotEmail.value.trim() }).subscribe({
        next: () => { this.notify('If an account exists for this email, password reset instructions will be sent.'); form.reset(); },
        error: () => this.notify('Password reset could not be requested right now. Please try again later.')
      });
      return;
    }

    if (form.classList.contains('contact-form')) {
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

    const loginEmail = form.querySelector<HTMLInputElement>('#login-email');
    if (loginEmail) {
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

    const registerName = form.querySelector<HTMLInputElement>('#fullName');
    if (registerName) {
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

    if (form.classList.contains('cancel-booking-form')) {
      event.preventDefault();
      const reference = (this.bookingStore.getSelectedReference() || form.querySelector<HTMLInputElement>('#booking-reference')?.value || '').replace(/^#/, '').trim();
      const reason = form.querySelector<HTMLSelectElement>('#cancel-reason')?.value || '';
      const additionalDetails = form.querySelector<HTMLTextAreaElement>('#additional-details')?.value || '';
      if (!reference) { this.notify('Open a booking from your booking history before cancelling it.'); return; }
      this.hotelApi.getBookingByReference(reference).subscribe({
        next: (bookingResponse) => {
          const booking = bookingResponse.data;
          this.hotelApi.getCancellationQuote(booking.bookingId).subscribe({
            next: (quoteResponse) => {
              const quote = quoteResponse.data;
              if (!quote.canCancel) { this.notify(quote.policyText || 'This booking is not eligible for cancellation.'); return; }
              const summary = `Cancellation fee: ${quote.currency} ${quote.cancellationFee.toFixed(2)}\nEstimated refund: ${quote.currency} ${quote.refundAmount.toFixed(2)}\n\n${quote.policyText}`;
              if (!window.confirm(`Review the cancellation terms before confirming:\n\n${summary}`)) return;
              this.hotelApi.cancelBooking(booking.bookingId, { reason, additionalDetails }).subscribe({
                next: (result) => {
                  if (result.data.refund) {
                    this.hotelApi.getRefund(result.data.refund.refundId).subscribe({
                      next: (refundResponse) => { this.notify(`Booking ${booking.bookingReference} was cancelled. Latest refund status: ${refundResponse.data.status}. A cancellation does not mean the refund has already reached your payment method.`); void this.router.navigateByUrl('/booking-history'); },
                      error: () => { this.notify(`Booking ${booking.bookingReference} was cancelled. Refund status is ${result.data.refund?.status || 'pending'}; the latest refund status could not be retrieved.`); void this.router.navigateByUrl('/booking-history'); }
                    });
                  } else {
                    this.notify(`Booking ${booking.bookingReference} was cancelled. No refund was issued by the server.`);
                    void this.router.navigateByUrl('/booking-history');
                  }
                },
                error: () => this.notify('Cancellation failed. The booking status or cancellation policy may have changed.')
              });
            },
            error: () => this.notify('The cancellation quote could not be loaded. No cancellation was performed.')
          });
        },
        error: () => {
          const localBookings = this.getBookings();
          const local = localBookings.find(item => item.reference === reference);
          if (!local) { this.notify('Booking not found or the hotel API is unavailable.'); return; }
          const currentStatus = this.getBookingStatus(local);
          if (currentStatus === 'Cancelled' || currentStatus === 'Completed') { this.notify(`This ${currentStatus.toLowerCase()} booking cannot be cancelled.`); return; }
          if (!window.confirm('Cancel this browser-demo booking? No server cancellation or refund will be performed.')) return;
          local.status = 'Cancelled'; local['cancelReason'] = reason; local['cancellationDetails'] = additionalDetails;
          if (!this.saveBookings(localBookings)) { this.notify('The cancellation could not be saved in this browser.'); return; }
          this.notify('The browser-demo booking was marked as cancelled. No refund was processed.');
          void this.router.navigateByUrl('/booking-history');
        }
      });
      return;
    }

    if (form.classList.contains('modify-booking-form')) {
      event.preventDefault();
      const reference = this.bookingStore.getSelectedReference();
      const bookings = this.getBookings();
      const index = bookings.findIndex((item) => item.reference === reference);
      if (index < 0) {
        const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
        const checkInDate = value('#check-in'); const checkOutDate = value('#check-out'); const guestsCount = Number(value('#guests'));
        if (!checkInDate || !checkOutDate || checkInDate < this.toIsoDate(new Date()) || checkOutDate <= checkInDate || !Number.isInteger(guestsCount) || guestsCount < 1) { this.notify('Choose a check-in date today or later, a later check-out date, and a valid guest count.'); return; }
        this.hotelApi.getBookingByReference(reference).subscribe({
          next: (bookingResponse) => {
            const booking = bookingResponse.data;
            if (['Cancelled', 'CheckedOut', 'CheckedIn'].includes(booking.bookingStatus)) { this.notify('This booking can no longer be modified.'); return; }
            this.hotelApi.modifyBooking(booking.bookingId, { checkInDate, checkOutDate, guestsCount, roomId: booking.roomId }).subscribe({
              next: (result) => {
                if (result.data.paymentRequired) {
                  if (result.data.paymentCheckoutUrl) { window.location.assign(result.data.paymentCheckoutUrl); return; }
                  this.notify('The requested changes require additional payment. The server has not confirmed the change yet because no payment checkout link was returned.');
                  return;
                }
                this.notify(`Booking ${result.data.booking.bookingReference} was updated. Current status: ${result.data.booking.bookingStatus}.`);
                this.bookingStore.setSelectedReference(result.data.booking.bookingReference);
                void this.router.navigate(['/booking-details'], { queryParams: { bookingReference: result.data.booking.bookingReference } });
              },
              error: () => this.notify('The server could not modify this booking. The original booking should remain unchanged if availability or payment validation failed.')
            });
          },
          error: () => this.notify('Booking not found. Open the reservation from your account and try again.')
        });
        return;
      }
      const currentStatus = this.getBookingStatus(bookings[index]);
      if (currentStatus === 'Cancelled' || currentStatus === 'Completed') { this.notify(`A ${currentStatus.toLowerCase()} booking cannot be modified.`); return; }
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      const checkIn = value('#check-in');
      const checkOut = value('#check-out');
      const today = this.toIsoDate(new Date());
      if (!checkIn || !checkOut || checkIn < today || checkOut <= checkIn) { this.notify('Choose a check-in date today or later, and a check-out date after check-in.'); return; }
      bookings[index] = { ...bookings[index], checkIn, checkOut, guests: value('#guests'), roomType: value('#room-type'), specialRequests: value('#special-requests'), updatedAt: new Date().toISOString() };
      if (!this.saveBookings(bookings)) { this.notify('The changes could not be saved in this browser. Please check browser storage and try again.'); return; }
      this.notify('Booking changes were saved in this browser demo.');
      window.location.href = '/booking-details';
      return;
    }

    // Admin booking creation has a different form contract from the guest booking form.
    if (form.classList.contains('booking-add-form')) {
      event.preventDefault();
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      const checkInDate = value('#new-checkin'); const checkOutDate = value('#new-checkout');
      const guestsCount = Number(value('#guest-adults') || 1) + Number(value('#guest-children') || 0);
      const roomTypeId = Number(value('#new-room-type')); const nationalityId = Number(value('#admin-nationality'));
      const paymentMethod = value('#booking-payment');
      if (checkInDate < this.toIsoDate(new Date()) || checkOutDate <= checkInDate || !Number.isInteger(guestsCount) || guestsCount < 1 || !Number.isInteger(roomTypeId) || roomTypeId < 1 || !Number.isInteger(nationalityId) || nationalityId < 1 || !paymentMethod) { this.notify('Complete the guest, nationality, dates, room type, and payment method correctly.'); return; }
      this.hotelApi.searchAvailability({ checkInDate, checkOutDate, guestsCount, roomTypeId }).subscribe({
        next: (availability) => {
          const room = availability.data[0];
          if (!room) { this.notify('No rooms are available for the selected dates and room type.'); return; }
          const command = { roomId: room.roomId, roomTypeId, checkInDate, checkOutDate, guestsCount, fullName: value('#guest-name'), email: value('#guest-email'), phone: value('#guest-phone'), nationalityId, ...(value('#booking-notes') ? { specialRequests: value('#booking-notes') } : {}) };
          this.hotelApi.createBooking(command).subscribe({
            next: (created) => {
              const booking = created.data.booking;
              const reference = booking.bookingReference;
              if (!created.data.paymentRequired) {
                this.notify(`Booking ${reference} was created. Current server status: ${booking.bookingStatus}.`);
                this.loadAdminBookings(); form.reset(); return;
              }
              if (created.data.paymentCheckoutUrl) { window.location.assign(created.data.paymentCheckoutUrl); return; }
              if (created.data.payment) {
                this.notify(`Booking ${reference} is awaiting payment confirmation. No duplicate payment was created.`);
                this.loadAdminBookings(); form.reset(); return;
              }
              this.hotelApi.createPayment({ bookingId: booking.bookingId, method: paymentMethod, returnUrl: `${window.location.origin}/booking-details?bookingReference=${encodeURIComponent(reference)}` }).subscribe({
                next: (payment) => {
                  if (payment.data.checkoutUrl) { window.location.assign(payment.data.checkoutUrl); return; }
                  this.notify(`Booking ${reference} was created as Pending. Payment has not been confirmed.`); this.loadAdminBookings(); form.reset();
                },
                error: () => { this.notify(`Booking ${reference} was created as Pending, but payment setup failed. It is not confirmed.`); this.loadAdminBookings(); form.reset(); }
              });
            },
            error: () => this.notify('The booking could not be created. The server may have rejected the guest details or availability.')
          });
        },
        error: () => this.notify('Room availability could not be checked. Confirm that the hotel API is running.')
      });
      return;
    }

    if (form.classList.contains('booking-form')) {
      event.preventDefault();
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      const checkInDate = value('#check-in'); const checkOutDate = value('#check-out');
      const guestsCount = Number(value('#guests')); const roomTypeId = Number(value('#room-type'));
      const nationalityId = Number(value('#nationality')); const paymentMethod = value('#payment-method');
      const message = document.querySelector<HTMLElement>('#availability-message');
      if (message) message.textContent = 'Checking room availability…';
      if (!Number.isInteger(guestsCount) || guestsCount < 1 || !Number.isInteger(roomTypeId) || roomTypeId < 1 || !Number.isInteger(nationalityId) || nationalityId < 1 || !paymentMethod) {
        if (message) message.textContent = 'Select guests, room type, nationality, and payment method.';
        this.notify('Complete all required booking selections.'); return;
      }
      this.hotelApi.searchAvailability({ checkInDate, checkOutDate, guestsCount, roomTypeId }).subscribe({
        next: (availability) => {
          const availableRooms = availability.data;
          if (!availableRooms.length) { if (message) message.textContent = 'No rooms are available for these dates and preferences.'; this.notify('No rooms are available for the selected dates. Choose different dates or a different room type.'); return; }
          const room = availableRooms[0];
          const start = new Date(`${checkInDate}T00:00:00`); const end = new Date(`${checkOutDate}T00:00:00`);
          const nights = Math.round((end.getTime() - start.getTime()) / 86400000);
          const selectedRoomType = form.querySelector<HTMLSelectElement>('#room-type')?.selectedOptions[0];
          const nightlyRate = room.roomType?.basePrice ?? Number(selectedRoomType?.dataset['basePrice'] || 0);
          const bookingAmount = Math.max(0, nightlyRate * nights);
          if (!Number.isFinite(bookingAmount) || bookingAmount <= 0) { if (message) message.textContent = 'Room pricing is unavailable. Please contact the hotel team.'; this.notify('The selected room price was not returned by the hotel API.'); return; }
          const discountCode = value('#discount-code');
          const submitBooking = () => {
            const command = { roomId: room.roomId, roomTypeId, checkInDate, checkOutDate, guestsCount, fullName: value('#guest-name'), email: value('#guest-email'), phone: value('#guest-phone'), nationalityId, ...(discountCode ? { discountCode } : {}), ...(value('#special-requests') ? { specialRequests: value('#special-requests') } : {}) };
            this.hotelApi.createBooking(command).subscribe({
              next: (created) => {
                const booking = created.data.booking;
                const reference = booking.bookingReference; this.bookingStore.setSelectedReference(reference);
                if (!created.data.paymentRequired) {
                  if (message) message.textContent = `Booking ${reference} was created. Current server status: ${booking.bookingStatus}.`;
                  void this.router.navigate(['/booking-details'], { queryParams: { bookingReference: reference } });
                  return;
                }
                if (created.data.paymentCheckoutUrl) { window.location.assign(created.data.paymentCheckoutUrl); return; }
                if (created.data.payment) {
                  if (message) message.textContent = `Booking ${reference} is awaiting payment confirmation.`;
                  this.notify(`Booking ${reference} is awaiting payment confirmation. No duplicate payment was created.`);
                  return;
                }
                this.hotelApi.createPayment({ bookingId: booking.bookingId, method: paymentMethod, returnUrl: `${window.location.origin}/booking-details?bookingReference=${encodeURIComponent(reference)}` }).subscribe({
                  next: (payment) => {
                    if (payment.data.checkoutUrl) { window.location.assign(payment.data.checkoutUrl); return; }
                    if (message) message.textContent = `Booking ${reference} is pending payment confirmation.`;
                    this.notify(`Booking request ${reference} was created. Payment is pending; the reservation is not confirmed yet.`);
                  },
                  error: () => { if (message) message.textContent = `Booking ${reference} is pending payment setup.`; this.notify(`Booking ${reference} was created as Pending, but payment setup failed. It is not confirmed.`); }
                });
              },
              error: () => { if (message) message.textContent = 'The booking could not be created.'; this.notify('The booking request was rejected by the hotel server. Check availability and your details.'); }
            });
          };
          if (discountCode) {
            this.hotelApi.validateDiscount({ code: discountCode, bookingAmount, checkInDate }).subscribe({
              next: (discount) => { if (!discount.data.valid) { if (message) message.textContent = discount.data.reason || 'Discount code is invalid.'; this.notify(discount.data.reason || 'The discount code is not valid.'); return; } submitBooking(); },
              error: () => { if (message) message.textContent = 'Discount validation failed.'; this.notify('The discount code could not be validated. Try again or remove it.'); }
            });
          } else submitBooking();
        },
        error: () => { if (message) message.textContent = 'Availability could not be checked.'; this.notify('Room availability could not be checked. Confirm that the hotel API is running.'); }
      });
      return;
    }

    if (form.classList.contains('add-room-form')) {
      event.preventDefault();
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      const roomNumber = value('#new-room-number'); const floor = Number(value('#new-room-floor'));
      const roomTypeId = Number(value('#new-room-type')); const status = value('#new-room-status') as 'Available' | 'Reserved' | 'Occupied' | 'Cleaning' | 'Maintenance';
      if (!roomNumber || !Number.isInteger(floor) || floor < 1 || !Number.isInteger(roomTypeId) || roomTypeId < 1 || !['Available', 'Reserved', 'Occupied', 'Cleaning', 'Maintenance'].includes(status)) { this.notify('Complete the room number, floor, room type, and status.'); return; }
      const command = { roomNumber, floor, roomTypeId, status };
      const roomId = Number(form.dataset['roomId'] || 0);
      const request = roomId > 0 ? this.hotelApi.updateRoom(roomId, command) : this.hotelApi.createRoom(command);
      request.subscribe({
        next: () => {
          form.reset(); delete form.dataset['roomId'];
          const heading = document.querySelector<HTMLElement>('.add-room-heading h2'); if (heading) heading.textContent = 'Add New Room';
          const submit = form.querySelector<HTMLButtonElement>('.save-room-btn'); if (submit) submit.textContent = 'SAVE NEW ROOM';
          this.loadAdminRooms(); this.notify(roomId > 0 ? 'Room updated on the hotel server.' : 'Room created on the hotel server.');
        },
        error: () => this.notify('Room could not be saved. Check the room type, room number, and admin API connection.')
      });
      return;
    }

    if (form.classList.contains('room-type-price-form')) {
      event.preventDefault();
      const roomTypeId = Number(form.querySelector<HTMLSelectElement>('#price-room-type')?.value || 0);
      const basePrice = Number(form.querySelector<HTMLInputElement>('#room-type-base-price')?.value || 0);
      if (!Number.isInteger(roomTypeId) || roomTypeId <= 0 || !Number.isFinite(basePrice) || basePrice <= 0) { this.notify('Select a room type and enter a positive base price.'); return; }
      this.hotelApi.updateRoomTypePrice(roomTypeId, { basePrice }).subscribe({
        next: () => { this.notify('Room type base price updated on the hotel server.'); this.loadAdminRooms(); form.reset(); },
        error: () => this.notify('Room type price could not be updated. Check admin permissions and API connection.')
      });
      return;
    }

    if (form.classList.contains('staff-add-form')) {
      event.preventDefault();
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      const command = { fullName: value('#staff-full-name'), email: value('#staff-email-address'), phone: value('#staff-phone-number'), role: roleForDepartment(value('#staff-department')), position: value('#staff-position'), employmentStatus: value('#staff-employment-status') };
      const staffId = Number(form.dataset['staffId'] || 0);
      const request = staffId > 0 ? this.hotelApi.updateStaff(staffId, command) : this.hotelApi.createStaff(command);
      request.subscribe({
        next: (saved) => {
          const temp = (saved.data as { temporaryPassword?: string }).temporaryPassword;
          if (temp) this.showSecret('Employee created', `Give ${command.fullName} this temporary password. It is shown only once; they should change it after the first sign-in.`, temp);
          form.reset(); delete form.dataset['staffId'];
          const heading = document.querySelector<HTMLElement>('.staff-form-heading h2'); if (heading) heading.textContent = 'Add New Employee';
          const submit = form.querySelector<HTMLButtonElement>('.staff-submit-btn'); if (submit) submit.textContent = 'ADD EMPLOYEE';
          this.loadAdminStaff(); this.notify(staffId > 0 ? 'Staff record updated.' : 'Staff member created.');
        },
        error: () => this.notify('Staff record could not be saved. The email may already be in use.')
      });
      return;
    }

    if (form.classList.contains('maintenance-report-form')) {
      event.preventDefault();
      const roomId = Number(form.querySelector<HTMLInputElement>('#maintenance-room-id')?.value || 0);
      const description = form.querySelector<HTMLTextAreaElement>('#maintenance-description')?.value.trim() ?? '';
      const priority = form.querySelector<HTMLSelectElement>('#maintenance-priority')?.value ?? '';
      const staffInput = form.querySelector<HTMLInputElement>('#maintenance-staff-id')?.value.trim() ?? '';
      const assignedStaffId = staffInput ? Number(staffInput) : undefined;
      if (!Number.isInteger(roomId) || roomId <= 0 || !description || !['Low', 'Medium', 'High'].includes(priority) || (assignedStaffId !== undefined && (!Number.isInteger(assignedStaffId) || assignedStaffId <= 0))) {
        this.notify('Enter a valid room ID, issue description, priority, and optional positive staff ID.'); return;
      }
      this.hotelApi.reportMaintenanceIssue({ roomId, description, priority, ...(assignedStaffId ? { assignedStaffId } : {}) }).subscribe({
        next: (response) => {
          const grid = document.querySelector<HTMLElement>('.staff-maintenance-grid');
          if (grid) {
            const card = document.createElement('div'); card.className = 'staff-maintenance-item';
            const meta = document.createElement('div'); const id = document.createElement('span'); id.className = 'maintenance-id'; id.textContent = `#MI-${response.data.issueId}`;
            const priorityTag = document.createElement('span'); priorityTag.className = `staff-priority ${priority.toLowerCase()}`; priorityTag.textContent = `${priority} Priority`; meta.append(id, priorityTag);
            const heading = document.createElement('h3'); heading.textContent = description;
            const room = document.createElement('p'); room.textContent = `Room ID: ${roomId}`;
            const status = document.createElement('span'); status.className = 'staff-status pending'; status.textContent = 'Open';
            card.append(meta, heading, room, status); grid.prepend(card);
          }
          this.notify('Maintenance issue reported to the hotel server. The room status will be managed by the backend.');
          form.reset();
        },
        error: () => this.notify('The maintenance issue could not be reported. Check the room ID and staff permissions.')
      });
      return;
    }

    if (form.querySelector('#service-type')) {
      event.preventDefault();
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      this.hotelApi.createServiceRequest({ bookingReference: value('#booking-reference'), requestType: value('#service-type'), description: value('#request-description') }).subscribe({
        next: () => { this.notify('Your service request was submitted to the hotel server.'); form.reset(); },
        error: () => this.notify('The service request could not be submitted. Check the booking reference and confirm that the hotel API is running.')
      });
      return;
    }

    if (form.classList.contains('cleaning-task-form')) {
      event.preventDefault();
      const roomId = Number(form.querySelector<HTMLSelectElement>('#cleaning-room-id')?.value || 0);
      const staffId = Number(form.querySelector<HTMLSelectElement>('#cleaning-staff-id')?.value || 0);
      const scheduledAt = form.querySelector<HTMLInputElement>('#cleaning-scheduled-at')?.value || '';
      const scheduledDate = new Date(scheduledAt);
      if (!Number.isInteger(roomId) || roomId <= 0 || !Number.isInteger(staffId) || staffId <= 0 || !scheduledAt || Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() < Date.now() - 60_000) {
        this.notify('Select a room, an assigned staff member, and a valid future cleaning date and time.');
        return;
      }
      this.hotelApi.createCleaningTask({ roomId, staffId, scheduledAt: scheduledDate.toISOString() }).subscribe({
        next: (response) => {
          this.notify(`Cleaning task #${response.data.taskId} was assigned successfully.`);
          form.reset();
        },
        error: () => this.notify('The cleaning task could not be assigned. Check the room, staff assignment, and admin API permissions.')
      });
      return;
    }

    if (form.classList.contains('admin-report-form')) {
      event.preventDefault();
      const from = form.querySelector<HTMLInputElement>('#report-from')?.value ?? '';
      const to = form.querySelector<HTMLInputElement>('#report-to')?.value ?? '';
      const reportType = form.querySelector<HTMLSelectElement>('#report-type')?.value as 'occupancy' | 'revenue' | 'bookings' | 'operations';
      const output = document.querySelector<HTMLElement>('#admin-report-results');
      if (!from || !to || to < from) { this.notify('Choose a valid report date range.'); return; }
      if (output) output.textContent = 'Generating report…';
      this.hotelApi.getAdminReport({ from, to, reportType }).subscribe({
        next: (response) => {
          if (!output) return; output.replaceChildren();
          const heading = document.createElement('h3'); heading.textContent = `${response.data.reportType} report (${response.data.from} to ${response.data.to})`; output.appendChild(heading);
          const generated = document.createElement('p'); generated.textContent = `Generated: ${new Date(response.data.generatedAt).toLocaleString()}`; output.appendChild(generated);
          const reportMetrics = document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-report-item h3');
          const reportBars = document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-progress > div');
          const summary = response.data.summary;
          if (typeof summary?.occupancyRate === 'number' && reportMetrics[0]) { reportMetrics[0].textContent = `${summary.occupancyRate.toFixed(1)}%`; if (reportBars[0]) reportBars[0].style.width = `${Math.max(0, Math.min(100, summary.occupancyRate))}%`; }
          if (typeof summary?.taskCompletionRate === 'number' && reportMetrics[2]) { reportMetrics[2].textContent = `${summary.taskCompletionRate.toFixed(1)}%`; if (reportBars[2]) reportBars[2].style.width = `${Math.max(0, Math.min(100, summary.taskCompletionRate))}%`; }
          if (!response.data.rows.length) { const empty = document.createElement('p'); empty.textContent = 'No report data was returned for this period.'; output.appendChild(empty); return; }
          const keys = [...new Set(response.data.rows.flatMap(row => Object.keys(row)))];
          const table = document.createElement('table'); table.className = 'admin-table';
          const head = document.createElement('thead'); const headerRow = document.createElement('tr'); keys.forEach(key => { const cell = document.createElement('th'); cell.textContent = key; headerRow.appendChild(cell); }); head.appendChild(headerRow); table.appendChild(head);
          const body = document.createElement('tbody'); response.data.rows.forEach(record => { const row = document.createElement('tr'); keys.forEach(key => { const cell = document.createElement('td'); cell.textContent = record[key] === null || record[key] === undefined ? '—' : String(record[key]); row.appendChild(cell); }); body.appendChild(row); }); table.appendChild(body); output.appendChild(table);
        },
        error: () => { if (output) output.textContent = 'Report generation failed. Check admin permissions and API connection.'; }
      });
      return;
    }

    if (form.classList.contains('policy-form')) {
      event.preventDefault();
      const title = form.querySelector<HTMLInputElement>('#policy-title')?.value.trim() ?? '';
      const category = form.querySelector<HTMLSelectElement>('#policy-category')?.value.trim() ?? '';
      const description = form.querySelector<HTMLTextAreaElement>('#policy-description')?.value.trim() ?? '';
      const status = form.querySelector<HTMLSelectElement>('#policy-status')?.value ?? 'Active';
      const policyType = category || title;
      const policyText = title && description ? `${title}\n\n${description}` : (description || title);
      const isActive = status.toLowerCase() === 'active';
      const policyId = Number(form.dataset['policyId'] || 0);
      const request = policyId > 0
        ? this.hotelApi.updatePolicy(policyId, { policyType, policyText, isActive })
        : this.hotelApi.createPolicy({ policyType, policyText, isActive });
      request.subscribe({
        next: () => {
          form.reset(); delete form.dataset['policyId'];
          const heading = document.querySelector<HTMLElement>('.policy-form-section h2');
          if (heading) heading.textContent = 'Add New Policy';
          const submit = form.querySelector<HTMLButtonElement>('.policy-save-btn');
          if (submit) submit.textContent = 'SAVE POLICY';
          this.loadAdminPolicies();
          this.notify('Policy saved successfully on the hotel server.');
        },
        error: () => this.notify('The policy could not be saved. Confirm that the admin API is running and that your account has permission.')
      });
      return;
    }

    if (form.classList.contains('guest-feedback-form')) {
      event.preventDefault();
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      const rating = Number(form.querySelector<HTMLInputElement>('input[name="rating"]:checked')?.value || 0);
      this.hotelApi.submitFeedback({ bookingReference: value('#booking-reference'), rating, comments: `${value('#feedback-title')}\n\n${value('#feedback-message')}` }).subscribe({
        next: () => { this.notify('Thank you. Your feedback was submitted to the hotel server.'); form.reset(); },
        error: () => this.notify('Your feedback could not be submitted. Verify the booking reference and confirm that the hotel API is running.')
      });
      return;
    }

    // Browser-only demo booking flow. Replace this demo handler with the corresponding HotelApiService workflow when the Node.js API is ready.
    const guestName = form.querySelector<HTMLInputElement>('#guest-name');
    if (guestName) {
      event.preventDefault();
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      const booking = {
        reference: `GRH-${Date.now()}`,
        guestName: value('#guest-name'), guestEmail: value('#guest-email'), guestPhone: value('#guest-phone'),
        fullName: value('#guest-name'), email: value('#guest-email'), phone: value('#guest-phone'),
        nationality: value('#nationality'), checkIn: value('#check-in'), checkOut: value('#check-out'),
        guests: value('#guests'), roomType: value('#room-type'), specialRequests: value('#special-requests'),
        status: 'Pending', createdAt: new Date().toISOString()
      };
      try {
        const bookings = this.getBookings();
        bookings.push(booking);
        if (!this.saveBookings(bookings)) { this.notify('The demo booking could not be saved in this browser.'); return; }
        this.notify(`Your booking request has been saved in this browser.\n\nBooking Reference: ${booking.reference}\n\nThis is a front-end demo, not a server reservation.`);
        form.reset();
      } catch {
        this.notify('The demo booking could not be saved in this browser.');
      }
      return;
    }

    // No backend request is sent from this standalone front-end build.
    event.preventDefault();
    this.notify('The form is validated. It will submit to the Node.js API after the API endpoint is connected.');
  }

  @HostListener('input', ['$event'])
  handleInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === 'search') this.applyTableFilters();
    this.checkPasswordConfirmation();
    this.validateDateFields();
  }

  @HostListener('change', ['$event'])
  handleChange(event: Event): void {
    this.applyTableFilters();
    this.validateDateFields();
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.id === 'new-room-type') this.updateRoomTypeFields(target);
    if (target instanceof HTMLSelectElement && target.id === 'price-room-type') this.updateRoomTypePriceField(target);
  }

  @HostListener('click', ['$event'])
  handlePageClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const invoiceLookup = target.closest<HTMLButtonElement>('.invoice-create-btn');
    const invoiceView = target.closest<HTMLButtonElement>('.invoice-view-btn[data-booking-reference]');
    if (invoiceLookup || invoiceView) {
      const reference = invoiceView?.dataset['bookingReference'] || window.prompt('Enter the booking reference for the invoice:')?.trim().replace(/^#/, '') || '';
      if (reference) this.loadInvoiceByReference(reference);
      return;
    }

    const receptionCheckIn = target.closest<HTMLButtonElement>('.reception-action.check-in');
    if (receptionCheckIn) {
      const row = receptionCheckIn.closest('tr');
      const reference = row?.cells[0]?.textContent?.replace(/^#/, '').trim() ?? '';
      const documentReference = window.prompt('Enter the guest ID document reference after checking the physical ID:')?.trim() ?? '';
      if (!reference || !documentReference) { this.notify('Check-in cancelled. A booking reference and ID document reference are required.'); return; }
      if (!window.confirm('Confirm that you physically checked the guest ID and verified the booking details?')) return;
      this.hotelApi.getNationalities().subscribe({
        next: nationalities => {
          const choices = nationalities.data.map(item => `${item.nationalityId}: ${item.countryName}`).join('\n');
          const nationalityId = Number(window.prompt(`Enter the verified nationality ID from this list:\n${choices}`) ?? '');
          if (!Number.isInteger(nationalityId) || !nationalities.data.some(item => item.nationalityId === nationalityId)) { this.notify('Check-in cancelled. Choose a nationality ID from the server list.'); return; }
          this.hotelApi.getBookingByReference(reference).subscribe({
            next: response => this.hotelApi.receptionistCheckIn(response.data.bookingId, { guestIdDocumentReference: documentReference, nationalityId }).subscribe({
              next: () => {
                const statusCell = row?.cells[5];
                if (statusCell) { statusCell.replaceChildren(); const tag = document.createElement('span'); tag.className = 'reception-status checked-in'; tag.textContent = 'Checked-in'; statusCell.appendChild(tag); }
                receptionCheckIn.disabled = true;
                this.notify('Guest check-in was recorded by the hotel server.');
              },
              error: () => this.notify('The server rejected check-in. Verify the guest ID, booking status, and staff permissions.')
            }),
            error: () => this.notify('Booking not found or unavailable. Check the booking reference and API connection.')
          });
        },
        error: () => this.notify('Nationality list could not be loaded. No check-in was performed.')
      });
      return;
    }

    const receptionCheckOut = target.closest<HTMLButtonElement>('.reception-action.check-out');
    if (receptionCheckOut) {
      const row = receptionCheckOut.closest('tr');
      const reference = row?.cells[0]?.textContent?.replace(/^#/, '').trim() ?? '';
      if (!reference) return;
      this.hotelApi.getBookingByReference(reference).subscribe({
        next: (bookingResponse) => this.hotelApi.previewCheckOut(bookingResponse.data.bookingId).subscribe({
          next: (preview) => {
            const amount = `${preview.data.currency} ${preview.data.totalAmount.toFixed(2)}`;
            const breakdown = `Subtotal: ${preview.data.currency} ${preview.data.subtotal.toFixed(2)}\nTax: ${preview.data.currency} ${preview.data.taxAmount.toFixed(2)}\nTotal: ${amount}`;
            if (!window.confirm(`Review checkout charges and confirm checkout?\n\n${breakdown}`)) return;
            this.hotelApi.confirmCheckOut(bookingResponse.data.bookingId).subscribe({
              next: (result) => {
                const statusCell = row?.cells[5];
                if (statusCell) { statusCell.replaceChildren(); const tag = document.createElement('span'); tag.className = 'reception-status checked-out'; tag.textContent = 'Checked-out'; statusCell.appendChild(tag); }
                receptionCheckOut.disabled = true;
                this.notify(`Checkout completed. Invoice #${result.data.invoice.invoiceId} was generated.`);
              },
              error: () => this.notify('Checkout could not be completed. The booking or invoice state may have changed.')
            });
          },
          error: () => this.notify('Checkout preview could not be loaded. No checkout was performed.')
        }),
        error: () => this.notify('Booking not found or unavailable. Check the booking reference and API connection.')
      });
      return;
    }

    const completeTaskButton = target.closest<HTMLButtonElement>('.task-complete-btn[data-task-id]');
    if (completeTaskButton) {
      const taskId = Number(completeTaskButton.dataset['taskId']);
      if (!Number.isInteger(taskId) || taskId <= 0) return;
      if (!window.confirm('Confirm that cleaning is complete and the required room inspection has passed? The backend will only release the room after this confirmation.')) return;
      this.hotelApi.completeCleaningTask(taskId, { inspectionPassed: true }).subscribe({
        next: () => { this.notify('Cleaning task completed and inspection result recorded.'); this.loadAssignedCleaningTasks(); },
        error: () => this.notify('The task could not be completed. The room will not be marked available.')
      });
      return;
    }

    const roomDeleteButton = target.closest<HTMLButtonElement>('.room-delete-btn');
    if (roomDeleteButton) {
      const roomId = Number(roomDeleteButton.dataset['roomId'] || 0);
      if (!roomId) { this.notify('This is sample room data. It can be managed after the room list is loaded from the API.'); return; }
      if (!window.confirm('Deactivate this room? It will no longer be available for new bookings.')) return;
      this.hotelApi.deactivateRoom(roomId).subscribe({ next: () => { this.notify('Room deactivated on the hotel server.'); this.loadAdminRooms(); }, error: () => this.notify('Room could not be deactivated. It may have an active booking or maintenance task.') });
      return;
    }
    const roomEditLink = target.closest<HTMLAnchorElement>('.room-edit-btn');
    if (roomEditLink) {
      const roomId = Number(roomEditLink.dataset['roomId'] || 0);
      if (!roomId) { this.notify('This is sample room data. Load the room list from the API before editing.'); return; }
      const form = document.querySelector<HTMLFormElement>('.add-room-form'); if (!form) return;
      this.hotelApi.getAdminRooms().subscribe({
        next: (response) => {
          const room = response.data.find(item => item.roomId === roomId); if (!room) { this.notify('Room record was not found.'); return; }
          form.dataset['roomId'] = String(room.roomId);
          const set = (selector: string, value: string) => { const field = form.querySelector<HTMLInputElement | HTMLSelectElement>(selector); if (field) field.value = value; };
          set('#new-room-number', room.roomNumber); set('#new-room-floor', String(room.floor)); set('#new-room-type', String(room.roomTypeId)); set('#new-room-status', room.status);
          const typeSelect = form.querySelector<HTMLSelectElement>('#new-room-type'); if (typeSelect) this.updateRoomTypeFields(typeSelect);
          const heading = document.querySelector<HTMLElement>('.add-room-heading h2'); if (heading) heading.textContent = 'Edit Room';
          const submit = form.querySelector<HTMLButtonElement>('.save-room-btn'); if (submit) submit.textContent = 'UPDATE ROOM';
          form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
        error: () => this.notify('Room details could not be loaded from the server.')
      });
      return;
    }
    const staffResetButton = target.closest<HTMLButtonElement>('.staff-reset-btn');
    if (staffResetButton) {
      const staffId = Number(staffResetButton.dataset['staffId'] || 0);
      if (!staffId || !window.confirm('Create a new temporary password for this employee? Their current password and sessions stop working.')) return;
      this.hotelApi.resetStaffPassword(staffId).subscribe({
        next: (r) => this.showSecret('New temporary password', 'Give this to the employee. It is shown only once.', r.data.temporaryPassword),
        error: () => this.notify('Password could not be reset.')
      });
      return;
    }
    const staffDeactivateButton = target.closest<HTMLButtonElement>('.staff-delete-btn');
    if (staffDeactivateButton) {
      const staffId = Number(staffDeactivateButton.dataset['staffId'] || 0);
      if (!staffId) { this.notify('This is sample staff data. It can be managed after the staff list is loaded from the API.'); return; }
      if (!window.confirm('Deactivate this staff account?')) return;
      this.hotelApi.updateStaff(staffId, { employmentStatus: 'Inactive' }).subscribe({ next: () => { this.notify('Staff account deactivated.'); this.loadAdminStaff(); }, error: () => this.notify('Staff account could not be deactivated.') });
      return;
    }
    const staffEditButton = target.closest<HTMLButtonElement>('.staff-edit-btn');
    if (staffEditButton) {
      const staffId = Number(staffEditButton.dataset['staffId'] || 0);
      if (!staffId) { this.notify('This is sample staff data. Load staff records from the API before editing.'); return; }
      const form = document.querySelector<HTMLFormElement>('.staff-add-form'); if (!form) return;
      this.hotelApi.getStaff().subscribe({
        next: (response) => {
          const staff = response.data.find(item => item.staffId === staffId); if (!staff) { this.notify('Staff record was not found.'); return; }
          const department = departmentForRole(staff.role); const position = staff.position ?? ''; form.dataset['staffId'] = String(staff.staffId);
          const set = (selector: string, value: string) => { const field = form.querySelector<HTMLInputElement | HTMLSelectElement>(selector); if (field) field.value = value; };
          set('#staff-full-name', staff.fullName); set('#staff-email-address', staff.email); set('#staff-phone-number', staff.phone); set('#staff-department', department); set('#staff-position', position || ''); set('#staff-employment-status', staff.employmentStatus);
          const heading = document.querySelector<HTMLElement>('.staff-form-heading h2'); if (heading) heading.textContent = 'Edit Employee';
          const submit = form.querySelector<HTMLButtonElement>('.staff-submit-btn'); if (submit) submit.textContent = 'UPDATE EMPLOYEE';
          form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
        error: () => this.notify('Staff details could not be loaded from the server.')
      });
      return;
    }

    const staffServiceAction = target.closest<HTMLButtonElement>('.staff-service-action-btn[data-request-id]');
    if (staffServiceAction) {
      const requestId = Number(staffServiceAction.dataset['requestId'] || 0);
      const currentStatus = staffServiceAction.dataset['status'] || 'Pending';
      const statusOptions: RequestStatus[] = ['Pending', 'Assigned', 'InProgress', 'Completed'];
      const selectedStatus = window.prompt(`Update your assigned request (${statusOptions.join(', ')}):`, currentStatus);
      if (!selectedStatus || !statusOptions.includes(selectedStatus as RequestStatus) || !Number.isInteger(requestId) || requestId <= 0) { this.notify('No valid service-request update was submitted.'); return; }
      this.hotelApi.updateServiceRequest(requestId, { status: selectedStatus as RequestStatus }).subscribe({
        next: () => { this.notify('Your assigned service request was updated.'); this.loadAssignedServiceRequests(); },
        error: () => this.notify('The request could not be updated. The server may require that it is assigned to your account.')
      });
      return;
    }

    const serviceAction = target.closest<HTMLButtonElement>('.service-action-btn[data-request-id]');
    if (serviceAction) {
      const requestId = Number(serviceAction.dataset['requestId']);
      const row = serviceAction.closest('tr');
      const currentStatusText = row?.cells[6]?.textContent?.trim() || 'Pending';
      const currentStatus = currentStatusText === 'In Progress' ? 'InProgress' : currentStatusText;
      const statusOptions: RequestStatus[] = ['Pending', 'Assigned', 'InProgress', 'Completed', 'Cancelled'];
      const selectedStatus = window.prompt(`Set service request status (${statusOptions.join(', ')}):`, currentStatus);
      if (!selectedStatus || !statusOptions.includes(selectedStatus as RequestStatus)) { this.notify('No valid service-request status was selected.'); return; }
      const existingStaffMatch = row?.cells[5]?.textContent?.match(/Staff #([0-9]+)/);
      const existingStaffId = existingStaffMatch ? Number(existingStaffMatch[1]) : null;
      this.hotelApi.getStaff().subscribe({
        next: staffResponse => {
          const activeStaff = staffResponse.data.filter(staff => staff.employmentStatus.toLowerCase() === 'active');
          const staffList = activeStaff.map(staff => `${staff.staffId}: ${staff.fullName} (${staff.role})`).join('\n');
          const staffInput = window.prompt(`Enter an active staff ID, or 0 to unassign:\n${staffList}`, existingStaffId ? String(existingStaffId) : '');
          if (staffInput === null) return;
          const assignedStaffId = staffInput.trim() === '' ? existingStaffId : Number(staffInput);
          if (assignedStaffId !== null && assignedStaffId !== 0 && (!Number.isInteger(assignedStaffId) || !activeStaff.some(staff => staff.staffId === assignedStaffId))) { this.notify('Choose an active staff ID from the server list.'); return; }
          this.hotelApi.updateServiceRequest(requestId, { status: selectedStatus as RequestStatus, assignedStaffId: assignedStaffId === 0 ? null : assignedStaffId }).subscribe({
            next: () => { this.notify('Service request updated on the hotel server.'); this.loadAdminServiceRequests(); },
            error: () => this.notify('Service request update failed. Check staff permissions and API connection.')
          });
        },
        error: () => this.notify('Active staff list could not be loaded. The service request was not changed.')
      });
      return;
    }

    const maintenanceAction = target.closest<HTMLButtonElement>('.maintenance-action-btn[data-issue-id]');
    if (maintenanceAction) {
      const issueId = Number(maintenanceAction.dataset['issueId']);
      const statusOptions: IssueStatus[] = ['Open', 'Assigned', 'InProgress', 'Resolved', 'Closed'];
      const selectedStatus = window.prompt(`Set issue status (${statusOptions.join(', ')}):`, maintenanceAction.dataset['status'] || 'Open');
      if (!selectedStatus || !statusOptions.includes(selectedStatus as IssueStatus)) { this.notify('No valid maintenance status was selected.'); return; }
      const priority = window.prompt('Priority (Low, Medium, High):', maintenanceAction.dataset['priority'] || 'Medium')?.trim() ?? '';
      if (!['Low', 'Medium', 'High'].includes(priority)) { this.notify('Select Low, Medium, or High priority.'); return; }
      const existingAssignedId = Number(maintenanceAction.dataset['assignedStaffId'] || 0) || null;
      this.hotelApi.getStaff().subscribe({
        next: staffResponse => {
          const maintenanceStaff = staffResponse.data.filter(staff => staff.employmentStatus.toLowerCase() === 'active' && /maintenance|engineering|technician/i.test(staff.role));
          const staffList = maintenanceStaff.map(staff => `${staff.staffId}: ${staff.fullName} (${staff.role})`).join('\n');
          const staffInput = window.prompt(`Enter an active maintenance staff ID, or 0 to unassign:\n${staffList}`, existingAssignedId ? String(existingAssignedId) : '');
          if (staffInput === null) return;
          const assignedStaffId = staffInput.trim() === '' ? existingAssignedId : Number(staffInput);
          if (assignedStaffId !== null && assignedStaffId !== 0 && (!Number.isInteger(assignedStaffId) || !maintenanceStaff.some(staff => staff.staffId === assignedStaffId))) { this.notify('Choose an active maintenance staff ID from the server list.'); return; }
          this.hotelApi.updateMaintenanceIssue(issueId, { status: selectedStatus as IssueStatus, priority, assignedStaffId: assignedStaffId === 0 ? null : assignedStaffId }).subscribe({
            next: () => { this.notify('Maintenance issue updated on the hotel server.'); this.loadAdminMaintenanceIssues(); },
            error: () => this.notify('Maintenance update failed. Check staff permissions and API connection.')
          });
        },
        error: () => this.notify('Maintenance staff list could not be loaded. The issue was not changed.')
      });
      return;
    }

    const policyResetButton = target.closest<HTMLButtonElement>('.policy-reset-btn');
    if (policyResetButton) {
      const form = policyResetButton.closest<HTMLFormElement>('.policy-form');
      if (form) {
        delete form.dataset['policyId'];
        const heading = document.querySelector<HTMLElement>('.policy-form-section h2');
        if (heading) heading.textContent = 'Add New Policy';
        const submit = form.querySelector<HTMLButtonElement>('.policy-save-btn');
        if (submit) submit.textContent = 'SAVE POLICY';
      }
      return;
    }

    const policyEditButton = target.closest<HTMLButtonElement>('.policy-edit-btn');
    if (policyEditButton) {
      const policyId = Number(policyEditButton.dataset['policyId'] || 0);
      const card = policyEditButton.closest<HTMLElement>('.policy-card');
      const form = document.querySelector<HTMLFormElement>('.policy-form');
      if (!form || !card || policyId <= 0) { this.notify('This is sample policy content. Load policies from the admin API before editing it.'); return; }
      const title = card.querySelector('h3')?.textContent?.trim() ?? '';
      const category = card.querySelector('.policy-category')?.textContent?.trim() ?? '';
      const description = card.querySelector('p')?.textContent?.trim() ?? '';
      const titleInput = form.querySelector<HTMLInputElement>('#policy-title');
      const categoryInput = form.querySelector<HTMLSelectElement>('#policy-category');
      const descriptionInput = form.querySelector<HTMLTextAreaElement>('#policy-description');
      const statusInput = form.querySelector<HTMLSelectElement>('#policy-status');
      if (titleInput) titleInput.value = title;
      if (categoryInput) categoryInput.value = category;
      if (descriptionInput) descriptionInput.value = description;
      if (statusInput) statusInput.value = card.querySelector('.policy-inactive') ? 'Inactive' : 'Active';
      form.dataset['policyId'] = String(policyId);
      const heading = document.querySelector<HTMLElement>('.policy-form-section h2');
      if (heading) heading.textContent = 'Edit Policy';
      const submit = form.querySelector<HTMLButtonElement>('.policy-save-btn');
      if (submit) submit.textContent = 'UPDATE POLICY';
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const filterButton = target.closest<HTMLButtonElement>('.history-filter-btn');
    if (filterButton) {
      document.querySelectorAll('.history-filter-btn').forEach((item) => item.classList.remove('active'));
      filterButton.classList.add('active');
      this.renderBookingHistory(filterButton.textContent?.trim() || 'All Bookings');
      return;
    }
    const adminBookingLink = target.closest<HTMLAnchorElement>('.booking-view-btn[data-booking-reference]');
    if (adminBookingLink) {
      const reference = adminBookingLink.dataset['bookingReference'];
      if (reference) this.bookingStore.setSelectedReference(reference);
    }
    const detailsLink = target.closest<HTMLAnchorElement>('.history-view-btn');
    if (detailsLink) {
      const reference = detailsLink.dataset['bookingReference'];
      if (reference) this.bookingStore.setSelectedReference(reference);
    }
  }


  private loadPublicRoomTypes(): void {
    const roomCards = Array.from(document.querySelectorAll<HTMLElement>('.rooms-list-card'));
    const detailSection = document.querySelector<HTMLElement>('.room-details-sidebar');
    if (!roomCards.length && !detailSection) return;
    this.hotelApi.getRoomTypes().subscribe({
      next: response => {
        const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');
        const findType = (title: string) => {
          const key = normalize(title);
          return response.data.find(type => {
            const candidate = normalize(type.typeName);
            return candidate === key || key.includes(candidate) || candidate.includes(key);
          });
        };
        roomCards.forEach(card => {
          const title = card.querySelector('h3')?.textContent?.trim() || '';
          const type = findType(title);
          if (!type) return;
          const capacity = card.querySelector('.room-specs span:nth-child(2)');
          if (capacity) capacity.textContent = `${type.capacity} Guests`;
          const price = card.querySelector('.room-card-footer strong');
          if (price) price.textContent = `${type.currency ? `${type.currency} ` : ''}${type.basePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        });
        if (detailSection) {
          const path = this.router.url.split('?')[0];
          const requestedName = path === '/executive-details' ? 'Executive' : (path === '/presidential-details' ? 'Presidential' : 'Deluxe');
          const type = findType(requestedName);
          if (type) {
            const priceHeading = detailSection.querySelector('h2');
            const amountNode = priceHeading?.firstChild;
            if (amountNode) amountNode.textContent = `${type.currency ? `${type.currency} ` : ''}${type.basePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} `;
            const guestItem = Array.from(detailSection.querySelectorAll<HTMLElement>('.room-info-item')).find(item => item.querySelector('span')?.textContent?.trim().toLowerCase() === 'guests');
            const guestValue = guestItem?.querySelector('strong');
            if (guestValue) guestValue.textContent = `${type.capacity} Persons`;
          }
        }
        const count = document.querySelector<HTMLElement>('.rooms-listing-heading .rooms-count');
        if (count) count.textContent = `${response.data.length} ROOM TYPES`;
      },
      error: () => {
        roomCards.forEach(card => {
          const price = card.querySelector('.room-card-footer strong'); if (price) price.textContent = 'Unavailable';
          const capacity = card.querySelector('.room-specs span:nth-child(2)'); if (capacity) capacity.textContent = '— Guests';
        });
        if (detailSection) {
          const priceHeading = detailSection.querySelector('h2'); if (priceHeading?.firstChild) priceHeading.firstChild.textContent = 'Price unavailable ';
          const guestValue = Array.from(detailSection.querySelectorAll<HTMLElement>('.room-info-item')).find(item => item.querySelector('span')?.textContent?.trim().toLowerCase() === 'guests')?.querySelector('strong');
          if (guestValue) guestValue.textContent = '—';
        }
      }
    });
  }

  private loadAdminDashboardStats(): void {
    const cards = document.querySelectorAll<HTMLElement>('.admin-stats-grid .admin-stat-card h3');
    if (!cards.length) return;
    const set = (index: number, value: string) => { if (cards[index]) cards[index].textContent = value; };
    set(5, '—');
    const today = this.toIsoDate(new Date());
    const monthStart = `${today.slice(0, 7)}-01`;
    this.hotelApi.getAdminReport({ from: monthStart, to: today, reportType: 'revenue' }).subscribe({
      next: response => {
        const total = response.data.summary?.totalRevenue;
        const currency = response.data.summary?.currency || '';
        set(5, typeof total === 'number' && Number.isFinite(total) ? `${currency ? `${currency} ` : ''}${total.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : 'See Reports');
        const reportMetric = document.querySelector<HTMLElement>('.admin-reports-grid .admin-report-item:nth-child(3) h3');
        const reportBar = document.querySelector<HTMLElement>('.admin-reports-grid .admin-report-item:nth-child(3) .admin-progress > div');
        const taskRate = response.data.summary?.taskCompletionRate;
        if (typeof taskRate === 'number' && reportMetric) { reportMetric.textContent = `${taskRate.toFixed(1)}%`; if (reportBar) reportBar.style.width = `${Math.max(0, Math.min(100, taskRate))}%`; }
      },
      error: () => {
        set(5, 'Unavailable');
        const taskMetric = document.querySelector<HTMLElement>('.admin-reports-grid .admin-report-item:nth-child(3) h3');
        if (taskMetric) taskMetric.textContent = 'Unavailable';
      }
    });
  }

  private loadAdminInvoices(): void {
    const tbody = document.querySelector<HTMLTableSectionElement>('.invoice-table tbody');
    if (!tbody) return;
    const stats = document.querySelectorAll<HTMLElement>('.invoice-stats .invoice-stat h2');
    this.hotelApi.getAdminInvoices().subscribe({
      next: response => {
        tbody.replaceChildren();
        const invoices = response.data;
        const latestPayment = (invoice: Invoice) => [...(invoice.booking?.payments ?? [])].sort((a, b) => Date.parse(b.paymentDate) - Date.parse(a.paymentDate))[0];
        const paidCount = invoices.filter(invoice => latestPayment(invoice)?.status === 'Paid').length;
        const pendingCount = invoices.filter(invoice => latestPayment(invoice)?.status === 'Pending').length;
        const currencies = [...new Set(invoices.map(invoice => invoice.currency).filter((value): value is string => Boolean(value)))];
        const revenue = invoices.reduce((sum, invoice) => sum + (latestPayment(invoice)?.status === 'Paid' ? invoice.totalAmount : 0), 0);
        const revenueText = currencies.length > 1 ? 'See Reports' : `${currencies[0] ? `${currencies[0]} ` : ''}${revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        [invoices.length, paidCount, pendingCount, revenueText].forEach((value, index) => { if (stats[index]) stats[index].textContent = String(value); });
        if (!invoices.length) this.renderTableMessage(tbody, 9, 'No invoices have been issued yet.');
        invoices.forEach(invoice => {
          const payment = latestPayment(invoice); const booking = invoice.booking;
          const row = document.createElement('tr'); const statusText = payment?.status || 'Not provided';
          const values = [`#INV-${invoice.invoiceId}`, booking?.bookingReference ? `#${booking.bookingReference}` : `Booking #${invoice.bookingId}`, booking?.guest?.fullName || `Guest #${booking?.guestId ?? '—'}`, new Date(invoice.issuedAt).toLocaleDateString(), '—', `${invoice.currency ? `${invoice.currency} ` : ''}${invoice.totalAmount.toFixed(2)}`, payment?.method || 'Not provided'];
          values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
          const statusCell = document.createElement('td'); const status = document.createElement('span'); status.className = `invoice-status ${statusText.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; status.textContent = statusText; statusCell.appendChild(status); row.appendChild(statusCell);
          const actionCell = document.createElement('td'); const view = document.createElement('button'); view.type = 'button'; view.className = 'invoice-view-btn'; view.textContent = 'View'; if (booking?.bookingReference) view.dataset['bookingReference'] = booking.bookingReference; else view.disabled = true; actionCell.appendChild(view); row.appendChild(actionCell); tbody.appendChild(row);
        });
      },
      error: () => {
        stats.forEach(node => node.textContent = 'Unavailable');
        this.renderTableMessage(tbody, 9, 'Live invoice records could not be loaded. Check the hotel API connection.');
      }
    });
  }

  private loadInvoiceByReference(reference: string): void {
    this.hotelApi.getBookingByReference(reference).subscribe({
      next: bookingResponse => {
        const booking = bookingResponse.data;
        this.hotelApi.getInvoice(booking.bookingId).subscribe({
          next: invoiceResponse => {
            const invoice = invoiceResponse.data;
            const setText = (selector: string, value: string) => { const element = document.querySelector<HTMLElement>(selector); if (element) element.textContent = value; };
            setText('.invoice-paper-number h3', `#${invoice.invoiceId}`); setText('.invoice-paper-number p', new Date(invoice.issuedAt).toLocaleDateString());
            const parties = document.querySelectorAll<HTMLElement>('.invoice-parties > div');
            if (parties[0]) { const name = parties[0].querySelector('h3'); if (name) name.textContent = booking.guest?.fullName || `Guest #${booking.guestId}`; const lines = parties[0].querySelectorAll('p'); if (lines[0]) lines[0].textContent = `Booking Reference: #${booking.bookingReference}`; if (lines[1]) lines[1].textContent = `Room Number: ${booking.room?.roomNumber || booking.roomId}`; }
            const itemBody = document.querySelector<HTMLTableSectionElement>('.invoice-items tbody');
            if (itemBody) { itemBody.replaceChildren(); const row = document.createElement('tr'); ['Invoice subtotal', '—', 'Itemized charges are not defined in the ERD invoice entity', `${invoice.currency ? `${invoice.currency} ` : ''}${invoice.subtotal.toFixed(2)}`].forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); }); itemBody.appendChild(row); }
            const totals = document.querySelectorAll<HTMLElement>('.invoice-totals > div strong');
            const values = [`${invoice.currency ? `${invoice.currency} ` : ''}${invoice.subtotal.toFixed(2)}`, 'Not provided by invoice API', `${invoice.currency ? `${invoice.currency} ` : ''}${invoice.taxAmount.toFixed(2)}`, `${invoice.currency ? `${invoice.currency} ` : ''}${invoice.totalAmount.toFixed(2)}`, 'Not provided by invoice API', 'Not provided by invoice API'];
            totals.forEach((field, index) => { if (values[index] !== undefined) field.textContent = values[index]; });
            setText('.invoice-payment-note strong', 'Invoice loaded from hotel server');
            const payment = [...(booking.payments ?? [])].sort((a, b) => Date.parse(b.paymentDate) - Date.parse(a.paymentDate))[0];
            setText('.invoice-payment-note p', payment ? `Latest payment status: ${payment.status} (${payment.method}).` : 'No payment record was returned with this booking.');
            const tableBody = document.querySelector<HTMLTableSectionElement>('.invoice-table tbody');
            if (tableBody && !Array.from(tableBody.rows).some(row => row.cells[0]?.textContent?.includes(`#INV-${invoice.invoiceId}`))) {
              const row = document.createElement('tr'); const cells = [`#INV-${invoice.invoiceId}`, `#${booking.bookingReference}`, booking.guest?.fullName || `Guest #${booking.guestId}`, new Date(invoice.issuedAt).toLocaleDateString(), '—', `${invoice.currency ? `${invoice.currency} ` : ''}${invoice.totalAmount.toFixed(2)}`, payment?.method || 'Not provided', payment?.status || 'Not provided', 'Loaded'];
              cells.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); }); tableBody.appendChild(row);
            }
            document.getElementById('invoice-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          },
          error: () => this.notify('No invoice was found for this booking. An invoice is generated after successful checkout.')
        });
      },
      error: () => this.notify('Booking not found. Check the booking reference and try again.')
    });
  }

  private renderTableMessage(tbody: HTMLTableSectionElement, colSpan: number, message: string): void {
    tbody.replaceChildren();
    const row = document.createElement('tr'); const cell = document.createElement('td');
    cell.colSpan = colSpan; cell.textContent = message; row.appendChild(cell); tbody.appendChild(row);
  }

  private loadAdminRooms(): void {
    const managementBody = document.querySelector<HTMLTableSectionElement>('.room-management-table tbody');
    const overviewBody = document.querySelector<HTMLTableSectionElement>('#rooms .admin-room-overview-table tbody');
    if (!managementBody && !overviewBody) return;
    this.hotelApi.getAdminRooms().subscribe({
      next: response => {
        const count = document.querySelector<HTMLElement>('#rooms .admin-count');
        if (count) count.textContent = `${response.data.length} ROOMS`;
        const adminStats = document.querySelectorAll<HTMLElement>('.admin-stats-grid .admin-stat-card h3');
        if (adminStats[0]) adminStats[0].textContent = String(response.data.length);
        if (adminStats[2]) adminStats[2].textContent = String(response.data.filter(room => room.status === 'Available').length);
        const reportMetrics = document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-report-item h3');
        const reportBars = document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-progress > div');
        const totalRooms = response.data.length;
        const occupancyRate = totalRooms ? response.data.filter(room => room.status === 'Occupied').length / totalRooms * 100 : 0;
        const availabilityRate = totalRooms ? response.data.filter(room => room.status === 'Available').length / totalRooms * 100 : 0;
        if (reportMetrics[0]) reportMetrics[0].textContent = `${occupancyRate.toFixed(1)}%`;
        if (reportBars[0]) reportBars[0].style.width = `${occupancyRate}%`;
        if (reportMetrics[1]) reportMetrics[1].textContent = `${availabilityRate.toFixed(1)}%`;
        if (reportBars[1]) reportBars[1].style.width = `${availabilityRate}%`;
        const cleaningRoomSelect = document.querySelector<HTMLSelectElement>('#cleaning-room-id');
        if (cleaningRoomSelect) {
          cleaningRoomSelect.replaceChildren(new Option('Select room', ''));
          response.data.forEach(room => cleaningRoomSelect.add(new Option(`Room ${room.roomNumber} — ${room.status}`, String(room.roomId))));
        }
        if (managementBody) {
          managementBody.replaceChildren();
          if (!response.data.length) this.renderTableMessage(managementBody, 7, 'No rooms are registered.');
          response.data.forEach(room => {
            const row = document.createElement('tr');
            const values = [`#${room.roomNumber}`, room.roomType?.typeName || `Type #${room.roomTypeId}`, String(room.floor), room.roomType ? `${room.roomType.capacity} Guests` : 'Not provided', room.roomType ? `${room.roomType.currency ? `${room.roomType.currency} ` : ''}${room.roomType.basePrice.toFixed(2)}` : 'Not provided'];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const status = document.createElement('span'); status.className = `room-admin-status ${room.status.toLowerCase()}`; status.textContent = room.status; statusCell.appendChild(status); row.appendChild(statusCell);
            const actions = document.createElement('td'); const edit = document.createElement('a'); edit.className = 'room-edit-btn'; edit.href = '#add-room'; edit.textContent = 'Edit'; edit.dataset['roomId'] = String(room.roomId); const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'room-delete-btn'; remove.textContent = 'Deactivate'; remove.dataset['roomId'] = String(room.roomId); actions.append(edit, remove); row.appendChild(actions); managementBody.appendChild(row);
          });
        }
        if (overviewBody) {
          overviewBody.replaceChildren();
          if (!response.data.length) this.renderTableMessage(overviewBody, 5, 'No rooms are registered.');
          response.data.slice(0, 6).forEach(room => {
            const row = document.createElement('tr');
            const values = [`#${room.roomNumber}`, room.roomType?.typeName || `Type #${room.roomTypeId}`, String(room.floor), room.roomType ? `${room.roomType.currency ? `${room.roomType.currency} ` : ''}${room.roomType.basePrice.toFixed(2)}` : '—'];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const tag = document.createElement('span'); tag.className = `admin-status ${room.status.toLowerCase()}`; tag.textContent = room.status; statusCell.appendChild(tag); row.appendChild(statusCell); overviewBody.appendChild(row);
          });
        }
      },
      error: () => {
        if (managementBody) this.renderTableMessage(managementBody, 7, 'Live room data could not be loaded. Check the hotel API connection.');
        if (overviewBody) this.renderTableMessage(overviewBody, 5, 'Live room data could not be loaded.');
        const adminStats = document.querySelectorAll<HTMLElement>('.admin-stats-grid .admin-stat-card h3');
        if (adminStats[0]) adminStats[0].textContent = 'Unavailable';
        if (adminStats[2]) adminStats[2].textContent = 'Unavailable';
        document.querySelectorAll<HTMLElement>('.admin-reports-grid .admin-report-item h3').forEach(node => node.textContent = 'Unavailable');
        const cleaningRoomSelect = document.querySelector<HTMLSelectElement>('#cleaning-room-id');
        if (cleaningRoomSelect) cleaningRoomSelect.replaceChildren(new Option('Rooms unavailable — connect the hotel API', ''));
      }
    });
    const selects = ['#new-room-type', '#price-room-type'].map(selector => document.querySelector<HTMLSelectElement>(selector)).filter((item): item is HTMLSelectElement => item !== null);
    if (selects.length) this.hotelApi.getRoomTypes().subscribe({
      next: response => {
        selects.forEach(select => {
          select.replaceChildren(new Option('Select Room Type', ''));
          response.data.forEach(type => { const option = new Option(`${type.typeName} — ${type.capacity} guests — ${type.currency ? `${type.currency} ` : ''}${type.basePrice.toFixed(2)} per night`, String(type.roomTypeId)); option.dataset['capacity'] = String(type.capacity); option.dataset['basePrice'] = String(type.basePrice); select.add(option); });
        });
        const newRoomType = document.querySelector<HTMLSelectElement>('#new-room-type'); if (newRoomType) this.updateRoomTypeFields(newRoomType);
      },
      error: () => selects.forEach(select => select.replaceChildren(new Option('Room types unavailable — connect the hotel API', '')))
    });
  }

  private loadAdminStaff(): void {
    const managementBody = document.querySelector<HTMLTableSectionElement>('.staff-management-table tbody');
    const overviewBody = document.querySelector<HTMLTableSectionElement>('#staff .admin-staff-overview-table tbody');
    if (!managementBody && !overviewBody) return;
    this.hotelApi.getStaff().subscribe({
      next: response => {
        const activeCount = response.data.filter(staff => staff.employmentStatus.toLowerCase() === 'active').length;
        const count = document.querySelector<HTMLElement>('#staff .admin-count'); if (count) count.textContent = `${activeCount} ACTIVE EMPLOYEES`;
        const staffStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(4) h3');
        if (staffStat) staffStat.textContent = String(activeCount);
        const cleaningStaffSelect = document.querySelector<HTMLSelectElement>('#cleaning-staff-id');
        if (cleaningStaffSelect) {
          cleaningStaffSelect.replaceChildren(new Option('Select housekeeping staff', ''));
          const housekeepingStaff = response.data.filter(staff => staff.employmentStatus.toLowerCase() === 'active' && /housekeep|cleaning|room attendant/i.test(staff.role));
          housekeepingStaff.forEach(staff => cleaningStaffSelect.add(new Option(`${staff.fullName} — ${staff.role}`, String(staff.staffId))));
          if (!housekeepingStaff.length) cleaningStaffSelect.add(new Option('No active housekeeping staff found', ''));
        }
        if (managementBody) {
          managementBody.replaceChildren();
          if (!response.data.length) this.renderTableMessage(managementBody, 7, 'No staff records found.');
          response.data.forEach(staff => {
            const department = departmentForRole(staff.role); const position = staff.position; const row = document.createElement('tr');
            [staff.fullName, staff.email, department || staff.role, position || '—', 'Not tracked in ERD'].forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const status = document.createElement('span'); status.className = `staff-status ${staff.employmentStatus.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; status.textContent = staff.employmentStatus; statusCell.appendChild(status); row.appendChild(statusCell);
            const actions = document.createElement('td'); const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'staff-edit-btn'; edit.textContent = 'Edit'; edit.dataset['staffId'] = String(staff.staffId); const deactivate = document.createElement('button'); deactivate.type = 'button'; deactivate.className = 'staff-delete-btn'; deactivate.textContent = 'Deactivate'; deactivate.dataset['staffId'] = String(staff.staffId); const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'staff-reset-btn'; reset.textContent = 'Reset password'; reset.dataset['staffId'] = String(staff.staffId); actions.append(edit, reset, deactivate); row.appendChild(actions); managementBody.appendChild(row);
          });
        }
        if (overviewBody) {
          overviewBody.replaceChildren();
          if (!response.data.length) this.renderTableMessage(overviewBody, 6, 'No staff records found.');
          response.data.slice(0, 5).forEach(staff => {
            const department = departmentForRole(staff.role); const position = staff.position; const row = document.createElement('tr');
            [`#ST-${staff.staffId}`, staff.fullName, department || staff.role, position || '—', '—'].forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const tag = document.createElement('span'); tag.className = `admin-status ${staff.employmentStatus.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; tag.textContent = staff.employmentStatus; statusCell.appendChild(tag); row.appendChild(statusCell); overviewBody.appendChild(row);
          });
        }
      },
      error: () => {
        if (managementBody) this.renderTableMessage(managementBody, 7, 'Live staff data could not be loaded. Check the hotel API connection.');
        if (overviewBody) this.renderTableMessage(overviewBody, 6, 'Live staff data could not be loaded.');
        const staffStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(4) h3');
        if (staffStat) staffStat.textContent = 'Unavailable';
        const cleaningStaffSelect = document.querySelector<HTMLSelectElement>('#cleaning-staff-id');
        if (cleaningStaffSelect) cleaningStaffSelect.replaceChildren(new Option('Staff unavailable — connect the hotel API', ''));
      }
    });
  }

  private updateRoomTypeFields(select: HTMLSelectElement): void {
    const option = select.selectedOptions[0];
    const capacity = document.querySelector<HTMLInputElement>('#new-room-capacity');
    const price = document.querySelector<HTMLInputElement>('#new-room-price');
    if (capacity) capacity.value = option?.dataset['capacity'] || '';
    if (price) price.value = option?.dataset['basePrice'] || '';
  }

  private updateRoomTypePriceField(select: HTMLSelectElement): void {
    const option = select.selectedOptions[0];
    const price = document.querySelector<HTMLInputElement>('#room-type-base-price');
    if (price) price.value = option?.dataset['basePrice'] || '';
  }

  private loadAdminPolicies(): void {
    const grid = document.querySelector<HTMLElement>('.policy-grid');
    if (!grid) return;
    this.hotelApi.getAdminPolicies().subscribe({
      next: (response) => {
        grid.replaceChildren();
        if (!response.data.length) { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'No hotel policies have been added yet.'; grid.appendChild(empty); }
        response.data.forEach((policy) => {
          const card = document.createElement('article'); card.className = 'policy-card';
          const top = document.createElement('div'); top.className = 'policy-card-top';
          const category = document.createElement('span'); category.className = 'policy-category'; category.textContent = policy.policyType;
          const active = document.createElement('span'); active.className = policy.isActive ? 'policy-active' : 'policy-inactive'; active.textContent = policy.isActive ? 'Active' : 'Inactive';
          top.append(category, active);
          const heading = document.createElement('h3'); heading.textContent = policy.policyText.split('\n')[0] || policy.policyType;
          const description = document.createElement('p'); description.textContent = policy.policyText.split('\n').slice(1).join(' ').trim() || policy.policyText;
          const footer = document.createElement('div'); footer.className = 'policy-card-footer';
          const updated = document.createElement('span'); updated.textContent = 'Loaded from hotel API';
          const edit = document.createElement('button'); edit.className = 'policy-edit-btn'; edit.type = 'button'; edit.textContent = 'EDIT POLICY'; edit.dataset['policyId'] = String(policy.policyId);
          footer.append(updated, edit); card.append(top, heading, description, footer); grid.appendChild(card);
        });
      },
      error: () => { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Live hotel policies are unavailable. Check the hotel API connection.'; grid.replaceChildren(empty); }
    });
  }

  private loadNationalityOptions(): void {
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

  private loadAdminBookingRoomTypes(): void {
    const select = document.querySelector<HTMLSelectElement>('.booking-add-form #new-room-type');
    if (!select) return;
    this.hotelApi.getRoomTypes().subscribe({
      next: (response) => {
        select.replaceChildren(new Option('Select Room Type', ''));
        response.data.forEach(type => select.add(new Option(`${type.typeName} — ${type.capacity} guests — ${type.currency ? `${type.currency} ` : ''}${type.basePrice.toFixed(2)} per night`, String(type.roomTypeId))));
      },
      error: () => { select.replaceChildren(new Option('Room types unavailable — connect the hotel API', '')); }
    });
  }

  private loadBookingRoomTypes(): void {
    const select = document.querySelector<HTMLSelectElement>('.booking-form #room-type');
    if (!select) return;
    this.hotelApi.getRoomTypes().subscribe({
      next: (response) => {
        select.replaceChildren(new Option('Select room type', ''));
        response.data.forEach(roomType => {
          const option = new Option(`${roomType.typeName} — ${roomType.capacity} guests — ${roomType.basePrice.toFixed(2)} per night`, String(roomType.roomTypeId));
          option.dataset['basePrice'] = String(roomType.basePrice); select.add(option);
        });
      },
      error: () => {
        select.replaceChildren(new Option('Room types unavailable — connect the hotel API', ''));
        select.disabled = true;
      }
    });
  }

  private populateBookingSearchFromQuery(): void {
    const form = document.querySelector<HTMLFormElement>('.booking-form');
    if (!form || !form.querySelector('#guest-name')) return;
    const query = this.router.parseUrl(this.router.url).queryParams;
    const checkInDate = typeof query['checkInDate'] === 'string' ? query['checkInDate'] : '';
    const checkOutDate = typeof query['checkOutDate'] === 'string' ? query['checkOutDate'] : '';
    const guestsCount = Number(query['guestsCount'] || 0);
    const checkIn = form.querySelector<HTMLInputElement>('#check-in');
    const checkOut = form.querySelector<HTMLInputElement>('#check-out');
    const guests = form.querySelector<HTMLSelectElement>('#guests');
    if (checkIn && /^\d{4}-\d{2}-\d{2}$/.test(checkInDate)) checkIn.value = checkInDate;
    if (checkOut && /^\d{4}-\d{2}-\d{2}$/.test(checkOutDate)) checkOut.value = checkOutDate;
    if (guests && Number.isInteger(guestsCount) && guestsCount >= 1 && guestsCount <= 10) guests.value = String(guestsCount);
    this.validateDateFields();
  }

  private validateDateFields(): void {
    const pairs = [['checkin', 'checkout'], ['check-in', 'check-out'], ['new-checkin', 'new-checkout']];
    const today = this.toIsoDate(new Date());
    for (const [inId, outId] of pairs) {
      const checkIn = document.getElementById(inId) as HTMLInputElement | null;
      const checkOut = document.getElementById(outId) as HTMLInputElement | null;
      if (!checkIn || !checkOut) continue;
      const futureOnly = checkIn.form?.hasAttribute('data-future-dates') ?? false;
      if (futureOnly) checkIn.min = today;
      checkOut.min = checkIn.value ? this.nextIsoDate(checkIn.value) : (futureOnly ? this.nextIsoDate(today) : '');
      checkOut.setCustomValidity(checkIn.value && checkOut.value && checkOut.value <= checkIn.value ? 'Check-out date must be after the check-in date.' : '');
    }
  }

  private toIsoDate(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  private nextIsoDate(value: string): string {
    const [year, month, day] = value.split('-').map(Number);
    return this.toIsoDate(new Date(year, month - 1, day + 1));
  }

  private validatePasswordConfirmation(): void {
    this.checkPasswordConfirmation();
  }

  private checkPasswordConfirmation(): void {
    const password = document.getElementById('registerPassword') as HTMLInputElement | null;
    const confirm = document.getElementById('confirmPassword') as HTMLInputElement | null;
    if (password && confirm) confirm.setCustomValidity(confirm.value && confirm.value !== password.value ? 'Passwords do not match.' : '');
  }

  private applyTableFilters(): void {
    document.querySelectorAll<HTMLInputElement>('input[type="search"]').forEach((search) => {
      let box: HTMLElement | null = search.parentElement;
      while (box && box !== document.body && !box.querySelector('select')) box = box.parentElement;
      if (!box || box === document.body) return;
      const scope = box.closest('section') ?? document;
      const table = scope.querySelector('table');
      if (!table) return;
      const selects = Array.from(box.querySelectorAll('select'));
      const rows = Array.from(table.querySelectorAll('tbody tr'));
      let empty = table.parentElement?.nextElementSibling as HTMLElement | null;
      if (!empty || !empty.classList.contains('no-results')) {
        empty = document.createElement('p');
        empty.className = 'no-results';
        empty.textContent = 'No matching results found.';
        table.parentElement?.insertAdjacentElement('afterend', empty);
      }
      const query = search.value.trim().toLowerCase();
      let shown = 0;
      rows.forEach((row) => {
        const cells = Array.from(row.children).map((cell) => cell.textContent?.replace(/\s+/g, ' ').trim().toLowerCase() ?? '');
        const matches = (!query || cells.join(' ').includes(query)) && selects.every((select) => !select.value.trim() || cells.includes(select.value.trim().toLowerCase()));
        (row as HTMLElement).style.display = matches ? '' : 'none';
        if (matches) shown++;
      });
      empty.hidden = shown !== 0;
    });
  }

  private restoreAdminBookingDemoRows(): void {
    try {
      const bookingBody = document.querySelector<HTMLTableSectionElement>('.booking-management-table tbody');
      if (bookingBody) this.getBookings().forEach(booking => {
        const reference = booking.reference || '';
        if (!reference || Array.from(bookingBody.rows).some(row => row.cells[0]?.textContent?.includes(reference))) return;
        const room = this.roomFor(booking);
        const status = this.getBookingStatus(booking);
        const row = document.createElement('tr');
        const values = [`#${reference}`, String(booking.guestName || booking.fullName || 'Guest'), room.name, 'Not assigned', this.formatBookingDate(booking.checkIn), this.formatBookingDate(booking.checkOut), 'Pending quote'];
        values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
        const statusCell = document.createElement('td'); const tag = document.createElement('span'); tag.className = `booking-status ${status.toLowerCase()}`; tag.textContent = status; statusCell.appendChild(tag); row.appendChild(statusCell);
        const actions = document.createElement('td'); actions.textContent = 'Browser demo record'; row.appendChild(actions);
        bookingBody.appendChild(row);
      });
    } catch { /* Ignore invalid demo cache and keep the static sample data visible. */ }
  }

  private loadGuestServiceRequests(): void {
    const tbody = document.querySelector<HTMLTableSectionElement>('.requests-table tbody');
    if (!tbody) return;
    this.hotelApi.getMyServiceRequests().subscribe({
      next: (response) => {
        tbody.replaceChildren();
        if (!response.data.length) { const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 6; cell.textContent = 'No service requests found.'; row.appendChild(cell); tbody.appendChild(row); }
        response.data.forEach(request => {
          const status = request.status === 'InProgress' ? 'In Progress' : request.status;
          this.appendStatusRow(tbody, [`#${request.requestId}`, request.requestType, `Booking #${request.bookingId}`, new Date(request.requestedAt).toLocaleDateString(), 'As requested'], status, 'request-status');
        });
        const stats = document.querySelectorAll<HTMLElement>('.request-stat-card h3');
        if (stats.length >= 4) {
          const statuses = response.data.map(item => item.status);
          [response.data.length, statuses.filter(x => x === 'Pending').length, statuses.filter(x => x === 'InProgress' || x === 'Assigned').length, statuses.filter(x => x === 'Completed').length].forEach((count, index) => { stats[index].textContent = String(count).padStart(2, '0'); });
        }
      },
      error: () => { this.renderTableMessage(tbody, 6, 'Live service requests could not be loaded.'); document.querySelectorAll<HTMLElement>('.request-stat-card h3').forEach(node => node.textContent = '—'); }
    });
  }

  private loadAdminServiceRequests(): void {
    const managementBody = document.querySelector<HTMLTableSectionElement>('.service-admin-table tbody');
    const overviewBody = document.querySelector<HTMLTableSectionElement>('#services .admin-service-overview-table tbody');
    if (!managementBody && !overviewBody) return;
    this.hotelApi.getAdminServiceRequests().subscribe({
      next: response => {
        const count = document.querySelector<HTMLElement>('#services .admin-count'); if (count) count.textContent = `${response.data.length} REQUESTS`;
        const pendingCount = response.data.filter(request => !['Completed', 'Cancelled'].includes(request.status)).length;
        const serviceStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(5) h3');
        if (serviceStat) serviceStat.textContent = String(pendingCount);
        if (managementBody) {
          managementBody.replaceChildren();
          if (!response.data.length) this.renderTableMessage(managementBody, 8, 'No service requests found.');
          response.data.forEach(request => {
            const row = document.createElement('tr'); const statusText = request.status === 'InProgress' ? 'In Progress' : request.status;
            const assigned = request.assignedStaffId ? `Staff #${request.assignedStaffId}` : 'Unassigned';
            const values = [`#SR-${request.requestId}`, request.guest?.fullName || `Guest #${request.guestId}`, request.room?.roomNumber || '—', request.requestType, assigned, new Date(request.requestedAt).toLocaleDateString()];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const status = document.createElement('span'); status.className = `service-status ${statusText === 'In Progress' ? 'progress' : statusText.toLowerCase()}`; status.textContent = statusText; statusCell.appendChild(status); row.appendChild(statusCell);
            const actionCell = document.createElement('td'); const button = document.createElement('button'); button.type = 'button'; button.className = 'service-action-btn'; button.textContent = 'Update'; button.dataset['requestId'] = String(request.requestId); actionCell.appendChild(button); row.appendChild(actionCell); managementBody.appendChild(row);
          });
        }
        if (overviewBody) {
          overviewBody.replaceChildren();
          if (!response.data.length) this.renderTableMessage(overviewBody, 6, 'No service requests found.');
          response.data.slice(0, 5).forEach(request => {
            const row = document.createElement('tr'); const statusText = request.status === 'InProgress' ? 'In Progress' : request.status;
            const values = [`#SR-${request.requestId}`, request.guest?.fullName || `Guest #${request.guestId}`, request.room?.roomNumber || '—', request.requestType, request.assignedStaffId ? `Staff #${request.assignedStaffId}` : 'Unassigned'];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const tag = document.createElement('span'); tag.className = `admin-status ${statusText === 'In Progress' ? 'confirmed' : statusText.toLowerCase()}`; tag.textContent = statusText; statusCell.appendChild(tag); row.appendChild(statusCell); overviewBody.appendChild(row);
          });
        }
      },
      error: () => {
        if (managementBody) this.renderTableMessage(managementBody, 8, 'Live service requests could not be loaded.');
        if (overviewBody) this.renderTableMessage(overviewBody, 6, 'Live service requests could not be loaded.');
        const serviceStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(5) h3');
        if (serviceStat) serviceStat.textContent = 'Unavailable';
      }
    });
  }

  private populateGuestIdentity(): void {
    const user = this.authSession.currentUser;
    if (!user || !document.querySelector('.dashboard-profile')) return;
    const name = document.querySelector<HTMLElement>('.dashboard-profile h3'); if (name) name.textContent = user.fullName;
    const email = document.querySelector<HTMLElement>('.dashboard-profile p'); if (email) email.textContent = user.email;
    const heading = document.querySelector<HTMLElement>('.dashboard-welcome h2'); if (heading) heading.textContent = `Hello, ${user.fullName}!`;
    const nameField = document.querySelector<HTMLElement>('#profile .profile-info-item:nth-child(1) strong'); if (nameField) nameField.textContent = user.fullName;
    const emailField = document.querySelector<HTMLElement>('#profile .profile-info-item:nth-child(2) strong'); if (emailField) emailField.textContent = user.email;
    const phone = document.querySelector<HTMLElement>('#profile .profile-info-item:nth-child(3) strong'); if (phone) phone.textContent = user.phone || 'Not provided';
    const nationality = document.querySelector<HTMLElement>('#profile .profile-info-item:nth-child(4) strong');
    if (nationality && user.nationalityId) this.hotelApi.getNationalities().subscribe({ next: response => { nationality.textContent = response.data.find(item => item.nationalityId === user.nationalityId)?.countryName || 'Not provided'; }, error: () => { nationality.textContent = 'Unavailable'; } });
  }

  private populateReceptionIdentity(): void {
    if (!document.querySelector('.reception-welcome')) return;
    const user = this.authSession.currentUser;
    const heading = document.querySelector<HTMLElement>('.reception-welcome h2');
    if (heading && user) heading.textContent = `Welcome, ${user.fullName}`;
    const date = document.querySelector<HTMLElement>('.reception-date strong');
    if (date) date.textContent = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  }

  private populateAdminIdentity(): void {
    const user = this.authSession.currentUser;
    if (!user || !document.querySelector('.admin-welcome')) return;
    const heading = document.querySelector<HTMLElement>('.admin-welcome h2');
    if (heading) heading.textContent = `Welcome Back, ${user.fullName}`;
  }

  private loadGuestDashboard(): void {
    const list = document.querySelector<HTMLElement>('.guest-reservations-list');
    if (!list) return;
    this.hotelApi.getMyBookings().subscribe({
      next: response => {
        list.replaceChildren();
        const today = this.toIsoDate(new Date());
        const bookings = response.data;
        const stats = document.querySelectorAll<HTMLElement>('.dashboard-stats .dashboard-stat-card h3');
        const upcoming = bookings.filter(booking => ['Pending', 'Confirmed'].includes(booking.bookingStatus) && booking.checkOutDate >= today).length;
        const completed = bookings.filter(booking => booking.bookingStatus === 'CheckedOut').length;
        [bookings.length, upcoming, completed].forEach((value, index) => { if (stats[index]) stats[index].textContent = String(value).padStart(2, '0'); });
        if (!bookings.length) {
          const empty = document.createElement('p'); empty.className = 'history-empty-message'; empty.textContent = 'You have no reservations yet. Book your stay to see it here.'; list.appendChild(empty); return;
        }
        bookings.slice(0, 5).forEach(booking => {
          const room = this.roomFor({ roomType: booking.room?.roomType?.typeName || 'deluxe' });
          const card = document.createElement('div'); card.className = 'reservation-card';
          const imageWrap = document.createElement('div'); imageWrap.className = 'reservation-image'; const image = document.createElement('img'); image.src = room.image; image.alt = room.name; imageWrap.appendChild(image);
          const details = document.createElement('div'); details.className = 'reservation-details';
          const statusText = booking.bookingStatus === 'CheckedIn' ? 'CHECKED-IN' : (booking.bookingStatus === 'CheckedOut' ? 'COMPLETED' : booking.bookingStatus.toUpperCase());
          const status = document.createElement('span'); status.className = `reservation-status ${booking.bookingStatus === 'CheckedOut' ? 'completed-status' : 'upcoming-status'}`; status.textContent = statusText;
          const heading = document.createElement('h3'); heading.textContent = booking.room?.roomType?.typeName || room.name;
          const reference = document.createElement('p'); reference.textContent = `Booking Reference: ${booking.bookingReference}`;
          const meta = document.createElement('div'); meta.className = 'reservation-meta';
          const checkIn = document.createElement('span'); checkIn.textContent = `Check-in: ${this.formatBookingDate(booking.checkInDate)}`;
          const checkOut = document.createElement('span'); checkOut.textContent = `Check-out: ${this.formatBookingDate(booking.checkOutDate)}`; meta.append(checkIn, checkOut);
          const amount = document.createElement('strong'); amount.textContent = `${booking.currency ? `${booking.currency} ` : ''}${booking.priceAtBooking.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          details.append(status, heading, reference, meta, amount);
          const link = document.createElement('a'); link.className = 'reservation-details-btn'; link.href = `/booking-details?bookingReference=${encodeURIComponent(booking.bookingReference)}`; link.textContent = 'VIEW DETAILS';
          link.addEventListener('click', () => this.bookingStore.setSelectedReference(booking.bookingReference));
          card.append(imageWrap, details, link); list.appendChild(card);
        });
      },
      error: () => {
        const empty = document.createElement('p'); empty.className = 'history-empty-message'; empty.textContent = 'Your reservations could not be loaded. Check the hotel API connection.'; list.replaceChildren(empty);
        document.querySelectorAll<HTMLElement>('.dashboard-stats .dashboard-stat-card h3').forEach(node => node.textContent = '—');
      }
    });
  }

  private populateStaffIdentity(): void {
    const user = this.authSession.currentUser;
    if (!user || !document.querySelector('.staff-welcome')) return;
    const heading = document.querySelector<HTMLElement>('.staff-welcome h2');
    if (heading) heading.textContent = `Welcome back, ${user.fullName}`;
    const role = document.querySelector<HTMLElement>('.staff-role strong');
    if (role) role.textContent = user.roles.join(' / ') || 'Hotel Staff';
  }

  private loadAssignedCleaningTasks(): void {
    const roles = (this.authSession.currentUser?.roles ?? []).map(r => r.toLowerCase());
    if (!roles.some(r => ['housekeeping', 'staff', 'admin'].includes(r))) return;
    const tbody = document.querySelector<HTMLTableSectionElement>('#tasks table tbody');
    if (!tbody) return;
    this.hotelApi.getAssignedCleaningTasks().subscribe({
      next: (response) => {
        tbody.replaceChildren();
        const statValues = [response.data.length, response.data.filter(task => task.status === 'Pending').length, response.data.filter(task => task.status === 'InProgress').length, response.data.filter(task => task.status === 'Completed').length];
        document.querySelectorAll<HTMLElement>('.staff-stats-grid .staff-stat-card h3').forEach((node, index) => { if (statValues[index] !== undefined) node.textContent = String(statValues[index]).padStart(2, '0'); });
        if (!response.data.length) { const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 7; cell.textContent = 'No cleaning tasks are currently assigned.'; row.appendChild(cell); tbody.appendChild(row); }
        response.data.forEach(task => {
          const row = document.createElement('tr');
          const statusText = task.status === 'InProgress' ? 'In Progress' : task.status;
          const values = [`#TK-${task.taskId}`, 'Room cleaning / assigned task', task.roomNumber ? `Room ${task.roomNumber}` : `Room #${task.roomId}`, 'As assigned', new Date(task.scheduledAt).toLocaleString()];
          values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
          const statusCell = document.createElement('td'); const status = document.createElement('span');
          const statusClass = statusText === 'In Progress' ? 'progress' : statusText.toLowerCase();
          status.className = `staff-status ${statusClass}`; status.textContent = statusText; statusCell.appendChild(status); row.appendChild(statusCell);
          const actionCell = document.createElement('td'); const button = document.createElement('button'); button.type = 'button'; button.className = 'task-complete-btn'; button.textContent = task.status === 'Completed' ? 'Completed' : 'Complete & Inspect'; button.dataset['taskId'] = String(task.taskId); button.disabled = task.status === 'Completed'; actionCell.appendChild(button); row.appendChild(actionCell);
          tbody.appendChild(row);
        });
      },
      error: () => { this.renderTableMessage(tbody, 7, 'Assigned cleaning tasks could not be loaded. Check the staff API connection.'); document.querySelectorAll<HTMLElement>('.staff-stats-grid .staff-stat-card h3').forEach(node => node.textContent = '—'); }
    });
  }

  private loadAssignedServiceRequests(): void {
    const tbody = document.querySelector<HTMLTableSectionElement>('#requests .staff-table tbody');
    if (!tbody) return;
    this.hotelApi.getMyAssignedServiceRequests().subscribe({
      next: response => {
        tbody.replaceChildren();
        const count = document.querySelector<HTMLElement>('#requests .staff-section-count');
        if (count) count.textContent = `${response.data.length} ASSIGNED REQUESTS`;
        if (!response.data.length) {
          const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 7;
          cell.textContent = 'No service requests are currently assigned to your account.'; row.appendChild(cell); tbody.appendChild(row); return;
        }
        response.data.forEach(request => {
          const row = document.createElement('tr');
          const statusText = request.status === 'InProgress' ? 'In Progress' : request.status;
          const statusCell = document.createElement('td'); const status = document.createElement('span');
          status.className = `staff-status ${statusText === 'In Progress' ? 'progress' : statusText.toLowerCase()}`; status.textContent = statusText; statusCell.appendChild(status);
          const values = [`#SR-${request.requestId}`, request.guest?.fullName || `Guest #${request.guestId}`, request.room?.roomNumber || '—', request.requestType, new Date(request.requestedAt).toLocaleDateString()];
          values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
          row.appendChild(statusCell);
          const actionCell = document.createElement('td'); const button = document.createElement('button');
          button.type = 'button'; button.className = 'service-action-btn staff-service-action-btn'; button.dataset['requestId'] = String(request.requestId); button.dataset['status'] = request.status;
          button.textContent = request.status === 'Completed' || request.status === 'Cancelled' ? 'Closed' : 'Update Status';
          button.disabled = request.status === 'Completed' || request.status === 'Cancelled'; actionCell.appendChild(button); row.appendChild(actionCell);
          tbody.appendChild(row);
        });
      },
      error: () => { this.renderTableMessage(tbody, 7, 'Assigned service requests are unavailable. Check your account assignment and API connection.'); const count = document.querySelector<HTMLElement>('#requests .staff-section-count'); if (count) count.textContent = 'API UNAVAILABLE'; }
    });
  }

  private loadMyMaintenanceIssues(): void {
    const grid = document.querySelector<HTMLElement>('.staff-maintenance-grid');
    if (!grid) return;
    this.hotelApi.getMyMaintenanceIssues().subscribe({
      next: response => {
        grid.replaceChildren();
        if (!response.data.length) { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'No maintenance issues are assigned to or reported by your account.'; grid.appendChild(empty); return; }
        response.data.forEach(issue => {
          const card = document.createElement('div'); card.className = 'staff-maintenance-item';
          const meta = document.createElement('div'); const id = document.createElement('span'); id.className = 'maintenance-id'; id.textContent = `#MI-${issue.issueId}`;
          const priority = document.createElement('span'); priority.className = `staff-priority ${issue.priority.toLowerCase()}`; priority.textContent = `${issue.priority} Priority`; meta.append(id, priority);
          const heading = document.createElement('h3'); heading.textContent = issue.description;
          const room = document.createElement('p'); room.textContent = `Room ID: ${issue.roomId}`;
          const status = document.createElement('span'); status.className = `staff-status ${issue.status.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; status.textContent = issue.status === 'InProgress' ? 'In Progress' : issue.status;
          const assigned = document.createElement('p'); assigned.textContent = issue.assignedStaffId ? `Assigned to staff #${issue.assignedStaffId}` : `Reported by staff #${issue.reportedByStaffId}`;
          card.append(meta, heading, room, status, assigned); grid.appendChild(card);
        });
      },
      error: () => { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Personal maintenance issues could not be loaded.'; grid.replaceChildren(empty); }
    });
  }

  private loadAdminMaintenanceIssues(): void {
    const grid = document.querySelector<HTMLElement>('.maintenance-grid');
    if (!grid) return;
    this.hotelApi.getMaintenanceIssues().subscribe({
      next: (response) => {
        grid.replaceChildren();
        if (!response.data.length) { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'No maintenance issues are currently reported.'; grid.appendChild(empty); }
        response.data.forEach(issue => {
          const card = document.createElement('article'); card.className = 'maintenance-card';
          const top = document.createElement('div'); top.className = 'maintenance-card-top';
          const id = document.createElement('span'); id.className = 'maintenance-id'; id.textContent = `#MT${issue.issueId}`;
          const statusText = issue.status === 'InProgress' ? 'In Progress' : issue.status;
          const status = document.createElement('span'); const statusClass = statusText === 'In Progress' || statusText === 'Assigned' ? 'progress' : (statusText === 'Resolved' || statusText === 'Closed' ? 'completed' : statusText.toLowerCase()); status.className = `service-status ${statusClass}`; status.textContent = statusText; top.append(id, status);
          const heading = document.createElement('h3'); heading.textContent = issue.description;
          const room = document.createElement('p'); room.textContent = `Room ID: ${issue.roomId}`;
          const meta = document.createElement('div'); meta.className = 'maintenance-meta';
          const priority = document.createElement('span'); priority.textContent = `Priority: ${issue.priority}`;
          const assigned = document.createElement('span'); assigned.textContent = issue.assignedStaffId ? `Assigned to staff #${issue.assignedStaffId}` : (issue.reportedByStaffId ? `Reported by staff #${issue.reportedByStaffId}` : 'Not assigned'); meta.append(priority, assigned);
          const button = document.createElement('button'); button.type = 'button'; button.className = 'service-action-btn maintenance-action-btn'; button.textContent = 'Update Issue'; button.dataset['issueId'] = String(issue.issueId); button.dataset['status'] = issue.status; button.dataset['priority'] = issue.priority; button.dataset['assignedStaffId'] = issue.assignedStaffId ? String(issue.assignedStaffId) : '';
          card.append(top, heading, room, meta, button); grid.appendChild(card);
        });
      },
      error: () => { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Live maintenance issues could not be loaded. Check the admin API connection.'; grid.replaceChildren(empty); }
    });
  }

  private appendStatusRow(tbody: HTMLTableSectionElement, values: string[], statusText: string, statusClass: string): void {
    const row = document.createElement('tr');
    values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
    const cell = document.createElement('td'); const status = document.createElement('span');
    const token = statusText === 'In Progress' || statusText === 'Assigned' ? 'progress' : (statusText === 'Resolved' || statusText === 'Closed' ? 'completed' : statusText.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    status.className = `${statusClass} ${token}`; status.textContent = statusText; cell.appendChild(status); row.appendChild(cell);
    tbody.appendChild(row);
  }

  private appendAdminRow(tbody: HTMLTableSectionElement, values: string[], statusClass: string): void {
    const row = document.createElement('tr');
    values.forEach((value, index) => {
      const cell = document.createElement('td');
      if (index === values.length - 2) {
        const status = document.createElement('span');
        const statusToken = value.toLowerCase() === 'on leave' ? 'leave' : value.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        status.className = `${statusClass} ${statusToken}`;
        status.textContent = value; cell.appendChild(status);
      } else cell.textContent = value;
      row.appendChild(cell);
    });
    tbody.appendChild(row);
  }

  private getBookings(): BookingRecord[] {
    return this.bookingStore.getBookings<BookingRecord>();
  }

  private saveBookings(bookings: BookingRecord[]): boolean {
    return this.bookingStore.saveBookings(bookings);
  }

  private getBookingStatus(booking: BookingRecord): string {
    const status = String(booking.status || '').toLowerCase();
    if (status === 'cancelled') return 'Cancelled';
    if (status === 'pending') return 'Pending';
    if (status === 'checkedout' || status === 'completed') return 'Completed';
    if (booking.checkOut) {
      const checkout = new Date(`${booking.checkOut}T00:00:00`);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      if (!Number.isNaN(checkout.getTime()) && checkout <= today) return 'Completed';
    }
    return 'Upcoming';
  }

  private formatBookingDate(value: unknown, month: 'short' | 'long' = 'short'): string {
    if (typeof value !== 'string' || !value) return 'Not specified';
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('en-US', { month, day: '2-digit', year: 'numeric' });
  }

  private roomFor(booking: BookingRecord) {
    const raw = String(booking.roomType || 'deluxe').toLowerCase();
    const key = raw.includes('presidential') ? 'presidential' : (raw.includes('executive') ? 'executive' : 'deluxe');
    return ROOM_INFO[key];
  }

  private renderBookingHistory(filter = 'All Bookings'): void {
    const list = document.querySelector<HTMLElement>('.history-bookings-list');
    if (!list) return;
    const bookings = this.apiBookingRecords ?? this.getBookings();
    const filtered = bookings.filter((booking) => filter === 'All Bookings' || this.getBookingStatus(booking) === filter);
    const stats = document.querySelectorAll<HTMLElement>('.history-stat-card h3');
    const statuses = bookings.map((booking) => this.getBookingStatus(booking));
    [bookings.length, statuses.filter((x) => x === 'Upcoming' || x === 'Pending').length, statuses.filter((x) => x === 'Completed').length, statuses.filter((x) => x === 'Cancelled').length].forEach((value, index) => {
      if (stats[index]) stats[index].textContent = String(value).padStart(2, '0');
    });
    const heading = document.querySelector<HTMLElement>('.history-filter-heading h3');
    const count = document.querySelector<HTMLElement>('.history-filter-heading span');
    if (heading) heading.textContent = filter === 'All Bookings' ? 'All Reservations' : `${filter} Reservations`;
    if (count) count.textContent = `Showing ${filtered.length} bookings`;
    list.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('p');
      empty.className = 'history-empty-message';
      empty.textContent = bookings.length ? 'No reservations found in this category.' : 'You have no reservations yet. Book your stay to see it here.';
      empty.style.textAlign = 'center'; empty.style.padding = '35px 15px'; list.appendChild(empty); return;
    }
    filtered.forEach((booking) => {
      const room = this.roomFor(booking); const status = this.getBookingStatus(booking);
      const card = document.createElement('div'); card.className = 'history-booking-card';
      const imageWrap = document.createElement('div'); imageWrap.className = 'history-room-image';
      const image = document.createElement('img'); image.src = room.image; image.alt = room.name; imageWrap.appendChild(image);
      const info = document.createElement('div'); info.className = 'history-booking-info';
      const top = document.createElement('div'); top.className = 'history-booking-top';
      const ref = document.createElement('span'); ref.className = 'booking-reference'; ref.textContent = `#${booking.reference || 'GRH-NEW'}`;
      const statusTag = document.createElement('span'); statusTag.className = `history-status ${status.toLowerCase()}-status`; statusTag.textContent = status;
      top.append(ref, statusTag);
      const title = document.createElement('h3'); title.textContent = room.name;
      const description = document.createElement('p'); description.className = 'history-room-description'; description.textContent = room.description;
      const details = document.createElement('div'); details.className = 'history-booking-details';
      for (const [label, value] of [['CHECK-IN', this.formatBookingDate(booking.checkIn)], ['CHECK-OUT', this.formatBookingDate(booking.checkOut)], ['GUESTS', `${booking.guests || '1'} Adults`]]) {
        const item = document.createElement('div'); const span = document.createElement('span'); span.textContent = label; const strong = document.createElement('strong'); strong.textContent = value; item.append(span, strong); details.appendChild(item);
      }
      const bottom = document.createElement('div'); bottom.className = 'history-booking-bottom';
      const amount = document.createElement('div'); const amountLabel = document.createElement('span'); amountLabel.textContent = 'Total Amount'; const amountValue = document.createElement('strong'); amountValue.textContent = typeof booking.priceAtBooking === 'number' ? `${booking.currency ? `${booking.currency} ` : ''}${booking.priceAtBooking.toFixed(2)}` : 'Not calculated'; amount.append(amountLabel, amountValue);
      const link = document.createElement('a'); link.className = 'history-view-btn'; link.href = '/booking-details'; link.textContent = 'VIEW DETAILS'; link.dataset['bookingReference'] = String(booking.reference || '');
      bottom.append(amount, link); info.append(top, title, description, details, bottom); card.append(imageWrap, info); list.appendChild(card);
    });
  }

  private loadAdminBookings(): void {
    const managementBody = document.querySelector<HTMLTableSectionElement>('.booking-management-table tbody');
    const overviewBody = document.querySelector<HTMLTableSectionElement>('#bookings .admin-booking-overview-table tbody');
    const receptionTables = document.querySelectorAll<HTMLTableSectionElement>('.reception-table tbody');
    if (!managementBody && !overviewBody && !receptionTables.length) return;
    this.hotelApi.getAdminBookings().subscribe({
      next: response => {
        if (managementBody) {
          managementBody.replaceChildren();
          if (!response.data.length) this.renderTableMessage(managementBody, 9, 'No bookings are available.');
          response.data.forEach(booking => {
            const row = document.createElement('tr');
            const values = [`#${booking.bookingReference}`, booking.guest?.fullName || `Guest #${booking.guestId}`, booking.room?.roomType?.typeName || 'Room type', booking.room?.roomNumber || `Room #${booking.roomId}`, this.formatBookingDate(booking.checkInDate), this.formatBookingDate(booking.checkOutDate), `${booking.currency ? `${booking.currency} ` : ''}${booking.priceAtBooking.toFixed(2)}`];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const status = document.createElement('span'); const statusText = booking.bookingStatus === 'CheckedIn' ? 'Checked-in' : (booking.bookingStatus === 'CheckedOut' ? 'Checked-out' : booking.bookingStatus); status.className = `booking-status ${statusText.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; status.textContent = statusText; statusCell.appendChild(status); row.appendChild(statusCell);
            const actionCell = document.createElement('td'); const link = document.createElement('a'); link.className = 'booking-view-btn'; link.href = '/booking-details'; link.textContent = 'View'; link.dataset['bookingReference'] = booking.bookingReference; actionCell.appendChild(link); row.appendChild(actionCell); managementBody.appendChild(row);
          });
        }
        if (overviewBody) {
          overviewBody.replaceChildren();
          if (!response.data.length) this.renderTableMessage(overviewBody, 6, 'No bookings are available.');
          response.data.slice(0, 5).forEach(booking => {
            const row = document.createElement('tr'); const statusText = booking.bookingStatus === 'CheckedIn' ? 'Checked-in' : (booking.bookingStatus === 'CheckedOut' ? 'Checked-out' : booking.bookingStatus);
            const values = [`#${booking.bookingReference}`, booking.guest?.fullName || `Guest #${booking.guestId}`, booking.room?.roomNumber || `Room #${booking.roomId}`, this.formatBookingDate(booking.checkInDate), this.formatBookingDate(booking.checkOutDate)];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const tag = document.createElement('span'); tag.className = `admin-status ${statusText.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; tag.textContent = statusText; statusCell.appendChild(tag); row.appendChild(statusCell); overviewBody.appendChild(row);
          });
          const count = document.querySelector<HTMLElement>('#bookings .admin-count'); if (count) count.textContent = `${response.data.length} BOOKINGS`;
          const bookingStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(2) h3');
          if (bookingStat) bookingStat.textContent = String(response.data.filter(booking => ['Pending', 'Confirmed', 'CheckedIn'].includes(booking.bookingStatus)).length);
        }
        if (receptionTables.length >= 2) {
          const today = this.toIsoDate(new Date());
          const arrivals = response.data.filter(booking => booking.checkInDate === today && booking.bookingStatus === 'Confirmed');
          const departures = response.data.filter(booking => booking.checkOutDate === today && booking.bookingStatus === 'CheckedIn');
          const staying = response.data.filter(booking => booking.bookingStatus === 'CheckedIn');
          const pendingPayments = response.data.filter(booking => booking.payments?.some(payment => payment.status === 'Pending')).length;
          const receptionStats = document.querySelectorAll<HTMLElement>('.reception-stats .reception-stat h2');
          [arrivals.length, departures.length, staying.length, pendingPayments].forEach((value, index) => { if (receptionStats[index]) receptionStats[index].textContent = String(value); });
          const receptionCounts = document.querySelectorAll<HTMLElement>('.reception-section-heading .reception-count');
          if (receptionCounts[0]) receptionCounts[0].textContent = `${arrivals.length} Expected`;
          if (receptionCounts[1]) receptionCounts[1].textContent = `${departures.length} Expected`;
          const renderReception = (tbody: HTMLTableSectionElement, bookings: Booking[], action: 'check-in' | 'check-out') => {
            tbody.replaceChildren();
            if (!bookings.length) { this.renderTableMessage(tbody, 7, action === 'check-in' ? 'No confirmed arrivals scheduled for today.' : 'No checked-in departures scheduled for today.'); }
            bookings.forEach(booking => {
              const row = document.createElement('tr');
              const latestPayment = [...(booking.payments ?? [])].sort((a, b) => Date.parse(b.paymentDate) - Date.parse(a.paymentDate))[0];
              const paymentLabel = latestPayment?.status || 'Not provided';
              const values = [`#${booking.bookingReference}`, booking.guest?.fullName || `Guest #${booking.guestId}`, booking.room?.roomNumber || `Room #${booking.roomId}`, action === 'check-in' ? 'Arrival today' : 'Departure today', paymentLabel];
              values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
              const statusCell = document.createElement('td'); const status = document.createElement('span'); status.className = `reception-status ${action === 'check-in' ? 'pending' : 'checked-in'}`; status.textContent = action === 'check-in' ? 'Expected' : 'Checked-in'; statusCell.appendChild(status); row.appendChild(statusCell);
              const actionCell = document.createElement('td'); const button = document.createElement('button'); button.type = 'button'; button.className = `reception-action ${action}`; button.setAttribute('aria-label', action === 'check-in' ? 'Verify guest identity and check in' : 'Review charges and check out'); button.title = action === 'check-in' ? 'Check in after verifying guest ID' : 'Review charges and check out'; actionCell.appendChild(button); row.appendChild(actionCell); tbody.appendChild(row);
            });
          };
          renderReception(receptionTables[0], arrivals, 'check-in'); renderReception(receptionTables[1], departures, 'check-out');
        }
      },
      error: () => {
        if (managementBody) this.renderTableMessage(managementBody, 9, 'Live bookings could not be loaded.');
        if (overviewBody) this.renderTableMessage(overviewBody, 6, 'Live bookings could not be loaded.');
        const bookingStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(2) h3');
        if (bookingStat) bookingStat.textContent = 'Unavailable';
        receptionTables.forEach(tbody => this.renderTableMessage(tbody, 7, 'Live booking data could not be loaded.'));
        document.querySelectorAll<HTMLElement>('.reception-stats .reception-stat h2').forEach(node => node.textContent = 'Unavailable');
      }
    });
  }

  private loadGuestBookings(): void {
    if (!document.querySelector('.history-bookings-list')) return;
    this.hotelApi.getMyBookings().subscribe({
      next: (response) => {
        this.apiBookingRecords = response.data.map(booking => ({
          reference: booking.bookingReference, status: booking.bookingStatus, checkIn: booking.checkInDate, checkOut: booking.checkOutDate,
          roomType: booking.room?.roomType?.typeName || 'deluxe', guests: booking.guestsCount, guestName: booking.guest?.fullName,
          guestEmail: booking.guest?.email, guestPhone: booking.guest?.phone, priceAtBooking: booking.priceAtBooking, currency: booking.currency
        }));
        this.renderBookingHistory();
      },
      error: () => {
        this.apiBookingRecords = null;
        if (this.getBookings().length) this.renderBookingHistory();
        else {
          const list = document.querySelector<HTMLElement>('.history-bookings-list');
          if (list) { const empty = document.createElement('p'); empty.className = 'history-empty-message'; empty.textContent = 'Your booking history could not be loaded. Sign in again or check the hotel API connection.'; list.replaceChildren(empty); }
        }
      }
    });
  }

  private loadBookingDetailsFromApi(): void {
    if (!document.querySelector('.booking-details-section')) return;
    const query = this.router.parseUrl(this.router.url).queryParams;
    const queryReference = typeof query['bookingReference'] === 'string' ? query['bookingReference'] : '';
    const reference = queryReference || this.bookingStore.getSelectedReference();
    if (!reference) return;
    if (queryReference) this.bookingStore.setSelectedReference(queryReference);
    const loadBooking = () => this.hotelApi.getBookingByReference(reference).subscribe({
      next: (response) => this.renderApiBookingDetails(response.data),
      error: () => {
        if (!this.getBookings().some(item => item.reference === reference)) {
          const section = document.querySelector<HTMLElement>('.booking-details-section');
          if (!section) return;
          section.replaceChildren(); const wrap = document.createElement('div'); wrap.className = 'container';
          const title = document.createElement('h2'); title.textContent = 'Booking Not Found';
          const description = document.createElement('p'); description.textContent = 'The selected booking could not be loaded. Check the reference or try again later.';
          const link = document.createElement('a'); link.href = '/booking-history'; link.className = 'back-dashboard-link'; link.textContent = 'BACK TO BOOKING HISTORY';
          wrap.append(title, description, link); section.appendChild(wrap);
        }
      }
    });
    const paymentId = Number(query['paymentId'] || 0);
    if (Number.isInteger(paymentId) && paymentId > 0) {
      const message = document.querySelector<HTMLElement>('#payment-result-message');
      if (message) message.textContent = 'Verifying payment with the hotel server…';
      this.hotelApi.verifyPayment(paymentId).subscribe({
        next: (response) => {
          if (message) message.textContent = `Payment status: ${response.data.payment.status}. The booking status shown below is the latest status returned by the server.`;
          loadBooking();
        },
        error: () => {
          if (message) message.textContent = 'Payment verification is not complete. The booking will remain pending until the server confirms payment.';
          loadBooking();
        }
      });
    } else loadBooking();
  }

  private renderApiBookingDetails(booking: Booking): void {
    const roomTypeName = booking.room?.roomType?.typeName || 'Hotel Room';
    const room = this.roomFor({ roomType: roomTypeName });
    const setText = (selector: string, value: string) => { const element = document.querySelector<HTMLElement>(selector); if (element) element.textContent = value; };
    const image = document.getElementById('room-image') as HTMLImageElement | null;
    if (image) { image.src = room.image; image.alt = room.name; }
    setText('#room-name', room.name); setText('#room-description', room.description); setText('#room-features', room.features);
    setText('#booking-reference', `#${booking.bookingReference}`);
    const status = booking.bookingStatus === 'CheckedIn' ? 'Checked-in' : (booking.bookingStatus === 'CheckedOut' ? 'Completed' : booking.bookingStatus);
    const statusElement = document.querySelector<HTMLElement>('.booking-confirmed');
    if (statusElement) { statusElement.textContent = status; statusElement.className = `booking-confirmed ${status.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-status`; }
    const start = new Date(`${booking.checkInDate}T00:00:00`); const end = new Date(`${booking.checkOutDate}T00:00:00`);
    const nights = end > start ? Math.round((end.getTime() - start.getTime()) / 86400000) : 0;
    setText('#check-in-date', this.formatBookingDate(booking.checkInDate, 'long')); setText('#check-out-date', this.formatBookingDate(booking.checkOutDate, 'long'));
    setText('#guest-count', `${booking.guestsCount} Guests`); setText('#stay-duration', `${nights} ${nights === 1 ? 'Night' : 'Nights'}`);
    const guestValues = [booking.guest?.fullName || 'Not provided', booking.guest?.email || 'Not provided', booking.guest?.phone || 'Not provided', booking.guest?.nationality?.countryName || 'Not provided'];
    document.querySelectorAll<HTMLElement>('.booking-guest-item p').forEach((field, index) => { if (guestValues[index] !== undefined) field.textContent = guestValues[index]; });
    const total = `${booking.currency ? `${booking.currency} ` : ''}${booking.priceAtBooking.toFixed(2)}`;
    setText('#room-price', 'Provided in booking quote'); setText('#number-of-nights', String(nights)); setText('#subtotal', 'Calculated by hotel'); setText('#discount', booking.discountId ? 'Applied' : 'None'); setText('#total-amount', total);
    const latestPayment = [...(booking.payments ?? [])].sort((a, b) => Date.parse(b.paymentDate) - Date.parse(a.paymentDate))[0];
    const paymentValues = latestPayment ? [latestPayment.method, latestPayment.status, latestPayment.gatewayReference || 'Not provided'] : ['Not provided', 'Not provided', 'Not provided'];
    document.querySelectorAll<HTMLElement>('.booking-payment-row strong').forEach((field, index) => {
      if (paymentValues[index] !== undefined) {
        field.textContent = paymentValues[index];
        field.className = index === 1 && latestPayment ? `payment-${latestPayment.status.toLowerCase()}` : '';
      }
    });
  }

  private populateBookingDetails(): void {
    if (!document.getElementById('booking-reference')) return;
    const query = this.router.parseUrl(this.router.url).queryParams;
    const queryReference = typeof query['bookingReference'] === 'string' ? query['bookingReference'] : '';
    const reference = queryReference || this.bookingStore.getSelectedReference();
    const booking = this.getBookings().find((item) => item.reference === reference);
    const section = document.querySelector<HTMLElement>('.booking-details-section');
    if (!reference) {
      if (section) {
        section.replaceChildren(); const wrap = document.createElement('div'); wrap.className = 'container';
        const title = document.createElement('h2'); title.textContent = 'No Booking Selected';
        const description = document.createElement('p'); description.textContent = 'Open a reservation from your booking history to view its details.';
        const link = document.createElement('a'); link.href = '/booking-history'; link.className = 'back-dashboard-link'; link.textContent = 'GO TO BOOKING HISTORY';
        wrap.append(title, description, link); section.appendChild(wrap);
      }
      return;
    }
    if (!booking) return; // The server-backed booking is loaded asynchronously below.
    const room = this.roomFor(booking);
    const setText = (selector: string, value: string) => { const element = document.querySelector<HTMLElement>(selector); if (element) element.textContent = value; };
    const image = document.getElementById('room-image') as HTMLImageElement | null; if (image) { image.src = room.image; image.alt = room.name; }
    setText('#room-name', room.name); setText('#room-description', room.description); setText('#room-features', room.features);
    setText('#booking-reference', `#${booking.reference || ''}`);
    const status = this.getBookingStatus(booking); const statusElement = document.querySelector<HTMLElement>('.booking-confirmed');
    if (statusElement) { statusElement.textContent = status; statusElement.className = `booking-confirmed ${status.toLowerCase()}-status`; }
    const start = booking.checkIn ? new Date(`${booking.checkIn}T00:00:00`) : null; const end = booking.checkOut ? new Date(`${booking.checkOut}T00:00:00`) : null;
    const nights = start && end && end > start ? Math.round((end.getTime() - start.getTime()) / 86400000) : 0;
    setText('#check-in-date', this.formatBookingDate(booking.checkIn, 'long')); setText('#check-out-date', this.formatBookingDate(booking.checkOut, 'long'));
    setText('#guest-count', `${booking.guests || 1} Adults`); setText('#stay-duration', `${nights} ${nights === 1 ? 'Night' : 'Nights'}`);
    const guestValues = [String(booking.guestName || booking.fullName || 'Not provided'), String(booking.guestEmail || booking.email || 'Not provided'), String(booking.guestPhone || booking.phone || 'Not provided'), String(booking.nationality || 'Not provided')];
    document.querySelectorAll<HTMLElement>('.booking-guest-item p').forEach((field, index) => { if (guestValues[index] !== undefined) field.textContent = guestValues[index]; });
    ['Not selected', 'Not processed', 'Not available'].forEach((value, index) => { const field = document.querySelectorAll<HTMLElement>('.booking-payment-row strong')[index]; if (field) { field.textContent = value; field.className = ''; } });
    setText('#room-price', 'Pending quote'); setText('#number-of-nights', String(nights)); setText('#subtotal', 'Pending quote'); setText('#discount', 'Not calculated'); setText('#total-amount', 'Pending quote');
  }

  private populateModifyBooking(): void {
    const form = document.getElementById('modify-booking-form') as HTMLFormElement | null;
    if (!form) return;
    const reference = this.bookingStore.getSelectedReference();
    const booking = this.getBookings().find((item) => item.reference === reference);
    const status = booking ? this.getBookingStatus(booking) : 'Not found';
    const setText = (selector: string, value: string) => { const element = document.querySelector<HTMLElement>(selector); if (element) element.textContent = value; };
    setText('#modify-booking-reference', booking?.reference ? `#${booking.reference}` : (reference ? `#${reference}` : 'Booking not found'));
    setText('#modify-booking-status', status);
    if (!booking) {
      if (reference) { this.loadModifyBookingFromApi(form, reference); return; }
      form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea, button').forEach((field) => field.disabled = true); return;
    }
    const setValue = (selector: string, value: string) => { const field = form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector); if (field) field.value = value; };
    setValue('#check-in', String(booking.checkIn || '')); setValue('#check-out', String(booking.checkOut || '')); setValue('#guests', String(booking.guests || '2'));
    setValue('#room-type', String(booking.roomType || 'deluxe')); setValue('#special-requests', String(booking.specialRequests || ''));
    setText('#summary-room', this.roomFor(booking).name); setText('#summary-checkin', this.formatBookingDate(booking.checkIn)); setText('#summary-checkout', this.formatBookingDate(booking.checkOut)); setText('#summary-guests', `${booking.guests || '2'} Guests`);
    const updateSummary = () => {
      setText('#summary-room', this.roomFor({ roomType: (form.querySelector('#room-type') as HTMLSelectElement | null)?.value || booking.roomType }).name);
      setText('#summary-checkin', this.formatBookingDate((form.querySelector('#check-in') as HTMLInputElement | null)?.value));
      setText('#summary-checkout', this.formatBookingDate((form.querySelector('#check-out') as HTMLInputElement | null)?.value));
      setText('#summary-guests', `${(form.querySelector('#guests') as HTMLSelectElement | null)?.value || booking.guests || '2'} Guests`);
    };
    form.addEventListener('change', updateSummary);
  }

  private loadModifyBookingFromApi(form: HTMLFormElement, reference: string): void {
    this.hotelApi.getBookingByReference(reference).subscribe({
      next: (response) => {
        const booking = response.data;
        const status = booking.bookingStatus === 'CheckedIn' ? 'Checked-in' : (booking.bookingStatus === 'CheckedOut' ? 'Completed' : booking.bookingStatus);
        const setText = (selector: string, value: string) => { const element = document.querySelector<HTMLElement>(selector); if (element) element.textContent = value; };
        const setValue = (selector: string, value: string) => { const field = form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector); if (field) field.value = value; };
        setText('#modify-booking-reference', `#${booking.bookingReference}`); setText('#modify-booking-status', status);
        setValue('#check-in', booking.checkInDate); setValue('#check-out', booking.checkOutDate); setValue('#guests', String(booking.guestsCount));
        const roomTypeName = booking.room?.roomType?.typeName?.toLowerCase() || '';
        const roomTypeValue = roomTypeName.includes('presidential') ? 'presidential' : (roomTypeName.includes('executive') ? 'executive' : 'deluxe');
        setValue('#room-type', roomTypeValue);
        const roomSelect = form.querySelector<HTMLSelectElement>('#room-type'); if (roomSelect) roomSelect.disabled = true;
        setText('#summary-room', booking.room?.roomType?.typeName || 'Assigned room');
        setText('#summary-checkin', this.formatBookingDate(booking.checkInDate)); setText('#summary-checkout', this.formatBookingDate(booking.checkOutDate));
        if (['Cancelled', 'CheckedOut', 'CheckedIn'].includes(booking.bookingStatus)) form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea, button').forEach(field => field.disabled = true);
      },
      error: () => {
        const status = document.querySelector<HTMLElement>('#modify-booking-status'); if (status) status.textContent = 'Booking not found';
        form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea, button').forEach(field => field.disabled = true);
      }
    });
  }

  private populateCancelBooking(): void {
    const form = document.querySelector<HTMLFormElement>('.cancel-booking-form');
    if (!form) return;
    const reference = this.bookingStore.getSelectedReference();
    const booking = this.getBookings().find((item) => item.reference === reference);
    const field = form.querySelector<HTMLInputElement>('#booking-reference');
    if (field && reference) field.value = reference;
    if (!reference && !booking) {
      const roomName = document.querySelector<HTMLElement>('.cancel-summary-room h4'); if (roomName) roomName.textContent = 'No booking selected';
      document.querySelectorAll<HTMLElement>('.cancel-summary-item strong').forEach(item => item.textContent = '—');
    }
    if (!booking && reference) {
      this.hotelApi.getBookingByReference(reference).subscribe({
        next: (bookingResponse) => {
          const apiBooking = bookingResponse.data;
          const room = this.roomFor({ roomType: apiBooking.room?.roomType?.typeName || 'deluxe' });
          const roomName = document.querySelector<HTMLElement>('.cancel-summary-room h4'); if (roomName) roomName.textContent = room.name;
          const roomImage = document.querySelector<HTMLImageElement>('.cancel-summary-room img'); if (roomImage) { roomImage.src = room.image; roomImage.alt = room.name; }
          const summary = document.querySelectorAll<HTMLElement>('.cancel-summary-item strong');
          if (summary[0]) summary[0].textContent = `#${apiBooking.bookingReference}`;
          if (summary[1]) summary[1].textContent = this.formatBookingDate(apiBooking.checkInDate);
          if (summary[2]) summary[2].textContent = this.formatBookingDate(apiBooking.checkOutDate);
          if (summary[3]) { summary[3].textContent = 'Payment details are retrieved by the server'; summary[3].className = ''; }
          const total = document.querySelector<HTMLElement>('.cancel-summary-total h2'); if (total) total.textContent = `${apiBooking.currency ? `${apiBooking.currency} ` : ''}${apiBooking.priceAtBooking.toFixed(2)}`;
          this.hotelApi.getCancellationQuote(apiBooking.bookingId).subscribe({
            next: (quoteResponse) => {
              const quote = quoteResponse.data;
              const details = document.querySelector<HTMLElement>('.refund-information p'); if (details) details.textContent = quote.policyText;
              const status = document.querySelector<HTMLElement>('.refund-information span'); if (status) status.textContent = `Cancellation fee: ${quote.currency} ${quote.cancellationFee.toFixed(2)}. Estimated refund: ${quote.currency} ${quote.refundAmount.toFixed(2)}. Refund processing is separate from cancellation.`;
            },
            error: () => { const details = document.querySelector<HTMLElement>('.refund-information p'); if (details) details.textContent = 'Cancellation terms could not be loaded. The server will check eligibility when you submit.'; }
          });
        },
        error: () => { const status = document.querySelector<HTMLElement>('.cancel-summary-room h4'); if (status) status.textContent = 'Booking not found'; }
      });
      return;
    }
    if (booking) {
      const room = this.roomFor(booking);
      const roomName = document.querySelector<HTMLElement>('.cancel-summary-room h4');
      if (roomName) roomName.textContent = room.name;
      const roomImage = document.querySelector<HTMLImageElement>('.cancel-summary-room img');
      if (roomImage) { roomImage.src = room.image; roomImage.alt = room.name; }
      const summary = document.querySelectorAll<HTMLElement>('.cancel-summary-item strong');
      if (summary[0]) summary[0].textContent = `#${booking.reference || ''}`;
      if (summary[1]) summary[1].textContent = this.formatBookingDate(booking.checkIn);
      if (summary[2]) summary[2].textContent = this.formatBookingDate(booking.checkOut);
      if (summary[3]) { summary[3].textContent = 'Not processed'; summary[3].className = ''; }
      const total = document.querySelector<HTMLElement>('.cancel-summary-total h2');
      if (total) total.textContent = 'Pending quote';
      const totalLabel = document.querySelector<HTMLElement>('.cancel-summary-total span');
      if (totalLabel) totalLabel.textContent = 'Estimated Total';
    }
  }

}
