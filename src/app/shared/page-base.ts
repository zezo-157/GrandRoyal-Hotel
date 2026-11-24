import { AfterViewInit, Directive, HostListener, OnInit } from '@angular/core';
import { createFeatures } from '../features';

/**
 * Base of every page component. It only wires browser events to the feature classes in `src/app/features`
 * (bookings, reception, rooms, staff, operations, admin, guest, account) and runs their loaders once the page is ready.
 */
@Directive()
export abstract class PageBase implements OnInit, AfterViewInit {
  protected readonly f = createFeatures();
  protected readonly pageTitle: string = 'Grand Royal Hotel';

  ngOnInit(): void {
    document.title = this.pageTitle;
    document.documentElement.classList.add('has-js');
  }

  ngAfterViewInit(): void {
    this.f.ui.validateDateFields();
    this.f.ui.validatePasswordConfirmation();
    this.f.ui.applyTableFilters();
    this.f.bookings.loadGuestBookings();
    this.f.guest.loadGuestDashboard();
    this.f.bookings.loadAdminBookings();
    this.f.rooms.loadAdminRooms();
    this.f.staff.loadAdminStaff();
    this.f.bookings.populateBookingDetails();
    this.f.bookings.loadBookingDetailsFromApi();
    this.f.bookings.populateModifyBooking();
    this.f.bookings.populateCancelBooking();
    this.f.bookings.restoreAdminBookingDemoRows();
    this.f.operations.loadGuestServiceRequests();
    this.f.operations.loadAdminServiceRequests();
    this.f.operations.loadAdminMaintenanceIssues();
    this.f.operations.loadAssignedCleaningTasks();
    this.f.operations.loadAssignedServiceRequests();
    this.f.operations.loadMyMaintenanceIssues();
    this.f.staff.populateStaffIdentity();
    this.f.guest.populateGuestIdentity();
    this.f.admin.populateAdminIdentity();
    this.f.reception.populateReceptionIdentity();
    this.f.account.loadNationalityOptions();
    this.f.bookings.loadBookingRoomTypes();
    this.f.bookings.loadAdminBookingRoomTypes();
    this.f.admin.loadAdminPolicies();
    this.f.admin.loadAdminDashboardStats();
    this.f.reception.loadAdminInvoices();
    this.f.rooms.loadPublicRoomTypes();
    this.f.bookings.populateBookingSearchFromQuery();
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
    this.f.ui.validateDateFields();
    if (!form.checkValidity()) {
      form.reportValidity();
      event.preventDefault();
      return;
    }

    // The homepage has a compact availability form, not the full guest booking form.
    const features = [this.f.bookings, this.f.account, this.f.rooms, this.f.staff, this.f.operations, this.f.admin, this.f.guest];
    for (const feature of features) if (feature.submit(event, form)) return;

    // A form nobody owns: do not let the browser reload the page.
    event.preventDefault();
    this.f.ui.notify('This form is not connected to the hotel server.');
  }

  @HostListener('input', ['$event'])
  handleInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === 'search') this.f.ui.applyTableFilters();
    this.f.ui.checkPasswordConfirmation();
    this.f.ui.validateDateFields();
  }

  @HostListener('change', ['$event'])
  handleChange(event: Event): void {
    this.f.ui.applyTableFilters();
    this.f.ui.validateDateFields();
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.id === 'new-room-type') this.f.rooms.updateRoomTypeFields(target);
    if (target instanceof HTMLSelectElement && target.id === 'price-room-type') this.f.rooms.updateRoomTypePriceField(target);
  }

  @HostListener('click', ['$event'])
  handlePageClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const features = [this.f.reception, this.f.operations, this.f.rooms, this.f.staff, this.f.admin, this.f.bookings];
    for (const feature of features) if (feature.click(event, target)) return;
  }
}
