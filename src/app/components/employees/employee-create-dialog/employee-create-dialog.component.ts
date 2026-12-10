import { CommonModule } from "@angular/common";
import { Component, DestroyRef, inject } from "@angular/core";
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { MatProgressSpinnerModule } from "@angular/material/progress-spinner";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { EmployeeService } from "../../../services/employee.service";
import { Employee } from "../../../interfaces/employee.interface";

@Component({
  selector: 'app-employee-create-dialog',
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
  templateUrl: './employee-create-dialog.component.html',
  styleUrls: ['./employee-create-dialog.component.scss']
})
export class EmployeeCreateDialogComponent {
  employeeForm: FormGroup;
  loading = false;
  error: string | null = null;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly dialogRef: MatDialogRef<EmployeeCreateDialogComponent>,
    private readonly fb: FormBuilder,
    private readonly employeeService: EmployeeService
  ) {
    this.employeeForm = this.fb.group({
      name: ['', [Validators.required]],
      surname: ['', [Validators.required]],
      occupation: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      accountName: [''],
      telephone: [''],
      trainee: [false],
      external: [false]
    });
  }

  close(): void {
    this.dialogRef.close();
  }

  create(): void {
    if (this.employeeForm.invalid) {
      return;
    }

    this.loading = true;
    this.error = null;

    const formValue = this.employeeForm.value;
    
    const newEmployeeData: Omit<Employee, 'id' | 'createdAt'> = {
        name: formValue.name,
        surname: formValue.surname,
        occupation: formValue.occupation,
        email: formValue.email,
        accountName: formValue.accountName,
        telephone: formValue.telephone || null,
        trainee: formValue.trainee,
        external: formValue.external,
        seats: [],
        seatIds: []
    };

    this.employeeService.createEmployee(newEmployeeData)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.loading = false;
          this.dialogRef.close(result);
        },
        error: (err) => {
          this.loading = false;
          this.error = err.message || 'Failed to create employee';
        }
      });
  }
}
