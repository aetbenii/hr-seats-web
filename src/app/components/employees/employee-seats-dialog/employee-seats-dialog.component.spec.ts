import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { EmployeeSeatsDialogComponent } from './employee-seats-dialog.component';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { EmployeeService } from '../../../services/employee.service';
import { AuthService } from '../../../auth/auth.service';
import { Router } from '@angular/router';
import { Seat } from '../../../interfaces/seat.interface';
import { Employee } from '../../../interfaces/employee.interface';

class MatDialogRefStub {
  close = jasmine.createSpy('close');
}

class EmployeeServiceStub {
  private seats$ = new Subject<Seat[]>();
  getEmployeeSeats = jasmine.createSpy('getEmployeeSeats').and.callFake(() => this.seats$.asObservable());
  emitSeats(seats: Seat[]) { this.seats$.next(seats); this.seats$.complete(); }
  emitError(error: unknown) { this.seats$.error(error); }
}

class AuthServiceStub {
  isAdmin = jasmine.createSpy('isAdmin').and.returnValue(false);
}

class RouterStub {
  navigate = jasmine.createSpy('navigate');
}

describe('EmployeeSeatsDialogComponent', () => {
  let component: EmployeeSeatsDialogComponent;
  let employeeService: EmployeeServiceStub;
  let authService: AuthServiceStub;
  let dialogRef: MatDialogRefStub;
  let router: RouterStub;

  const employee: Employee = {
    id: 1,
    name: 'Max',
    surname: 'Mustermann',
    occupation: 'Developer',
    email: 'max.mustermann@example.com',
    accountName: 'mmustermann',
    telephone: '123-456-7890',
    trainee: false,
    external: false,
    createdAt: '2024-01-01T00:00:00',
    seats: [],
    seatIds: []
  };

  const sampleSeats: Seat[] = [
    {
      id: 10,
      seatNumber: 'A-1',
      roomId: 2,
      roomName: 'Raum 2',
      floorId: 1,
      floorName: 'EG',
      createdAt: [2024,1,1],
      x: 0, y: 0, width: 10, height: 10, rotation: 0,
      employeeIds: [],
      employees: [],
      occupied: false
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmployeeSeatsDialogComponent],
      providers: [
        { provide: MatDialogRef, useClass: MatDialogRefStub },
        { provide: MAT_DIALOG_DATA, useValue: employee },
        { provide: EmployeeService, useClass: EmployeeServiceStub },
        { provide: AuthService, useClass: AuthServiceStub },
        { provide: Router, useClass: RouterStub }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(EmployeeSeatsDialogComponent);
    component = fixture.componentInstance;
    employeeService = TestBed.inject(EmployeeService) as unknown as EmployeeServiceStub;
    authService = TestBed.inject(AuthService) as unknown as AuthServiceStub;
    dialogRef = TestBed.inject(MatDialogRef) as unknown as MatDialogRefStub;
    router = TestBed.inject(Router) as unknown as RouterStub;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load seats on init and set loading=false', () => {
    employeeService.emitSeats(sampleSeats);
    expect(component.seats).toEqual(sampleSeats);
    expect(component.loading).toBeFalse();
    expect(component.error).toBeNull();
  });

  it('should handle error when loading seats', () => {
    const error = { message: 'Fehler' };
    employeeService.emitError(error);
    expect(component.loading).toBeFalse();
    expect(component.error).toBe('Fehler');
  });

  it('should check admin via authService', () => {
    authService.isAdmin.and.returnValue(true);
    expect(component.isAdmin()).toBeTrue();
    expect(authService.isAdmin).toHaveBeenCalled();
  });

  it('should close dialog', () => {
    component.close();
    expect(dialogRef.close).toHaveBeenCalled();
  });

  it('should navigate to offices with query params on reserveSeat and close dialog', () => {
    component.reserveSeat();
    expect(dialogRef.close).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/offices'], {
      queryParams: { employeeId: employee.id, employeeName: `${employee.name} ${employee.surname}` }
    });
  });
});
