import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-presidential-details-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './presidential-details.component.html'
})
export class PresidentialDetailsPageComponent extends PageBase {
  protected override readonly pageTitle = 'Presidential Details | Grand Royal Hotel';
}
