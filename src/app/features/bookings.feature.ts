import { FeatureBase } from './feature-base';
import { Booking } from '../core/models/hotel-api.contract';
import { BookingRecord, ROOM_INFO } from './shared';

/** Guest booking flow (search, create, details, modify, cancel, history) and the reception/admin booking list. */
export class BookingsFeature extends FeatureBase {
  private apiBookingRecords: BookingRecord[] | null = null;

  /** Returns true when one of this feature's forms was handled. */
  submit(event: Event, form: HTMLFormElement): boolean {
    if (form.classList.contains('booking-form') && !form.querySelector('#guest-name')) { this.submit0(event, form); return true; }
    if (form.classList.contains('cancel-booking-form')) { this.submit1(event, form); return true; }
    if (form.classList.contains('modify-booking-form')) { this.submit2(event, form); return true; }
    if (form.classList.contains('booking-add-form')) { this.submit3(event, form); return true; }
    if (form.classList.contains('booking-form')) { this.submit4(event, form); return true; }
    return false;
  }

  private submit0(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const checkInDate = form.querySelector<HTMLInputElement>('#checkin')?.value ?? '';
    const checkOutDate = form.querySelector<HTMLInputElement>('#checkout')?.value ?? '';
    const guestsCount = Number(form.querySelector<HTMLSelectElement>('#guests')?.value ?? 1);
    const today = this.f.ui.toIsoDate(new Date());
    if (!checkInDate || !checkOutDate || checkInDate < today || checkOutDate <= checkInDate || !Number.isInteger(guestsCount) || guestsCount < 1) {
      this.notify('Choose a check-in date today or later, a later check-out date, and a valid guest count.');
      return;
    }
    void this.router.navigate(['/booking'], { queryParams: { checkInDate, checkOutDate, guestsCount } });
    return;
  }

