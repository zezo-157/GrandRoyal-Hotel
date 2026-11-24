import { FeatureBase } from './feature-base';
import { roleForDepartment, departmentForRole } from './shared';

/** Admin staff management and the staff identity banner. */
export class StaffFeature extends FeatureBase {
  /** Returns true when one of this feature's forms was handled. */
  submit(event: Event, form: HTMLFormElement): boolean {
    if (form.classList.contains('staff-add-form')) { this.submit0(event, form); return true; }
    return false;
  }

  private submit0(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const value = (selector: string) => form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector)?.value?.trim() ?? '';
    const command = { fullName: value('#staff-full-name'), email: value('#staff-email-address'), phone: value('#staff-phone-number'), role: roleForDepartment(value('#staff-department')), position: value('#staff-position'), employmentStatus: value('#staff-employment-status') };
    const staffId = Number(form.dataset['staffId'] || 0);
    const request = staffId > 0 ? this.hotelApi.updateStaff(staffId, command) : this.hotelApi.createStaff(command);
    request.subscribe({
      next: (saved) => {
        const temp = (saved.data as { temporaryPassword?: string }).temporaryPassword;
        if (temp) this.showSecret('Employee created', `Give ${command.fullName} this temporary password. It is shown only once; they should change it after the first sign-in.`, temp);
        form.reset(); delete form.dataset['staffId'];
        const heading = document.querySelector<HTMLElement>('.staff-form-heading h2'); if (heading) heading.textContent = 'Add New Employee';
        const submit = form.querySelector<HTMLButtonElement>('.staff-submit-btn'); if (submit) submit.textContent = 'ADD EMPLOYEE';
        this.loadAdminStaff(); this.notify(staffId > 0 ? 'Staff record updated.' : 'Staff member created.');
      },
      error: () => this.notify('Staff record could not be saved. The email may already be in use.')
    });
    return;
  }

  /** Returns true when a button of this feature was clicked and handled. */
  click(event: MouseEvent, target: Element): boolean {
    const staffResetButton = target.closest<HTMLButtonElement>('.staff-reset-btn');
    if (staffResetButton) { this.click0(event, target, staffResetButton); return true; }
    const staffDeactivateButton = target.closest<HTMLButtonElement>('.staff-delete-btn');
    if (staffDeactivateButton) { this.click1(event, target, staffDeactivateButton); return true; }
    const staffEditButton = target.closest<HTMLButtonElement>('.staff-edit-btn');
    if (staffEditButton) { this.click2(event, target, staffEditButton); return true; }
    return false;
  }

  private click0(event: MouseEvent, target: Element, staffResetButton: HTMLButtonElement): void {
    const staffId = Number(staffResetButton.dataset['staffId'] || 0);
    if (!staffId || !window.confirm('Create a new temporary password for this employee? Their current password and sessions stop working.')) return;
    this.hotelApi.resetStaffPassword(staffId).subscribe({
      next: (r) => this.showSecret('New temporary password', 'Give this to the employee. It is shown only once.', r.data.temporaryPassword),
      error: () => this.notify('Password could not be reset.')
    });
    return;
  }

  private click1(event: MouseEvent, target: Element, staffDeactivateButton: HTMLButtonElement): void {
    const staffId = Number(staffDeactivateButton.dataset['staffId'] || 0);
    if (!staffId) { this.notify('This is sample staff data. It can be managed after the staff list is loaded from the API.'); return; }
    if (!window.confirm('Deactivate this staff account?')) return;
    this.hotelApi.updateStaff(staffId, { employmentStatus: 'Inactive' }).subscribe({ next: () => { this.notify('Staff account deactivated.'); this.loadAdminStaff(); }, error: () => this.notify('Staff account could not be deactivated.') });
    return;
  }

  private click2(event: MouseEvent, target: Element, staffEditButton: HTMLButtonElement): void {
    const staffId = Number(staffEditButton.dataset['staffId'] || 0);
    if (!staffId) { this.notify('This is sample staff data. Load staff records from the API before editing.'); return; }
    const form = document.querySelector<HTMLFormElement>('.staff-add-form'); if (!form) return;
    this.hotelApi.getStaff().subscribe({
      next: (response) => {
        const staff = response.data.find(item => item.staffId === staffId); if (!staff) { this.notify('Staff record was not found.'); return; }
        const department = departmentForRole(staff.role); const position = staff.position ?? ''; form.dataset['staffId'] = String(staff.staffId);
        const set = (selector: string, value: string) => { const field = form.querySelector<HTMLInputElement | HTMLSelectElement>(selector); if (field) field.value = value; };
        set('#staff-full-name', staff.fullName); set('#staff-email-address', staff.email); set('#staff-phone-number', staff.phone); set('#staff-department', department); set('#staff-position', position || ''); set('#staff-employment-status', staff.employmentStatus);
        const heading = document.querySelector<HTMLElement>('.staff-form-heading h2'); if (heading) heading.textContent = 'Edit Employee';
        const submit = form.querySelector<HTMLButtonElement>('.staff-submit-btn'); if (submit) submit.textContent = 'UPDATE EMPLOYEE';
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
      error: () => this.notify('Staff details could not be loaded from the server.')
    });
    return;
  }

  loadAdminStaff(): void {
    const managementBody = document.querySelector<HTMLTableSectionElement>('.staff-management-table tbody');
    const overviewBody = document.querySelector<HTMLTableSectionElement>('#staff .admin-staff-overview-table tbody');
    if (!managementBody && !overviewBody) return;
    this.hotelApi.getStaff().subscribe({
      next: response => {
        const activeCount = response.data.filter(staff => staff.employmentStatus.toLowerCase() === 'active').length;
        const count = document.querySelector<HTMLElement>('#staff .admin-count'); if (count) count.textContent = `${activeCount} ACTIVE EMPLOYEES`;
        const staffStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(4) h3');
        if (staffStat) staffStat.textContent = String(activeCount);
        const cleaningStaffSelect = document.querySelector<HTMLSelectElement>('#cleaning-staff-id');
        if (cleaningStaffSelect) {
          cleaningStaffSelect.replaceChildren(new Option('Select housekeeping staff', ''));
          const housekeepingStaff = response.data.filter(staff => staff.employmentStatus.toLowerCase() === 'active' && /housekeep|cleaning|room attendant/i.test(staff.role));
          housekeepingStaff.forEach(staff => cleaningStaffSelect.add(new Option(`${staff.fullName} — ${staff.role}`, String(staff.staffId))));
          if (!housekeepingStaff.length) cleaningStaffSelect.add(new Option('No active housekeeping staff found', ''));
        }
        if (managementBody) {
          managementBody.replaceChildren();
          if (!response.data.length) this.f.ui.renderTableMessage(managementBody, 7, 'No staff records found.');
          response.data.forEach(staff => {
            const department = departmentForRole(staff.role); const position = staff.position; const row = document.createElement('tr');
            [staff.fullName, staff.email, department || staff.role, position || '—', 'Not tracked in ERD'].forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const status = document.createElement('span'); status.className = `staff-status ${staff.employmentStatus.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; status.textContent = staff.employmentStatus; statusCell.appendChild(status); row.appendChild(statusCell);
            const actions = document.createElement('td'); const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'staff-edit-btn'; edit.textContent = 'Edit'; edit.dataset['staffId'] = String(staff.staffId); const deactivate = document.createElement('button'); deactivate.type = 'button'; deactivate.className = 'staff-delete-btn'; deactivate.textContent = 'Deactivate'; deactivate.dataset['staffId'] = String(staff.staffId); const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'staff-reset-btn'; reset.textContent = 'Reset password'; reset.dataset['staffId'] = String(staff.staffId); actions.append(edit, reset, deactivate); row.appendChild(actions); managementBody.appendChild(row);
          });
        }
        if (overviewBody) {
          overviewBody.replaceChildren();
          if (!response.data.length) this.f.ui.renderTableMessage(overviewBody, 6, 'No staff records found.');
          response.data.slice(0, 5).forEach(staff => {
            const department = departmentForRole(staff.role); const position = staff.position; const row = document.createElement('tr');
            [`#ST-${staff.staffId}`, staff.fullName, department || staff.role, position || '—', '—'].forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
            const statusCell = document.createElement('td'); const tag = document.createElement('span'); tag.className = `admin-status ${staff.employmentStatus.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; tag.textContent = staff.employmentStatus; statusCell.appendChild(tag); row.appendChild(statusCell); overviewBody.appendChild(row);
          });
        }
      },
      error: () => {
        if (managementBody) this.f.ui.renderTableMessage(managementBody, 7, 'Live staff data could not be loaded. Check the hotel API connection.');
        if (overviewBody) this.f.ui.renderTableMessage(overviewBody, 6, 'Live staff data could not be loaded.');
        const staffStat = document.querySelector<HTMLElement>('.admin-stats-grid .admin-stat-card:nth-child(4) h3');
        if (staffStat) staffStat.textContent = 'Unavailable';
        const cleaningStaffSelect = document.querySelector<HTMLSelectElement>('#cleaning-staff-id');
        if (cleaningStaffSelect) cleaningStaffSelect.replaceChildren(new Option('Staff unavailable — connect the hotel API', ''));
      }
    });
  }

  populateStaffIdentity(): void {
    const user = this.authSession.currentUser;
    if (!user || !document.querySelector('.staff-welcome')) return;
    const heading = document.querySelector<HTMLElement>('.staff-welcome h2');
    if (heading) heading.textContent = `Welcome back, ${user.fullName}`;
    const role = document.querySelector<HTMLElement>('.staff-role strong');
    if (role) role.textContent = user.roles.join(' / ') || 'Hotel Staff';
  }

}
