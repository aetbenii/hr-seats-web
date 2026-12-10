import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UnassignSeatDialogComponent } from './unassign-seat-dialog.component';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';

describe('UnassignSeatDialogComponent', () => {
  let component: UnassignSeatDialogComponent;
  let fixture: ComponentFixture<UnassignSeatDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<UnassignSeatDialogComponent>>;

  const mockData = {
    employeeName: 'John Doe',
    employeeId: 123
  };

  beforeEach(async () => {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);

    await TestBed.configureTestingModule({
      imports: [UnassignSeatDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: mockData }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(UnassignSeatDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have dialog ref', () => {
    expect(component.dialogRef).toBeDefined();
  });

  it('should have data with employee information', () => {
    expect(component.data).toEqual(mockData);
    expect(component.data.employeeName).toBe('John Doe');
    expect(component.data.employeeId).toBe(123);
  });

  it('should display employee name in template', () => {
    const compiled = fixture.nativeElement;
    expect(compiled.textContent).toContain('John Doe');
  });

  it('should have unassign button', () => {
    const compiled = fixture.nativeElement;
    const buttons = compiled.querySelectorAll('button');
    const unassignButton = Array.from<Element>(buttons).find(btn => btn.textContent?.includes('Unassign'));
    expect(unassignButton).toBeTruthy();
  });

  it('should have cancel button', () => {
    const compiled = fixture.nativeElement;
    const buttons = compiled.querySelectorAll('button');
    const cancelButton = Array.from<Element>(buttons).find(btn => btn.textContent?.includes('Cancel'));
    expect(cancelButton).toBeTruthy();
  });
});
