import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LogoComponent } from './logo.component';

describe('LogoComponent', () => {
  let component: LogoComponent;
  let fixture: ComponentFixture<LogoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LogoComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(LogoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have default size of 32', () => {
    expect(component.size).toBe(32);
  });

  it('should accept custom size input', () => {
    component.size = 48;
    fixture.detectChanges();
    expect(component.size).toBe(48);
  });

  it('should allow changing size dynamically', () => {
    component.size = 16;
    expect(component.size).toBe(16);

    component.size = 64;
    expect(component.size).toBe(64);
  });
});
