import { FeatureBase } from './feature-base';
import { Booking, IssueStatus, RequestStatus } from '../core/models/hotel-api.contract';

/** Housekeeping tasks, maintenance issues, guest service requests. */
export class OperationsFeature extends FeatureBase {
  /** Returns true when one of this feature's forms was handled. */
  submit(event: Event, form: HTMLFormElement): boolean {
    if (form.classList.contains('maintenance-report-form')) { this.submit0(event, form); return true; }
    if (form.querySelector('#service-type')) { this.submit1(event, form); return true; }
    if (form.classList.contains('cleaning-task-form')) { this.submit2(event, form); return true; }
    return false;
  }

  private submit0(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const roomId = Number(form.querySelector<HTMLInputElement>('#maintenance-room-id')?.value || 0);
    const description = form.querySelector<HTMLTextAreaElement>('#maintenance-description')?.value.trim() ?? '';
    const priority = form.querySelector<HTMLSelectElement>('#maintenance-priority')?.value ?? '';
    const staffInput = form.querySelector<HTMLInputElement>('#maintenance-staff-id')?.value.trim() ?? '';
    const assignedStaffId = staffInput ? Number(staffInput) : undefined;
    if (!Number.isInteger(roomId) || roomId <= 0 || !description || !['Low', 'Medium', 'High'].includes(priority) || (assignedStaffId !== undefined && (!Number.isInteger(assignedStaffId) || assignedStaffId <= 0))) {
      this.notify('Enter a valid room ID, issue description, priority, and optional positive staff ID.'); return;
    }
    this.hotelApi.reportMaintenanceIssue({ roomId, description, priority, ...(assignedStaffId ? { assignedStaffId } : {}) }).subscribe({
      next: (response) => {
        const grid = document.querySelector<HTMLElement>('.staff-maintenance-grid');
        if (grid) {
          const card = document.createElement('div'); card.className = 'staff-maintenance-item';
          const meta = document.createElement('div'); const id = document.createElement('span'); id.className = 'maintenance-id'; id.textContent = `#MI-${response.data.issueId}`;
          const priorityTag = document.createElement('span'); priorityTag.className = `staff-priority ${priority.toLowerCase()}`; priorityTag.textContent = `${priority} Priority`; meta.append(id, priorityTag);
          const heading = document.createElement('h3'); heading.textContent = description;
          const room = document.createElement('p'); room.textContent = `Room ID: ${roomId}`;
          const status = document.createElement('span'); status.className = 'staff-status pending'; status.textContent = 'Open';
          card.append(meta, heading, room, status); grid.prepend(card);
        }
        this.notify('Maintenance issue reported to the hotel server. The room status will be managed by the backend.');
        form.reset();
      },
      error: () => this.notify('The maintenance issue could not be reported. Check the room ID and staff permissions.')
    });
    return;
  }

  private submit1(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
    this.hotelApi.createServiceRequest({ bookingReference: value('#booking-reference'), requestType: value('#service-type'), description: value('#request-description') }).subscribe({
      next: () => { this.notify('Your service request was submitted to the hotel server.'); form.reset(); },
      error: () => this.notify('The service request could not be submitted. Check the booking reference and confirm that the hotel API is running.')
    });
    return;
  }

  private submit2(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const roomId = Number(form.querySelector<HTMLSelectElement>('#cleaning-room-id')?.value || 0);
    const staffId = Number(form.querySelector<HTMLSelectElement>('#cleaning-staff-id')?.value || 0);
    const scheduledAt = form.querySelector<HTMLInputElement>('#cleaning-scheduled-at')?.value || '';
    const scheduledDate = new Date(scheduledAt);
    if (!Number.isInteger(roomId) || roomId <= 0 || !Number.isInteger(staffId) || staffId <= 0 || !scheduledAt || Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() < Date.now() - 60_000) {
      this.notify('Select a room, an assigned staff member, and a valid future cleaning date and time.');
      return;
    }
    this.hotelApi.createCleaningTask({ roomId, staffId, scheduledAt: scheduledDate.toISOString() }).subscribe({
      next: (response) => {
        this.notify(`Cleaning task #${response.data.taskId} was assigned successfully.`);
        form.reset();
      },
      error: () => this.notify('The cleaning task could not be assigned. Check the room, staff assignment, and admin API permissions.')
    });
    return;
  }

