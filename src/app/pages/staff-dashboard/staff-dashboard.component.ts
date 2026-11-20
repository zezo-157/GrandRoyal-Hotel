import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-staff-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './staff-dashboard.component.html'
})
export class StaffDashboardPageComponent extends PageBase {
  protected override readonly pageTitle = 'Staff Dashboard | Grand Royal Hotel';
}
