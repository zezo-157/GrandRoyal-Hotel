import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-booking-history-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './booking-history.component.html'
})
export class BookingHistoryPageComponent extends PageBase {
  protected override readonly pageTitle = 'Booking History | Grand Royal Hotel';
}