  private submit1(event: Event, form: HTMLFormElement): void {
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

  private submit2(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const reference = this.bookingStore.getSelectedReference();
    const bookings = this.getBookings();
    const index = bookings.findIndex((item) => item.reference === reference);
    if (index < 0) {
      const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
      const checkInDate = value('#check-in'); const checkOutDate = value('#check-out'); const guestsCount = Number(value('#guests'));
      if (!checkInDate || !checkOutDate || checkInDate < this.f.ui.toIsoDate(new Date()) || checkOutDate <= checkInDate || !Number.isInteger(guestsCount) || guestsCount < 1) { this.notify('Choose a check-in date today or later, a later check-out date, and a valid guest count.'); return; }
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
    const today = this.f.ui.toIsoDate(new Date());
    if (!checkIn || !checkOut || checkIn < today || checkOut <= checkIn) { this.notify('Choose a check-in date today or later, and a check-out date after check-in.'); return; }
    bookings[index] = { ...bookings[index], checkIn, checkOut, guests: value('#guests'), roomType: value('#room-type'), specialRequests: value('#special-requests'), updatedAt: new Date().toISOString() };
    if (!this.saveBookings(bookings)) { this.notify('The changes could not be saved in this browser. Please check browser storage and try again.'); return; }
    this.notify('Booking changes were saved in this browser demo.');
    window.location.href = '/booking-details';
    return;
  }

  private submit3(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
    const checkInDate = value('#new-checkin'); const checkOutDate = value('#new-checkout');
    const guestsCount = Number(value('#guest-adults') || 1) + Number(value('#guest-children') || 0);
    const roomTypeId = Number(value('#new-room-type')); const nationalityId = Number(value('#admin-nationality'));
    const paymentMethod = value('#booking-payment');
    if (checkInDate < this.f.ui.toIsoDate(new Date()) || checkOutDate <= checkInDate || !Number.isInteger(guestsCount) || guestsCount < 1 || !Number.isInteger(roomTypeId) || roomTypeId < 1 || !Number.isInteger(nationalityId) || nationalityId < 1 || !paymentMethod) { this.notify('Complete the guest, nationality, dates, room type, and payment method correctly.'); return; }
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

  private submit4(event: Event, form: HTMLFormElement): void {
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

  /** Returns true when a button of this feature was clicked and handled. */
  click(event: MouseEvent, target: Element): boolean {
    const filterButton = target.closest<HTMLButtonElement>('.history-filter-btn');
    if (filterButton) { this.click0(event, target, filterButton); return true; }
    const adminBookingLink = target.closest<HTMLAnchorElement>('.booking-view-btn[data-booking-reference]');
    if (adminBookingLink) { this.click1(event, target, adminBookingLink); return true; }
    const detailsLink = target.closest<HTMLAnchorElement>('.history-view-btn');
    if (detailsLink) { this.click2(event, target, detailsLink); return true; }
    return false;
  }

  private click0(event: MouseEvent, target: Element, filterButton: HTMLButtonElement): void {
    document.querySelectorAll('.history-filter-btn').forEach((item) => item.classList.remove('active'));
    filterButton.classList.add('active');
    this.renderBookingHistory(filterButton.textContent?.trim() || 'All Bookings');
    return;
  }

  private click1(event: MouseEvent, target: Element, adminBookingLink: HTMLAnchorElement): void {
    const reference = adminBookingLink.dataset['bookingReference'];
    if (reference) this.bookingStore.setSelectedReference(reference);
  }

  private click2(event: MouseEvent, target: Element, detailsLink: HTMLAnchorElement): void {
    const reference = detailsLink.dataset['bookingReference'];
    if (reference) this.bookingStore.setSelectedReference(reference);
  }

  loadGuestBookings(): void {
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

  loadAdminBookings(): void {
    const managementBody = document.querySelector<HTMLTableSectionElement>('.booking-management-table tbody');
    const overviewBody = document.querySelector<HTMLTableSectionElement>('#bookings .admin-booking-overview-table tbody');
    const receptionTables = document.querySelectorAll<HTMLTableSectionElement>('.reception-table tbody');
    if (!managementBody && !overviewBody && !receptionTables.length) return;
    this.hotelApi.getAdminBookings().subscribe({
      next: response => {
        if (managementBody) {
          managementBody.replaceChildren();
          if (!response.data.length) this.f.ui.renderTableMessage(managementBody, 9, 'No bookings are available.');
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
          if (!response.data.length) this.f.ui.renderTableMessage(overviewBody, 6, 'No bookings are available.');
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
          const today = this.f.ui.toIsoDate(new Date());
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
            if (!bookings.length) { this.f.ui.renderTableMessage(tbody, 7, action === 'check-in' ? 'No confirmed arrivals scheduled for today.' : 'No checked-in departures scheduled for today.'); }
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
        if (managementBody) this.f.ui.renderTableMessage(managementBody, 9, 'Live bookings could not be loaded.');
        if (overviewBody) this.f.ui.renderTableMessage(overviewBody, 6, 'Live bookings could not be loaded.');
        const bookingStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(2) h3');
        if (bookingStat) bookingStat.textContent = 'Unavailable';
        receptionTables.forEach(tbody => this.f.ui.renderTableMessage(tbody, 7, 'Live booking data could not be loaded.'));
        document.querySelectorAll<HTMLElement>('.reception-stats .reception-stat h2').forEach(node => node.textContent = 'Unavailable');
      }
    });
  }

  loadBookingDetailsFromApi(): void {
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

  renderApiBookingDetails(booking: Booking): void {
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

  populateBookingDetails(): void {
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

  populateModifyBooking(): void {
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

  loadModifyBookingFromApi(form: HTMLFormElement, reference: string): void {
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

  populateCancelBooking(): void {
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

  renderBookingHistory(filter = 'All Bookings'): void {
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

  getBookings(): BookingRecord[] {
    return this.bookingStore.getBookings<BookingRecord>();
  }

  saveBookings(bookings: BookingRecord[]): boolean {
    return this.bookingStore.saveBookings(bookings);
  }

  getBookingStatus(booking: BookingRecord): string {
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

  formatBookingDate(value: unknown, month: 'short' | 'long' = 'short'): string {
    if (typeof value !== 'string' || !value) return 'Not specified';
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('en-US', { month, day: '2-digit', year: 'numeric' });
  }

  roomFor(booking: BookingRecord) {
    const raw = String(booking.roomType || 'deluxe').toLowerCase();
    const key = raw.includes('presidential') ? 'presidential' : (raw.includes('executive') ? 'executive' : 'deluxe');
    return ROOM_INFO[key];
  }

  restoreAdminBookingDemoRows(): void {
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

  populateBookingSearchFromQuery(): void {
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
    this.f.ui.validateDateFields();
  }

  loadBookingRoomTypes(): void {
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

  loadAdminBookingRoomTypes(): void {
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

}
