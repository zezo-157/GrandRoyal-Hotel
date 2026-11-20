import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-staff-management-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './staff-management.component.html'
})
export class StaffManagementPageComponent extends PageBase {
  protected override readonly pageTitle = 'Staff Management | Grand Royal Hotel';
}
