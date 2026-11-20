import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-cancel-booking-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './cancel-booking.component.html'
})
export class CancelBookingPageComponent extends PageBase {
  protected override readonly pageTitle = 'Cancel Booking | Grand Royal Hotel';
}
