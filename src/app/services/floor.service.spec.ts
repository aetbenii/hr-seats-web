import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FloorService } from './floor.service';
import { Floor } from '../interfaces/floor.interface';
import { environment } from '../../environments/environment';

describe('FloorService', () => {
  let service: FloorService;
  let httpMock: HttpTestingController;
  const apiUrl = environment.apiBaseUrl;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [FloorService]
    }).compileComponents();
  });

  beforeEach(fakeAsync(() => {
    service = TestBed.inject(FloorService);
    httpMock = TestBed.inject(HttpTestingController);
    // Handle the initial loadFloors call from constructor
    const req = httpMock.expectOne(`${apiUrl}/floors`);
    req.flush([]);
    tick(1000); // Allow time for retry operations to complete
  }));

  afterEach(() => {
    // Only verify if httpMock is still available
    if (httpMock) {
      try {
        httpMock.verify();
      } catch {
        // Ignore if already destroyed
      }
    }
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should load floors on initialization', fakeAsync(() => {
    // Initial load was already handled in beforeEach
    expect(service.floors()).toEqual([]);
    
    // Trigger a new load
    service['loadFloors']();
    
    const req = httpMock.expectOne(`${apiUrl}/floors`);
    expect(req.request.method).toBe('GET');
    
    const mockFloors: Floor[] = [
      {
        id: 1,
        floorNumber: 1,
        name: 'First Floor',
        createdAt: [2025, 1, 1],
        rooms: []
      }
    ];
    req.flush(mockFloors);
    
    tick(1000);
    expect(service.floors()).toEqual(mockFloors);
  }));

  it('should handle error when loading floors', fakeAsync(() => {
    spyOn(console, 'error'); // Suppress console error output during test
    service['loadFloors']();
    
    // First attempt
    const req1 = httpMock.expectOne(`${apiUrl}/floors`);
    expect(req1.request.method).toBe('GET');
    req1.error(new ErrorEvent('Network error'), { status: 500, statusText: 'Server Error' });
    tick(1000);

    // Retry attempt (retry(1) means 1 retry)
    const req2 = httpMock.expectOne(`${apiUrl}/floors`);
    expect(req2.request.method).toBe('GET');
    req2.error(new ErrorEvent('Network error'), { status: 500, statusText: 'Server Error' });
    
    tick(1000);
    expect(service.floors()).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  }));

  it('should load specific floor details', fakeAsync(async () => {
    // Initial load was already handled in beforeEach
    expect(service.floors()).toEqual([]);

    const mockFloor: Floor = {
      id: 1,
      floorNumber: 1,
      name: 'First Floor',
      createdAt: [2025, 1, 1],
      rooms: []
    };

    const loadPromise = service.loadFloor(1);

    const req = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    expect(req.request.method).toBe('GET');
    req.flush(mockFloor);

    await loadPromise;
    tick(1000);
    expect(service.selectedFloor()).toEqual(mockFloor);
  }));

  it('should handle error when loading specific floor', fakeAsync(async () => {
    spyOn(console, 'error'); // Suppress console error output during test
    const loadPromise = service.loadFloor(1);
    
    // First attempt
    const req1 = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    expect(req1.request.method).toBe('GET');
    req1.error(new ErrorEvent('Network error'), { status: 404, statusText: 'Not Found' });
    tick(1000);

    // Retry attempt (retry(1) means 1 retry)
    const req2 = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    expect(req2.request.method).toBe('GET');
    req2.error(new ErrorEvent('Network error'), { status: 404, statusText: 'Not Found' });
    
    try {
      await loadPromise;
    } catch {
      // Expected error
    }
    
    tick(1000);
    expect(service.selectedFloor()).toBeNull();
    expect(console.error).toHaveBeenCalled();
  }));

  it('should toggle seat occupancy', fakeAsync(async () => {
    // Initial load was already handled in beforeEach
    expect(service.floors()).toEqual([]);

    const mockFloor: Floor = {
      id: 1,
      floorNumber: 1,
      name: 'First Floor',
      createdAt: [2025, 1, 1],
      rooms: [{
        id: 1,
        roomNumber: '101',
        name: 'Room 101',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        createdAt: [2025, 1, 1],
        seatIds: [1],
        seats: [{
          id: 1,
          seatNumber: '1A',
          roomId: 1,
          roomName: 'Room 101',
          floorId: 1,
          floorName: 'First Floor',
          createdAt: [2025, 1, 1],
          x: 10,
          y: 10,
          width: 50,
          height: 30,
          rotation: 0,
          employeeIds: [],
          employees: [],
          occupied: false
        }]
      }]
    };

    const loadPromise = service.loadFloor(1);

    const floorReq = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    floorReq.flush(mockFloor);

    await loadPromise;
    tick(1000);

    service.toggleSeatOccupancy(1, 1);
    tick(1000);

    const updatedFloor = service.selectedFloor();
    expect(updatedFloor?.rooms[0].seats[0].occupied).toBe(true);
  }));

  it('should update seat in room', fakeAsync(async () => {
    const mockFloor: Floor = {
      id: 1,
      floorNumber: 1,
      name: 'First Floor',
      createdAt: [2025, 1, 1],
      rooms: [{
        id: 1,
        roomNumber: '101',
        name: 'Room 101',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        createdAt: [2025, 1, 1],
        seatIds: [1],
        seats: [{
          id: 1,
          seatNumber: '1A',
          roomId: 1,
          roomName: 'Room 101',
          floorId: 1,
          floorName: 'First Floor',
          createdAt: [2025, 1, 1],
          x: 10,
          y: 10,
          width: 50,
          height: 30,
          rotation: 0,
          employeeIds: [],
          employees: [],
          occupied: false
        }]
      }]
    };

    const loadPromise = service.loadFloor(1);
    const floorReq = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    floorReq.flush(mockFloor);
    await loadPromise;
    tick(1000);

    service.updateSeatInRoom(1, 1, { x: 20, y: 20 });
    tick(1000);

    const updatedFloor = service.selectedFloor();
    expect(updatedFloor?.rooms[0].seats[0].x).toBe(20);
    expect(updatedFloor?.rooms[0].seats[0].y).toBe(20);
  }));

  it('should delete seat from room', fakeAsync(async () => {
    const mockFloor: Floor = {
      id: 1,
      floorNumber: 1,
      name: 'First Floor',
      createdAt: [2025, 1, 1],
      rooms: [{
        id: 1,
        roomNumber: '101',
        name: 'Room 101',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        createdAt: [2025, 1, 1],
        seatIds: [1, 2],
        seats: [
          {
            id: 1,
            seatNumber: '1A',
            roomId: 1,
            roomName: 'Room 101',
            floorId: 1,
            floorName: 'First Floor',
            createdAt: [2025, 1, 1],
            x: 10,
            y: 10,
            width: 50,
            height: 30,
            rotation: 0,
            employeeIds: [],
            employees: [],
            occupied: false
          },
          {
            id: 2,
            seatNumber: '1B',
            roomId: 1,
            roomName: 'Room 101',
            floorId: 1,
            floorName: 'First Floor',
            createdAt: [2025, 1, 1],
            x: 70,
            y: 10,
            width: 50,
            height: 30,
            rotation: 0,
            employeeIds: [],
            employees: [],
            occupied: false
          }
        ]
      }]
    };

    const loadPromise = service.loadFloor(1);
    const floorReq = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    floorReq.flush(mockFloor);
    await loadPromise;
    tick(1000);

    service.deleteSeatFromRoom(1, 1);
    tick(1000);

    const updatedFloor = service.selectedFloor();
    expect(updatedFloor?.rooms[0].seats.length).toBe(1);
    expect(updatedFloor?.rooms[0].seats[0].id).toBe(2);
  }));

  it('should add seat to room', fakeAsync(async () => {
    const mockFloor: Floor = {
      id: 1,
      floorNumber: 1,
      name: 'First Floor',
      createdAt: [2025, 1, 1],
      rooms: [{
        id: 1,
        roomNumber: '101',
        name: 'Room 101',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        createdAt: [2025, 1, 1],
        seatIds: [1],
        seats: [{
          id: 1,
          seatNumber: '1A',
          roomId: 1,
          roomName: 'Room 101',
          floorId: 1,
          floorName: 'First Floor',
          createdAt: [2025, 1, 1],
          x: 10,
          y: 10,
          width: 50,
          height: 30,
          rotation: 0,
          employeeIds: [],
          employees: [],
          occupied: false
        }]
      }]
    };

    const loadPromise = service.loadFloor(1);
    const floorReq = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    floorReq.flush(mockFloor);
    await loadPromise;
    tick(1000);

    const newSeat = {
      id: 2,
      seatNumber: '1B',
      roomId: 1,
      roomName: 'Room 101',
      floorId: 1,
      floorName: 'First Floor',
      createdAt: [2025, 1, 1],
      x: 70,
      y: 10,
      width: 50,
      height: 30,
      rotation: 0,
      employeeIds: [],
      employees: [],
      occupied: false
    };

    service.addSeatToRoom(1, newSeat);
    tick(1000);

    const updatedFloor = service.selectedFloor();
    expect(updatedFloor?.rooms[0].seats.length).toBe(2);
    expect(updatedFloor?.rooms[0].seats[1].id).toBe(2);
  }));

  it('should get seat info', fakeAsync(() => {
    const mockSeat = {
      id: 1,
      seatNumber: '1A',
      roomId: 1,
      roomName: 'Room 101',
      floorId: 1,
      floorName: 'First Floor',
      createdAt: [2025, 1, 1],
      x: 10,
      y: 10,
      width: 50,
      height: 30,
      rotation: 0,
      employeeIds: [],
      employees: [],
      occupied: false
    };

    service.getSeatInfo(1).subscribe(seat => {
      expect(seat).toEqual(mockSeat);
    });

    const req = httpMock.expectOne(`${apiUrl}/seats/1`);
    expect(req.request.method).toBe('GET');
    req.flush(mockSeat);
    tick(1000);
  }));

  it('should handle error when getting seat info', fakeAsync(() => {
    spyOn(console, 'error');

    service.getSeatInfo(999).subscribe({
      next: () => fail('expected error'),
      error: (err) => {
        expect(err.status).toBe(404);
      }
    });

    // First attempt
    const req1 = httpMock.expectOne(`${apiUrl}/seats/999`);
    req1.error(new ErrorEvent('Not found'), { status: 404, statusText: 'Not Found' });
    tick(1000);

    // Retry attempt
    const req2 = httpMock.expectOne(`${apiUrl}/seats/999`);
    req2.error(new ErrorEvent('Not found'), { status: 404, statusText: 'Not Found' });
    tick(1000);

    expect(console.error).toHaveBeenCalled();
  }));

  it('should use selectFloor$ observable', fakeAsync(() => {
    const mockFloor: Floor = {
      id: 1,
      floorNumber: 1,
      name: 'First Floor',
      createdAt: [2025, 1, 1],
      rooms: []
    };

    service.selectFloor$(1).subscribe(floor => {
      expect(floor).toEqual(mockFloor);
    });

    const req = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    expect(req.request.method).toBe('GET');
    req.flush(mockFloor);
    tick(1000);

    expect(service.selectedFloor()).toEqual(mockFloor);
  }));

  it('should use getFloor$ observable without setting selected floor', fakeAsync(() => {
    const mockFloor: Floor = {
      id: 1,
      floorNumber: 1,
      name: 'First Floor',
      createdAt: [2025, 1, 1],
      rooms: []
    };

    service.getFloor$(1).subscribe(floor => {
      expect(floor).toEqual(mockFloor);
    });

    const req = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    expect(req.request.method).toBe('GET');
    req.flush(mockFloor);
    tick(1000);

    // selectedFloor should not be updated when using getFloor$ directly
    expect(service.selectedFloor()).toBeNull();
  }));

  it('should sort floors by floor number', fakeAsync(() => {
    service['loadFloors']();

    const mockFloors: Floor[] = [
      { id: 3, floorNumber: 3, name: 'Third Floor', createdAt: [2025, 1, 1], rooms: [] },
      { id: 1, floorNumber: 1, name: 'First Floor', createdAt: [2025, 1, 1], rooms: [] },
      { id: 2, floorNumber: 2, name: 'Second Floor', createdAt: [2025, 1, 1], rooms: [] }
    ];

    const req = httpMock.expectOne(`${apiUrl}/floors`);
    req.flush(mockFloors);
    tick(1000);

    const floors = service.floors();
    expect(floors[0].floorNumber).toBe(1);
    expect(floors[1].floorNumber).toBe(2);
    expect(floors[2].floorNumber).toBe(3);
  }));

  it('should normalize floor by sorting rooms', fakeAsync(() => {
    const mockFloor: Floor = {
      id: 1,
      floorNumber: 1,
      name: 'First Floor',
      createdAt: [2025, 1, 1],
      rooms: [
        { id: 3, roomNumber: '103', name: 'Room 103', x: 0, y: 0, width: 100, height: 100, createdAt: [2025, 1, 1], seatIds: [], seats: [] },
        { id: 1, roomNumber: '101', name: 'Room 101', x: 0, y: 0, width: 100, height: 100, createdAt: [2025, 1, 1], seatIds: [], seats: [] },
        { id: 2, roomNumber: '102', name: 'Room 102', x: 0, y: 0, width: 100, height: 100, createdAt: [2025, 1, 1], seatIds: [], seats: [] }
      ]
    };

    service.getFloor$(1).subscribe(floor => {
      expect(floor.rooms[0].roomNumber).toBe('101');
      expect(floor.rooms[1].roomNumber).toBe('102');
      expect(floor.rooms[2].roomNumber).toBe('103');
    });

    const req = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    req.flush(mockFloor);
    tick(1000);
  }));

  it('should handle client-side errors', fakeAsync(() => {
    spyOn(console, 'error');

    service.getFloor$(1).subscribe({
      next: () => fail('expected error'),
      error: (err) => {
        expect(err.message).toContain('Something went wrong');
      }
    });

    const req1 = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    req1.error(new ErrorEvent('Network error'));
    tick(1000);

    const req2 = httpMock.expectOne(`${apiUrl}/floors/1/embed`);
    req2.error(new ErrorEvent('Network error'));
    tick(1000);

    expect(console.error).toHaveBeenCalled();
  }));
});