import { CommonModule } from "@angular/common";
import { Component, DestroyRef, Inject, inject } from "@angular/core";
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { Employee } from "../../../interfaces/employee.interface";
import { EmployeeService } from "../../../services/employee.service";
import { ConfirmationDialogComponent } from "../../shared/confirmation-dialog/confirmation-dialog.component";

@Component({
  selector: 'app-employee-edit-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
    MatIconModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatCheckboxModule,
    ReactiveFormsModule
  ],
  templateUrl: './employee-edit-dialog.component.html',
  styleUrls: ['./employee-edit-dialog.component.scss']
})
export class EmployeeEditDialogComponent {
  employeeForm: FormGroup;
  loading = false;
  error: string | null = null;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly dialogRef: MatDialogRef<EmployeeEditDialogComponent>,
    private readonly fb: FormBuilder,
    private readonly employeeService: EmployeeService,
    private readonly dialog: MatDialog,
    @Inject(MAT_DIALOG_DATA) public employee: Employee
  ) {
    this.employeeForm = this.fb.group({
      name: [employee.name, [Validators.required]],
      surname: [employee.surname, [Validators.required]],
      occupation: [employee.occupation, [Validators.required]],
      email: [employee.email, [Validators.required, Validators.email]],
      accountName: [employee.accountName],
      telephone: [employee.telephone],
      trainee: [employee.trainee],
      external: [employee.external]
    });
  }

  close(): void {
    this.dialogRef.close();
  }

  save(): void {
    if (this.employeeForm.invalid) {
      return;
    }

    this.loading = true;
    this.error = null;

    const formValue = this.employeeForm.value;
    const { ...rest } = this.employee;
    const finalPayload = { ...rest, ...formValue };

    this.employeeService.updateEmployee(this.employee.id, finalPayload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.loading = false;
          this.dialogRef.close(result);
        },
        error: (err) => {
          this.loading = false;
          this.error = err.message || 'Failed to update employee';
        }
      });
  }

  deleteEmployee(): void {
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      width: '350px',
      data: {
        title: 'Confirm Delete',
        message: `Are you sure you want to delete ${this.employee.name} ${this.employee.surname}?`,
        confirmText: 'Delete',
        cancelText: 'Cancel'
      }
    });

    dialogRef.afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (result) {
          this.performDelete();
        }
      });
  }

  private performDelete(): void {
    this.loading = true;
    this.error = null;

    this.employeeService.deleteEmployee(this.employee.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.loading = false;
          this.dialogRef.close({ deleted: true, id: this.employee.id });
        },
        error: (err) => {
          this.loading = false;
          this.error = err.message || 'Failed to delete employee';
        }
      });
  }
}
