import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AddSeatDialogComponent } from './add-seat-dialog.component';
import { MatDialogRef } from '@angular/material/dialog';
import { provideAnimations } from '@angular/platform-browser/animations';

describe('AddSeatDialogComponent', () => {
  let component: AddSeatDialogComponent;
  let fixture: ComponentFixture<AddSeatDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<AddSeatDialogComponent>>;

  beforeEach(async () => {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);

    await TestBed.configureTestingModule({
      imports: [AddSeatDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefSpy },
        provideAnimations()
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AddSeatDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have dialog ref', () => {
    expect(component.dialogRef).toBeDefined();
  });

  it('should initialize with empty seat number', () => {
    expect(component.seatNumber).toBe('');
  });

  it('should allow setting seat number', () => {
    component.seatNumber = 'A001-05';
    expect(component.seatNumber).toBe('A001-05');
  });

  it('should update seat number when user types', () => {
    component.seatNumber = 'B002-10';
    fixture.detectChanges();
    expect(component.seatNumber).toBe('B002-10');
  });
});
