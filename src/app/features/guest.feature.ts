import { FeatureBase } from './feature-base';
import { Booking } from '../core/models/hotel-api.contract';

/** Guest dashboard and feedback form. */
export class GuestFeature extends FeatureBase {
  /** Returns true when one of this feature's forms was handled. */
  submit(event: Event, form: HTMLFormElement): boolean {
    if (form.classList.contains('guest-feedback-form')) { this.submit0(event, form); return true; }
    return false;
  }

  private submit0(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
    const rating = Number(form.querySelector<HTMLInputElement>('input[name="rating"]:checked')?.value || 0);
    this.hotelApi.submitFeedback({ bookingReference: value('#booking-reference'), rating, comments: `${value('#feedback-title')}\n\n${value('#feedback-message')}` }).subscribe({
      next: () => { this.notify('Thank you. Your feedback was submitted to the hotel server.'); form.reset(); },
      error: () => this.notify('Your feedback could not be submitted. Verify the booking reference and confirm that the hotel API is running.')
    });
    return;
  }

  loadGuestDashboard(): void {
    const list = document.querySelector<HTMLElement>('.guest-reservations-list');
    if (!list) return;
    this.hotelApi.getMyBookings().subscribe({
      next: response => {
        list.replaceChildren();
        const today = this.f.ui.toIsoDate(new Date());
        const bookings = response.data;
        const stats = document.querySelectorAll<HTMLElement>('.dashboard-stats .dashboard-stat-card h3');
        const upcoming = bookings.filter(booking => ['Pending', 'Confirmed'].includes(booking.bookingStatus) && booking.checkOutDate >= today).length;
        const completed = bookings.filter(booking => booking.bookingStatus === 'CheckedOut').length;
        [bookings.length, upcoming, completed].forEach((value, index) => { if (stats[index]) stats[index].textContent = String(value).padStart(2, '0'); });
        if (!bookings.length) {
          const empty = document.createElement('p'); empty.className = 'history-empty-message'; empty.textContent = 'You have no reservations yet. Book your stay to see it here.'; list.appendChild(empty); return;
        }
        bookings.slice(0, 5).forEach(booking => {
          const room = this.f.bookings.roomFor({ roomType: booking.room?.roomType?.typeName || 'deluxe' });
          const card = document.createElement('div'); card.className = 'reservation-card';
          const imageWrap = document.createElement('div'); imageWrap.className = 'reservation-image'; const image = document.createElement('img'); image.src = room.image; image.alt = room.name; imageWrap.appendChild(image);
          const details = document.createElement('div'); details.className = 'reservation-details';
          const statusText = booking.bookingStatus === 'CheckedIn' ? 'CHECKED-IN' : (booking.bookingStatus === 'CheckedOut' ? 'COMPLETED' : booking.bookingStatus.toUpperCase());
          const status = document.createElement('span'); status.className = `reservation-status ${booking.bookingStatus === 'CheckedOut' ? 'completed-status' : 'upcoming-status'}`; status.textContent = statusText;
          const heading = document.createElement('h3'); heading.textContent = booking.room?.roomType?.typeName || room.name;
          const reference = document.createElement('p'); reference.textContent = `Booking Reference: ${booking.bookingReference}`;
          const meta = document.createElement('div'); meta.className = 'reservation-meta';
          const checkIn = document.createElement('span'); checkIn.textContent = `Check-in: ${this.f.bookings.formatBookingDate(booking.checkInDate)}`;
          const checkOut = document.createElement('span'); checkOut.textContent = `Check-out: ${this.f.bookings.formatBookingDate(booking.checkOutDate)}`; meta.append(checkIn, checkOut);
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

  populateGuestIdentity(): void {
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

}
