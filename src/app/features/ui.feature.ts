import { FeatureBase } from './feature-base';

/** Shared page behaviour: table filters, date and password-confirmation rules, small table helpers. */
export class UiFeature extends FeatureBase {
  applyTableFilters(): void {
    document.querySelectorAll<HTMLInputElement>('input[type="search"]').forEach((search) => {
      let box: HTMLElement | null = search.parentElement;
      while (box && box !== document.body && !box.querySelector('select')) box = box.parentElement;
      if (!box || box === document.body) return;
      const scope = box.closest('section') ?? document;
      const table = scope.querySelector('table');
      if (!table) return;
      const selects = Array.from(box.querySelectorAll('select'));
      const rows = Array.from(table.querySelectorAll('tbody tr'));
      let empty = table.parentElement?.nextElementSibling as HTMLElement | null;
      if (!empty || !empty.classList.contains('no-results')) {
        empty = document.createElement('p');
        empty.className = 'no-results';
        empty.textContent = 'No matching results found.';
        table.parentElement?.insertAdjacentElement('afterend', empty);
      }
      const query = search.value.trim().toLowerCase();
      let shown = 0;
      rows.forEach((row) => {
        const cells = Array.from(row.children).map((cell) => cell.textContent?.replace(/\s+/g, ' ').trim().toLowerCase() ?? '');
        const matches = (!query || cells.join(' ').includes(query)) && selects.every((select) => !select.value.trim() || cells.includes(select.value.trim().toLowerCase()));
        (row as HTMLElement).style.display = matches ? '' : 'none';
        if (matches) shown++;
      });
      empty.hidden = shown !== 0;
    });
  }

  renderTableMessage(tbody: HTMLTableSectionElement, colSpan: number, message: string): void {
    tbody.replaceChildren();
    const row = document.createElement('tr'); const cell = document.createElement('td');
    cell.colSpan = colSpan; cell.textContent = message; row.appendChild(cell); tbody.appendChild(row);
  }

  appendStatusRow(tbody: HTMLTableSectionElement, values: string[], statusText: string, statusClass: string): void {
    const row = document.createElement('tr');
    values.forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.appendChild(cell); });
    const cell = document.createElement('td'); const status = document.createElement('span');
    const token = statusText === 'In Progress' || statusText === 'Assigned' ? 'progress' : (statusText === 'Resolved' || statusText === 'Closed' ? 'completed' : statusText.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    status.className = `${statusClass} ${token}`; status.textContent = statusText; cell.appendChild(status); row.appendChild(cell);
    tbody.appendChild(row);
  }

  appendAdminRow(tbody: HTMLTableSectionElement, values: string[], statusClass: string): void {
    const row = document.createElement('tr');
    values.forEach((value, index) => {
      const cell = document.createElement('td');
      if (index === values.length - 2) {
        const status = document.createElement('span');
        const statusToken = value.toLowerCase() === 'on leave' ? 'leave' : value.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        status.className = `${statusClass} ${statusToken}`;
        status.textContent = value; cell.appendChild(status);
      } else cell.textContent = value;
      row.appendChild(cell);
    });
    tbody.appendChild(row);
  }

  validateDateFields(): void {
    const pairs = [['checkin', 'checkout'], ['check-in', 'check-out'], ['new-checkin', 'new-checkout']];
    const today = this.toIsoDate(new Date());
    for (const [inId, outId] of pairs) {
      const checkIn = document.getElementById(inId) as HTMLInputElement | null;
      const checkOut = document.getElementById(outId) as HTMLInputElement | null;
      if (!checkIn || !checkOut) continue;
      const futureOnly = checkIn.form?.hasAttribute('data-future-dates') ?? false;
      if (futureOnly) checkIn.min = today;
      checkOut.min = checkIn.value ? this.nextIsoDate(checkIn.value) : (futureOnly ? this.nextIsoDate(today) : '');
      checkOut.setCustomValidity(checkIn.value && checkOut.value && checkOut.value <= checkIn.value ? 'Check-out date must be after the check-in date.' : '');
    }
  }

  toIsoDate(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  nextIsoDate(value: string): string {
    const [year, month, day] = value.split('-').map(Number);
    return this.toIsoDate(new Date(year, month - 1, day + 1));
  }

  validatePasswordConfirmation(): void {
    this.checkPasswordConfirmation();
  }

  checkPasswordConfirmation(): void {
    const password = document.getElementById('registerPassword') as HTMLInputElement | null;
    const confirm = document.getElementById('confirmPassword') as HTMLInputElement | null;
    if (password && confirm) confirm.setCustomValidity(confirm.value && confirm.value !== password.value ? 'Passwords do not match.' : '');
  }

}
