import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PageBase } from '../../shared/page-base';

@Component({
  selector: 'app-room-management-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './room-management.component.html'
})
export class RoomManagementPageComponent extends PageBase {
  protected override readonly pageTitle = 'Room Management | Grand Royal Hotel';
}
