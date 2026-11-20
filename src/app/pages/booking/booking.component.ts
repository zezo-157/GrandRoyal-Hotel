import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-booking-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './booking.component.html'
})
export class BookingPageComponent extends PageBase {
  protected override readonly pageTitle = 'Booking | Grand Royal Hotel';
}
