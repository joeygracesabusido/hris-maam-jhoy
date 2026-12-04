# 13th Month Pay — Short Design

## Intent
Give ADMIN and HR a read-only report of each employee's computed 13th-month pay for a selected calendar year.

## Scope
- Sidebar: add **13th Month Pay** under the existing **Payroll** section, visible only to ADMIN/HR.
- Page: `/payroll/13th-month`
- API: `GET /api/payroll/13th-month?year=YYYY`
- Year selector defaults to the current year.

## Computation
- 13th-month pay = total `Payroll.basicSalary` earned in the selected year ÷ 12.
- Uses existing payroll records, so daily-rate and partial-year employees are naturally handled.
- Excludes OT, holiday pay, allowances, and other non-basic benefits because they are not part of `basicSalary`.
- Rounds the per-employee 13th-month pay to 2 decimal places.

## Access
- ADMIN and HR only.
- Sidebar item is hidden from other roles.
- API returns 403 for other roles.

## Non-goals
- No payment processing.
- No accounting entries.
- No editing or approval workflow.
- No new database fields.
