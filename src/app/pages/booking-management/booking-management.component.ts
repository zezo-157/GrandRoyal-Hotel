import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-booking-management-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './booking-management.component.html'
})
export class BookingManagementPageComponent extends PageBase {
  protected override readonly pageTitle = 'Booking Management | Grand Royal Hotel';
}
