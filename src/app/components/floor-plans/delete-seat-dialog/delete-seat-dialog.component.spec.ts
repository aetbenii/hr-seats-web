import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DeleteSeatDialogComponent } from './delete-seat-dialog.component';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';

describe('DeleteSeatDialogComponent', () => {
  let component: DeleteSeatDialogComponent;
  let fixture: ComponentFixture<DeleteSeatDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<DeleteSeatDialogComponent>>;

  const mockData = {
    seatId: 456,
    seatNumber: 'A001-01'
  };

  beforeEach(async () => {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);

    await TestBed.configureTestingModule({
      imports: [DeleteSeatDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: mockData }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DeleteSeatDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have dialog ref', () => {
    expect(component.dialogRef).toBeDefined();
  });

  it('should have data with seat information', () => {
    expect(component.data).toEqual(mockData);
    expect(component.data.seatId).toBe(456);
    expect(component.data.seatNumber).toBe('A001-01');
  });
});
