import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-executive-details-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './executive-details.component.html'
})
export class ExecutiveDetailsPageComponent extends PageBase {
  protected override readonly pageTitle = 'Executive Details | Grand Royal Hotel';
}
