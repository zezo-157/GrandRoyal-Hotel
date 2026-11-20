import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-invoice-management-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './invoice-management.component.html'
})
export class InvoiceManagementPageComponent extends PageBase {
  protected override readonly pageTitle = 'Invoice Management | Grand Royal Hotel';
}
