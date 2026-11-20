import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-booking-details-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './booking-details.component.html'
})
export class BookingDetailsPageComponent extends PageBase {
  protected override readonly pageTitle = 'Booking Details | Grand Royal Hotel';
}