  /** Returns true when a button of this feature was clicked and handled. */
  click(event: MouseEvent, target: Element): boolean {
    const completeTaskButton = target.closest<HTMLButtonElement>('.task-complete-btn[data-task-id]');
    if (completeTaskButton) { this.click0(event, target, completeTaskButton); return true; }
    const staffServiceAction = target.closest<HTMLButtonElement>('.staff-service-action-btn[data-request-id]');
    if (staffServiceAction) { this.click1(event, target, staffServiceAction); return true; }
    const serviceAction = target.closest<HTMLButtonElement>('.service-action-btn[data-request-id]');
    if (serviceAction) { this.click2(event, target, serviceAction); return true; }
    const maintenanceAction = target.closest<HTMLButtonElement>('.maintenance-action-btn[data-issue-id]');
    if (maintenanceAction) { this.click3(event, target, maintenanceAction); return true; }
    return false;
  }

  private click0(event: MouseEvent, target: Element, completeTaskButton: HTMLButtonElement): void {
    const taskId = Number(completeTaskButton.dataset['taskId']);
    if (!Number.isInteger(taskId) || taskId <= 0) return;
    if (!window.confirm('Confirm that cleaning is complete and the required room inspection has passed? The backend will only release the room after this confirmation.')) return;
    this.hotelApi.completeCleaningTask(taskId, { inspectionPassed: true }).subscribe({
      next: () => { this.notify('Cleaning task completed and inspection result recorded.'); this.loadAssignedCleaningTasks(); },
      error: () => this.notify('The task could not be completed. The room will not be marked available.')
    });
    return;
  }

  private click1(event: MouseEvent, target: Element, staffServiceAction: HTMLButtonElement): void {
    const requestId = Number(staffServiceAction.dataset['requestId'] || 0);
    const currentStatus = staffServiceAction.dataset['status'] || 'Pending';
    const statusOptions: RequestStatus[] = ['Pending', 'Assigned', 'InProgress', 'Completed'];
    const selectedStatus = window.prompt(`Update your assigned request (${statusOptions.join(', ')}):`, currentStatus);
    if (!selectedStatus || !statusOptions.includes(selectedStatus as RequestStatus) || !Number.isInteger(requestId) || requestId <= 0) { this.notify('No valid service-request update was submitted.'); return; }
    this.hotelApi.updateServiceRequest(requestId, { status: selectedStatus as RequestStatus }).subscribe({
      next: () => { this.notify('Your assigned service request was updated.'); this.loadAssignedServiceRequests(); },
      error: () => this.notify('The request could not be updated. The server may require that it is assigned to your account.')
    });
    return;
  }

