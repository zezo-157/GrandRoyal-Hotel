import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-modify-booking-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './modify-booking.component.html'
})
export class ModifyBookingPageComponent extends PageBase {
  protected override readonly pageTitle = 'Modify Booking | Grand Royal Hotel';
}
