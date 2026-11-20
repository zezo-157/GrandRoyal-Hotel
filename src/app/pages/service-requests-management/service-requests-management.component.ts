import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-service-requests-management-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './service-requests-management.component.html'
})
export class ServiceRequestsManagementPageComponent extends PageBase {
  protected override readonly pageTitle = 'Service Requests Management | Grand Royal Hotel';
}