  private click2(event: MouseEvent, target: Element, serviceAction: HTMLButtonElement): void {
    const requestId = Number(serviceAction.dataset['requestId']);
    const row = serviceAction.closest('tr');
    const currentStatusText = row?.cells[6]?.textContent?.trim() || 'Pending';
    const currentStatus = currentStatusText === 'In Progress' ? 'InProgress' : currentStatusText;
    const statusOptions: RequestStatus[] = ['Pending', 'Assigned', 'InProgress', 'Completed', 'Cancelled'];
    const selectedStatus = window.prompt(`Set service request status (${statusOptions.join(', ')}):`, currentStatus);
    if (!selectedStatus || !statusOptions.includes(selectedStatus as RequestStatus)) { this.notify('No valid service-request status was selected.'); return; }
    const existingStaffMatch = row?.cells[5]?.textContent?.match(/Staff #([0-9]+)/);
    const existingStaffId = existingStaffMatch ? Number(existingStaffMatch[1]) : null;
    this.hotelApi.getStaff().subscribe({
      next: staffResponse => {
        const activeStaff = staffResponse.data.filter(staff => staff.employmentStatus.toLowerCase() === 'active');
        const staffList = activeStaff.map(staff => `${staff.staffId}: ${staff.fullName} (${staff.role})`).join('\n');
        const staffInput = window.prompt(`Enter an active staff ID, or 0 to unassign:\n${staffList}`, existingStaffId ? String(existingStaffId) : '');
        if (staffInput === null) return;
        const assignedStaffId = staffInput.trim() === '' ? existingStaffId : Number(staffInput);
        if (assignedStaffId !== null && assignedStaffId !== 0 && (!Number.isInteger(assignedStaffId) || !activeStaff.some(staff => staff.staffId === assignedStaffId))) { this.notify('Choose an active staff ID from the server list.'); return; }
        this.hotelApi.updateServiceRequest(requestId, { status: selectedStatus as RequestStatus, assignedStaffId: assignedStaffId === 0 ? null : assignedStaffId }).subscribe({
          next: () => { this.notify('Service request updated on the hotel server.'); this.loadAdminServiceRequests(); },
          error: () => this.notify('Service request update failed. Check staff permissions and API connection.')
        });
      },
      error: () => this.notify('Active staff list could not be loaded. The service request was not changed.')
    });
    return;
  }

  private click3(event: MouseEvent, target: Element, maintenanceAction: HTMLButtonElement): void {
    const issueId = Number(maintenanceAction.dataset['issueId']);
    const statusOptions: IssueStatus[] = ['Open', 'Assigned', 'InProgress', 'Resolved', 'Closed'];
    const selectedStatus = window.prompt(`Set issue status (${statusOptions.join(', ')}):`, maintenanceAction.dataset['status'] || 'Open');
    if (!selectedStatus || !statusOptions.includes(selectedStatus as IssueStatus)) { this.notify('No valid maintenance status was selected.'); return; }
    const priority = window.prompt('Priority (Low, Medium, High):', maintenanceAction.dataset['priority'] || 'Medium')?.trim() ?? '';
    if (!['Low', 'Medium', 'High'].includes(priority)) { this.notify('Select Low, Medium, or High priority.'); return; }
    const existingAssignedId = Number(maintenanceAction.dataset['assignedStaffId'] || 0) || null;
    this.hotelApi.getStaff().subscribe({
      next: staffResponse => {
        const maintenanceStaff = staffResponse.data.filter(staff => staff.employmentStatus.toLowerCase() === 'active' && /maintenance|engineering|technician/i.test(staff.role));
        const staffList = maintenanceStaff.map(staff => `${staff.staffId}: ${staff.fullName} (${staff.role})`).join('\n');
        const staffInput = window.prompt(`Enter an active maintenance staff ID, or 0 to unassign:\n${staffList}`, existingAssignedId ? String(existingAssignedId) : '');
        if (staffInput === null) return;
        const assignedStaffId = staffInput.trim() === '' ? existingAssignedId : Number(staffInput);
        if (assignedStaffId !== null && assignedStaffId !== 0 && (!Number.isInteger(assignedStaffId) || !maintenanceStaff.some(staff => staff.staffId === assignedStaffId))) { this.notify('Choose an active maintenance staff ID from the server list.'); return; }
        this.hotelApi.updateMaintenanceIssue(issueId, { status: selectedStatus as IssueStatus, priority, assignedStaffId: assignedStaffId === 0 ? null : assignedStaffId }).subscribe({
          next: () => { this.notify('Maintenance issue updated on the hotel server.'); this.loadAdminMaintenanceIssues(); },
          error: () => this.notify('Maintenance update failed. Check staff permissions and API connection.')
        });
      },
      error: () => this.notify('Maintenance staff list could not be loaded. The issue was not changed.')
    });
    return;
  }

  loadGuestServiceRequests(): void {
    const tbody = document.querySelector<HTMLTableSectionElement>('.requests-table tbody');
    if (!tbody) return;
    this.hotelApi.getMyServiceRequests().subscribe({
      next: (response) => {
        tbody.replaceChildren();
        if (!response.data.length) { const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 6; cell.textContent = 'No service requests found.'; row.appendChild(cell); tbody.appendChild(row); }
        response.data.forEach(request => {
          const status = request.status === 'InProgress' ? 'In Progress' : request.status;
          this.f.ui.appendStatusRow(tbody, [`#${request.requestId}`, request.requestType, `Booking #${request.bookingId}`, new Date(request.requestedAt).toLocaleDateString(), 'As requested'], status, 'request-status');
        });
        const stats = document.querySelectorAll<HTMLElement>('.request-stat-card h3');
        if (stats.length >= 4) {
          const statuses = response.data.map(item => item.status);
          [response.data.length, statuses.filter(x => x === 'Pending').length, statuses.filter(x => x === 'InProgress' || x === 'Assigned').length, statuses.filter(x => x === 'Completed').length].forEach((count, index) => { stats[index].textContent = String(count).padStart(2, '0'); });
        }
      },
      error: () => { this.f.ui.renderTableMessage(tbody, 6, 'Live service requests could not be loaded.'); document.querySelectorAll<HTMLElement>('.request-stat-card h3').forEach(node => node.textContent = '—'); }
    });
  }

  loadAdminServiceRequests(): void {
    const managementBody = document.querySelector<HTMLTableSectionElement>('.service-admin-table tbody');
    const overviewBody = document.querySelector<HTMLTableSectionElement>('#services .admin-service-overview-table tbody');
    if (!managementBody && !overviewBody) return;
    this.hotelApi.getAdminServiceRequests().subscribe({
      next: response => {
        const count = document.querySelector<HTMLElement>('#services .admin-count'); if (count) count.textContent = `${response.data.length} REQUESTS`;
        const pendingCount = response.data.filter(request => !['Completed', 'Cancelled'].includes(request.status)).length;
        const serviceStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(5) h3');
        if (serviceStat) serviceStat.textContent = String(pendingCount);
        if (managementBody) {
          managementBody.replaceChildren();
          if (!response.data.length) this.f.ui.renderTableMessage(managementBody, 8, 'No service requests found.');
          response.data.forEach(request => {
            const row = document.createElement('tr'); const statusText = request.status === 'InProgress' ? 'In Progress' : request.status;
            const assigned = request.assignedStaffId ? `Staff #${request.assignedStaffId}` : 'Unassigned';
            const values = [`#SR-${request.requestId}`, request.guest?.fullName || `Guest #${request.guestId}`, request.room?.roomNumber || '—', request.requestType, assigned, new Date(request.requestedAt).toLocaleDateString()];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const status = document.createElement('span'); status.className = `service-status ${statusText === 'In Progress' ? 'progress' : statusText.toLowerCase()}`; status.textContent = statusText; statusCell.appendChild(status); row.appendChild(statusCell);
            const actionCell = document.createElement('td'); const button = document.createElement('button'); button.type = 'button'; button.className = 'service-action-btn'; button.textContent = 'Update'; button.dataset['requestId'] = String(request.requestId); actionCell.appendChild(button); row.appendChild(actionCell); managementBody.appendChild(row);
          });
        }
        if (overviewBody) {
          overviewBody.replaceChildren();
          if (!response.data.length) this.f.ui.renderTableMessage(overviewBody, 6, 'No service requests found.');
          response.data.slice(0, 5).forEach(request => {
            const row = document.createElement('tr'); const statusText = request.status === 'InProgress' ? 'In Progress' : request.status;
            const values = [`#SR-${request.requestId}`, request.guest?.fullName || `Guest #${request.guestId}`, request.room?.roomNumber || '—', request.requestType, request.assignedStaffId ? `Staff #${request.assignedStaffId}` : 'Unassigned'];
            values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const tag = document.createElement('span'); tag.className = `admin-status ${statusText === 'In Progress' ? 'confirmed' : statusText.toLowerCase()}`; tag.textContent = statusText; statusCell.appendChild(tag); row.appendChild(statusCell); overviewBody.appendChild(row);
          });
        }
      },
      error: () => {
        if (managementBody) this.f.ui.renderTableMessage(managementBody, 8, 'Live service requests could not be loaded.');
        if (overviewBody) this.f.ui.renderTableMessage(overviewBody, 6, 'Live service requests could not be loaded.');
        const serviceStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(5) h3');
        if (serviceStat) serviceStat.textContent = 'Unavailable';
      }
    });
  }

  loadAssignedCleaningTasks(): void {
    const roles = (this.authSession.currentUser?.roles ?? []).map(r => r.toLowerCase());
    if (!roles.some(r => ['housekeeping', 'staff', 'admin'].includes(r))) return;
    const tbody = document.querySelector<HTMLTableSectionElement>('#tasks table tbody');
    if (!tbody) return;
    this.hotelApi.getAssignedCleaningTasks().subscribe({
      next: (response) => {
        tbody.replaceChildren();
        const statValues = [response.data.length, response.data.filter(task => task.status === 'Pending').length, response.data.filter(task => task.status === 'InProgress').length, response.data.filter(task => task.status === 'Completed').length];
        document.querySelectorAll<HTMLElement>('.staff-stats-grid .staff-stat-card h3').forEach((node, index) => { if (statValues[index] !== undefined) node.textContent = String(statValues[index]).padStart(2, '0'); });
        if (!response.data.length) { const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 7; cell.textContent = 'No cleaning tasks are currently assigned.'; row.appendChild(cell); tbody.appendChild(row); }
        response.data.forEach(task => {
          const row = document.createElement('tr');
          const statusText = task.status === 'InProgress' ? 'In Progress' : task.status;
          const values = [`#TK-${task.taskId}`, 'Room cleaning / assigned task', task.roomNumber ? `Room ${task.roomNumber}` : `Room #${task.roomId}`, 'As assigned', new Date(task.scheduledAt).toLocaleString()];
          values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
          const statusCell = document.createElement('td'); const status = document.createElement('span');
          const statusClass = statusText === 'In Progress' ? 'progress' : statusText.toLowerCase();
          status.className = `staff-status ${statusClass}`; status.textContent = statusText; statusCell.appendChild(status); row.appendChild(statusCell);
          const actionCell = document.createElement('td'); const button = document.createElement('button'); button.type = 'button'; button.className = 'task-complete-btn'; button.textContent = task.status === 'Completed' ? 'Completed' : 'Complete & Inspect'; button.dataset['taskId'] = String(task.taskId); button.disabled = task.status === 'Completed'; actionCell.appendChild(button); row.appendChild(actionCell);
          tbody.appendChild(row);
        });
      },
      error: () => { this.f.ui.renderTableMessage(tbody, 7, 'Assigned cleaning tasks could not be loaded. Check the staff API connection.'); document.querySelectorAll<HTMLElement>('.staff-stats-grid .staff-stat-card h3').forEach(node => node.textContent = '—'); }
    });
  }

  loadAssignedServiceRequests(): void {
    const tbody = document.querySelector<HTMLTableSectionElement>('#requests .staff-table tbody');
    if (!tbody) return;
    this.hotelApi.getMyAssignedServiceRequests().subscribe({
      next: response => {
        tbody.replaceChildren();
        const count = document.querySelector<HTMLElement>('#requests .staff-section-count');
        if (count) count.textContent = `${response.data.length} ASSIGNED REQUESTS`;
        if (!response.data.length) {
          const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 7;
          cell.textContent = 'No service requests are currently assigned to your account.'; row.appendChild(cell); tbody.appendChild(row); return;
        }
        response.data.forEach(request => {
          const row = document.createElement('tr');
          const statusText = request.status === 'InProgress' ? 'In Progress' : request.status;
          const statusCell = document.createElement('td'); const status = document.createElement('span');
          status.className = `staff-status ${statusText === 'In Progress' ? 'progress' : statusText.toLowerCase()}`; status.textContent = statusText; statusCell.appendChild(status);
          const values = [`#SR-${request.requestId}`, request.guest?.fullName || `Guest #${request.guestId}`, request.room?.roomNumber || '—', request.requestType, new Date(request.requestedAt).toLocaleDateString()];
          values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
          row.appendChild(statusCell);
          const actionCell = document.createElement('td'); const button = document.createElement('button');
          button.type = 'button'; button.className = 'service-action-btn staff-service-action-btn'; button.dataset['requestId'] = String(request.requestId); button.dataset['status'] = request.status;
          button.textContent = request.status === 'Completed' || request.status === 'Cancelled' ? 'Closed' : 'Update Status';
          button.disabled = request.status === 'Completed' || request.status === 'Cancelled'; actionCell.appendChild(button); row.appendChild(actionCell);
          tbody.appendChild(row);
        });
      },
      error: () => { this.f.ui.renderTableMessage(tbody, 7, 'Assigned service requests are unavailable. Check your account assignment and API connection.'); const count = document.querySelector<HTMLElement>('#requests .staff-section-count'); if (count) count.textContent = 'API UNAVAILABLE'; }
    });
  }

  loadMyMaintenanceIssues(): void {
    const grid = document.querySelector<HTMLElement>('.staff-maintenance-grid');
    if (!grid) return;
    this.hotelApi.getMyMaintenanceIssues().subscribe({
      next: response => {
        grid.replaceChildren();
        if (!response.data.length) { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'No maintenance issues are assigned to or reported by your account.'; grid.appendChild(empty); return; }
        response.data.forEach(issue => {
          const card = document.createElement('div'); card.className = 'staff-maintenance-item';
          const meta = document.createElement('div'); const id = document.createElement('span'); id.className = 'maintenance-id'; id.textContent = `#MI-${issue.issueId}`;
          const priority = document.createElement('span'); priority.className = `staff-priority ${issue.priority.toLowerCase()}`; priority.textContent = `${issue.priority} Priority`; meta.append(id, priority);
          const heading = document.createElement('h3'); heading.textContent = issue.description;
          const room = document.createElement('p'); room.textContent = `Room ID: ${issue.roomId}`;
          const status = document.createElement('span'); status.className = `staff-status ${issue.status.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; status.textContent = issue.status === 'InProgress' ? 'In Progress' : issue.status;
          const assigned = document.createElement('p'); assigned.textContent = issue.assignedStaffId ? `Assigned to staff #${issue.assignedStaffId}` : `Reported by staff #${issue.reportedByStaffId}`;
          card.append(meta, heading, room, status, assigned); grid.appendChild(card);
        });
      },
      error: () => { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Personal maintenance issues could not be loaded.'; grid.replaceChildren(empty); }
    });
  }

  loadAdminMaintenanceIssues(): void {
    const grid = document.querySelector<HTMLElement>('.maintenance-grid');
    if (!grid) return;
    this.hotelApi.getMaintenanceIssues().subscribe({
      next: (response) => {
        grid.replaceChildren();
        if (!response.data.length) { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'No maintenance issues are currently reported.'; grid.appendChild(empty); }
        response.data.forEach(issue => {
          const card = document.createElement('article'); card.className = 'maintenance-card';
          const top = document.createElement('div'); top.className = 'maintenance-card-top';
          const id = document.createElement('span'); id.className = 'maintenance-id'; id.textContent = `#MT${issue.issueId}`;
          const statusText = issue.status === 'InProgress' ? 'In Progress' : issue.status;
          const status = document.createElement('span'); const statusClass = statusText === 'In Progress' || statusText === 'Assigned' ? 'progress' : (statusText === 'Resolved' || statusText === 'Closed' ? 'completed' : statusText.toLowerCase()); status.className = `service-status ${statusClass}`; status.textContent = statusText; top.append(id, status);
          const heading = document.createElement('h3'); heading.textContent = issue.description;
          const room = document.createElement('p'); room.textContent = `Room ID: ${issue.roomId}`;
          const meta = document.createElement('div'); meta.className = 'maintenance-meta';
          const priority = document.createElement('span'); priority.textContent = `Priority: ${issue.priority}`;
          const assigned = document.createElement('span'); assigned.textContent = issue.assignedStaffId ? `Assigned to staff #${issue.assignedStaffId}` : (issue.reportedByStaffId ? `Reported by staff #${issue.reportedByStaffId}` : 'Not assigned'); meta.append(priority, assigned);
          const button = document.createElement('button'); button.type = 'button'; button.className = 'service-action-btn maintenance-action-btn'; button.textContent = 'Update Issue'; button.dataset['issueId'] = String(issue.issueId); button.dataset['status'] = issue.status; button.dataset['priority'] = issue.priority; button.dataset['assignedStaffId'] = issue.assignedStaffId ? String(issue.assignedStaffId) : '';
          card.append(top, heading, room, meta, button); grid.appendChild(card);
        });
      },
      error: () => { const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Live maintenance issues could not be loaded. Check the admin API connection.'; grid.replaceChildren(empty); }
    });
  }

}
