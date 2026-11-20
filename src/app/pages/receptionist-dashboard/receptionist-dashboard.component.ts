import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-receptionist-dashboard-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './receptionist-dashboard.component.html'
})
export class ReceptionistDashboardPageComponent extends PageBase {
  protected override readonly pageTitle = 'Receptionist Dashboard | Grand Royal Hotel';
}
