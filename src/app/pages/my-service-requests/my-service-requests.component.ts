import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-my-service-requests-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './my-service-requests.component.html'
})
export class MyServiceRequestsPageComponent extends PageBase {
  protected override readonly pageTitle = 'My Service Requests | Grand Royal Hotel';
}
