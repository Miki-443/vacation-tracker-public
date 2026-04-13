import type { AssistantResolvedOperation } from "../contracts/assistant.js";

const quoted = (value: string) => `'${value.replace(/'/g, "''")}'`;

export class AssistantSqlCompilerService {
  compile(operations: AssistantResolvedOperation[], companyId: string): string[] {
    const statements: string[] = [];

    for (const operation of operations) {
      switch (operation.type) {
        case "days_off_set_status":
          for (const employeeId of operation.employeeIds) {
            for (const date of operation.dates) {
              statements.push(
                `INSERT INTO days_off (company_id, employee_id, date, status_id) VALUES (${quoted(companyId)}, ${quoted(employeeId)}, ${quoted(date)}, ${quoted(operation.statusId)}) ON CONFLICT (company_id, employee_id, date) DO UPDATE SET status_id = EXCLUDED.status_id, updated_at = NOW();`,
              );
            }
          }
          break;
        case "days_off_clear_status":
          for (const employeeId of operation.employeeIds) {
            for (const date of operation.dates) {
              statements.push(
                `DELETE FROM days_off WHERE company_id = ${quoted(companyId)} AND employee_id = ${quoted(employeeId)} AND date = ${quoted(date)};`,
              );
            }
          }
          break;
        case "employee_set_birthday":
          for (const employeeId of operation.employeeIds) {
            statements.push(
              `UPDATE employees SET birthday = ${quoted(operation.date)} WHERE company_id = ${quoted(companyId)} AND id = ${quoted(employeeId)};`,
            );
          }
          break;
        case "employee_clear_birthday":
          for (const employeeId of operation.employeeIds) {
            statements.push(
              `UPDATE employees SET birthday = NULL WHERE company_id = ${quoted(companyId)} AND id = ${quoted(employeeId)};`,
            );
          }
          break;
        case "employee_set_first_day":
          for (const employeeId of operation.employeeIds) {
            statements.push(
              `UPDATE employees SET first_day = ${quoted(operation.date)} WHERE company_id = ${quoted(companyId)} AND id = ${quoted(employeeId)};`,
            );
          }
          break;
        case "employee_clear_first_day":
          for (const employeeId of operation.employeeIds) {
            statements.push(
              `UPDATE employees SET first_day = NULL WHERE company_id = ${quoted(companyId)} AND id = ${quoted(employeeId)};`,
            );
          }
          break;
      }
    }

    return statements;
  }
}
