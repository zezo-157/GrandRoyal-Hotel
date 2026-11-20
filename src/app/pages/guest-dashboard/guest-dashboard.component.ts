import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-guest-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './guest-dashboard.component.html'
})
export class GuestDashboardPageComponent extends PageBase {
  protected override readonly pageTitle = 'Guest Dashboard | Grand Royal Hotel';
}
