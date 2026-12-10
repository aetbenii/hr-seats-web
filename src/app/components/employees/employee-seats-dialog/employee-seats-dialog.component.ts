import { Component, Inject, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogModule, MAT_DIALOG_DATA, MatDialogRef, MatDialog } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { EmployeeService } from '../../../services/employee.service';
import { AuthService } from '../../../auth/auth.service';
import { Seat } from '../../../interfaces/seat.interface';
import { Employee } from '../../../interfaces/employee.interface';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';


@Component({
  selector: 'app-employee-seats-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatProgressSpinnerModule,
    MatIconModule,
    MatButtonModule
  ],
  templateUrl: './employee-seats-dialog.component.html',
  styleUrls: ['./employee-seats-dialog.component.scss']
})
export class EmployeeSeatsDialogComponent {
  seats: Seat[] = [];
  loading = true;
  error: string | null = null;
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly dialogRef: MatDialogRef<EmployeeSeatsDialogComponent>,
    private readonly employeeService: EmployeeService,
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly dialog: MatDialog,
    @Inject(MAT_DIALOG_DATA) public employee: Employee
  ) {
    this.loadEmployeeSeats();
  }

  private loadEmployeeSeats(): void {
    this.employeeService.getEmployeeSeats(this.employee.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (seats) => {
          this.seats = seats;
          this.loading = false;
        },
        error: (error) => {
          this.error = error.message;
          this.loading = false;
        }
      });
  }

  isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  close(): void {
    this.dialogRef.close();
  }
  
  openEditDialog(): void {
    this.dialogRef.close({ openEdit: true, employee: this.employee });
  }

  reserveSeat(): void {
    this.dialogRef.close();
    this.router.navigate(['/offices'], { 
      queryParams: { 
        employeeId: this.employee.id,
        employeeName: `${this.employee.name} ${this.employee.surname}`
      } 
    });
  }

  hasReservedSeats(): boolean {
    return this.seats.length > 0;
  }
}
