import { FeatureBase } from './feature-base';
import { Booking, Invoice } from '../core/models/hotel-api.contract';

/** Front desk: check-in, check-out, invoices. */
export class ReceptionFeature extends FeatureBase {
  /** Returns true when a button of this feature was clicked and handled. */
  click(event: MouseEvent, target: Element): boolean {
    const invoiceLookup = target.closest<HTMLButtonElement>('.invoice-create-btn');
    const invoiceView = target.closest<HTMLButtonElement>('.invoice-view-btn[data-booking-reference]');
    if (invoiceLookup || invoiceView) { this.click0(event, target, invoiceLookup, invoiceView); return true; }
    const receptionCheckIn = target.closest<HTMLButtonElement>('.reception-action.check-in');
    if (receptionCheckIn) { this.click1(event, target, receptionCheckIn); return true; }
    const receptionCheckOut = target.closest<HTMLButtonElement>('.reception-action.check-out');
    if (receptionCheckOut) { this.click2(event, target, receptionCheckOut); return true; }
    return false;
  }

  private click0(event: MouseEvent, target: Element, invoiceLookup: HTMLButtonElement | null, invoiceView: HTMLButtonElement | null): void {
    const reference = invoiceView?.dataset['bookingReference'] || window.prompt('Enter the booking reference for the invoice:')?.trim().replace(/^#/, '') || '';
    if (reference) this.loadInvoiceByReference(reference);
    return;
  }

  private click1(event: MouseEvent, target: Element, receptionCheckIn: HTMLButtonElement): void {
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

  private click2(event: MouseEvent, target: Element, receptionCheckOut: HTMLButtonElement): void {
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

  loadAdminInvoices(): void {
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
        if (!invoices.length) this.f.ui.renderTableMessage(tbody, 9, 'No invoices have been issued yet.');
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
        this.f.ui.renderTableMessage(tbody, 9, 'Live invoice records could not be loaded. Check the hotel API connection.');
      }
    });
  }

  loadInvoiceByReference(reference: string): void {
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

  populateReceptionIdentity(): void {
    if (!document.querySelector('.reception-welcome')) return;
    const user = this.authSession.currentUser;
    const heading = document.querySelector<HTMLElement>('.reception-welcome h2');
    if (heading && user) heading.textContent = `Welcome, ${user.fullName}`;
    const date = document.querySelector<HTMLElement>('.reception-date strong');
    if (date) date.textContent = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  }

}
