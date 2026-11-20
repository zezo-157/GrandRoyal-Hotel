import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-room-details-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './room-details.component.html'
})
export class RoomDetailsPageComponent extends PageBase {
  protected override readonly pageTitle = 'Room Details | Grand Royal Hotel';
}
