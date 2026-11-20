import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-policy-management-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './policy-management.component.html'
})
export class PolicyManagementPageComponent extends PageBase {
  protected override readonly pageTitle = 'Policy Management | Grand Royal Hotel';
}
