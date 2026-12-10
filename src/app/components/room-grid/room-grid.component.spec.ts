import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RoomGridComponent } from './room-grid.component';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { FloorService } from '../../services/floor.service';

describe('RoomGridComponent', () => {
  let component: RoomGridComponent;
  let fixture: ComponentFixture<RoomGridComponent>;
  let floorService: FloorService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        RoomGridComponent
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(RoomGridComponent);
    component = fixture.componentInstance;
    floorService = TestBed.inject(FloorService);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have floorNumber input', () => {
    component.floorNumber = 2;
    expect(component.floorNumber).toBe(2);
  });

  it('should have seatSelected output', () => {
    expect(component.seatSelected).toBeDefined();
  });

  it('should inject FloorService', () => {
    expect(component['floorService']).toBeDefined();
    expect(component['floorService']).toBe(floorService);
  });

  it('should get selectedFloor from FloorService', () => {
    expect(component.selectedFloor).toBeDefined();
    expect(component.selectedFloor).toBe(floorService.selectedFloor);
  });

  it('should emit seatSelected event when onSeatClick is called', (done) => {
    component.seatSelected.subscribe((seatId: number) => {
      expect(seatId).toBe(123);
      done();
    });

    component.onSeatClick(1, 123);
  });

  it('should emit correct seat ID when multiple clicks occur', () => {
    const emittedIds: number[] = [];

    component.seatSelected.subscribe((seatId: number) => {
      emittedIds.push(seatId);
    });

    component.onSeatClick(1, 10);
    component.onSeatClick(1, 20);
    component.onSeatClick(2, 30);

    expect(emittedIds).toEqual([10, 20, 30]);
  });

  it('should handle onSeatClick with different room and seat combinations', () => {
    const emittedIds: number[] = [];

    component.seatSelected.subscribe((seatId: number) => {
      emittedIds.push(seatId);
    });

    // Test various combinations
    component.onSeatClick(1, 100);
    component.onSeatClick(2, 200);
    component.onSeatClick(3, 300);

    expect(emittedIds.length).toBe(3);
    expect(emittedIds).toContain(100);
    expect(emittedIds).toContain(200);
    expect(emittedIds).toContain(300);
  });
});
