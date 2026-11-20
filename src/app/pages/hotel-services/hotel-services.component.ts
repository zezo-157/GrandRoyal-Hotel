import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-hotel-services-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './hotel-services.component.html'
})
export class HotelServicesPageComponent extends PageBase {
  protected override readonly pageTitle = 'Hotel Services | Grand Royal Hotel';
}
