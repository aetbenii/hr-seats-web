import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FloorMapComponent } from './floor-map.component';
import { ReactiveFormsModule } from '@angular/forms';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { EmployeeService } from '../../services/employee.service';
import { FloorService } from '../../services/floor.service';
import { MatSnackBar, MatSnackBarRef } from '@angular/material/snack-bar';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { of } from 'rxjs';
import { Seat } from '../../interfaces/seat.interface';
import { ElementRef, signal } from '@angular/core';

describe('FloorMapComponent', () => {
  let component: FloorMapComponent;
  let fixture: ComponentFixture<FloorMapComponent>;
  let mockEmployeeService: jasmine.SpyObj<EmployeeService>;
  let mockSnackBar: jasmine.SpyObj<MatSnackBar>;
  let mockFloorService: jasmine.SpyObj<FloorService>;

  beforeEach(async () => {
    const employeeServiceSpy = jasmine.createSpyObj('EmployeeService', ['getEmployeeSeats']);
    const snackBarSpy = jasmine.createSpyObj('MatSnackBar', ['open']);
    
    // Create real signals for the mock service
    const mockFloors = signal([{ id: 9, floorNumber: 9, name: 'Floor 9', rooms: [] }]);
    const mockSelectedFloor = signal(null);
    
    const floorServiceSpy = jasmine.createSpyObj('FloorService', ['loadFloor', 'getSeatInfo']);
    // Define floors and selectedFloor as getters returning the signals
    Object.defineProperty(floorServiceSpy, 'floors', { get: () => mockFloors });
    Object.defineProperty(floorServiceSpy, 'selectedFloor', { get: () => mockSelectedFloor });

    // Configure snackBar.open to return a mock MatSnackBarRef
    snackBarSpy.open.and.returnValue({
      dismiss: jasmine.createSpy('dismiss'),
      dismissWithAction: jasmine.createSpy('dismissWithAction')
    } as Partial<MatSnackBarRef<unknown>>);

    await TestBed.configureTestingModule({
        imports: [
        FloorMapComponent,
        ReactiveFormsModule,
        HttpClientTestingModule
        ],
        providers: [
        { provide: EmployeeService, useValue: employeeServiceSpy },
        { provide: MatSnackBar, useValue: snackBarSpy },
        { provide: FloorService, useValue: floorServiceSpy }
        ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(FloorMapComponent);
    component = fixture.componentInstance;
    mockEmployeeService = TestBed.inject(EmployeeService) as jasmine.SpyObj<EmployeeService>;
    mockSnackBar = TestBed.inject(MatSnackBar) as jasmine.SpyObj<MatSnackBar>;
    mockFloorService = TestBed.inject(FloorService) as jasmine.SpyObj<FloorService>;
  });

  // Basic Component Tests
  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // Template Tests
  it('should render floor map container', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.floor-map-container')).toBeTruthy();
  });

  it('should display SVG element', () => {
    const svgElement = fixture.debugElement.query(By.css('svg'));
    expect(svgElement).toBeTruthy();
  });

  it('should call ngAfterViewInit and set selectedFloorControl value', () => {
    // Spy auf die Methoden setzen
    spyOn(component.selectedFloorControl, 'setValue');

    // ngAfterViewInit explizit aufrufen
    component.ngAfterViewInit();

    // Assertions
    expect(component.selectedFloorControl.setValue).toHaveBeenCalledWith(9);
  });

  it('should call ngAfterViewInit methods', () => {
    spyOn(component, 'checkCanvasContainer');
    spyOn(component.selectedFloorControl, 'setValue');

    component.ngAfterViewInit();

    expect(component.checkCanvasContainer).toHaveBeenCalled();
    expect(component.selectedFloorControl.setValue).toHaveBeenCalledWith(9);
});

it('should handle canvas container when available', () => {
    // Mock canvasContainer als verfügbar
    component.canvasContainer = { nativeElement: document.createElement('div') };
    spyOn(console, 'log');

    component.checkCanvasContainer();

    expect(console.log).toHaveBeenCalledWith('Canvas container ready');
});

it('should handle missing canvas container', () => {
    // Mock canvasContainer als nicht verfügbar
    component.canvasContainer = undefined as unknown as ElementRef<HTMLDivElement>;
    
    // Spy auf console.log falls du das nicht hast, oder einfach direkt aufrufen
    component.checkCanvasContainer();
    
    // Kein Fehler sollte auftreten
    expect(component.canvasContainer).toBeUndefined();
});

  // D3.js Integration Tests
  it('should initialize D3 elements after view init', () => {
    component.ngAfterViewInit();
    fixture.detectChanges();
    
    const svgElement = fixture.nativeElement.querySelector('svg');
    expect(svgElement).toBeTruthy();
  });
  
 
    it('should process response.map when seat matches and floor is different', fakeAsync(() => {
      const mockEmployee = { id: 1, name: 'John', surname: 'Doe', seatId: 123 };
      const mockSeats: Seat[] = [
    {
      id: 123,
      floorId: 5,
      x: 100,
      y: 200,
      seatNumber: 'A1',
      roomId: 10,
      roomName: 'Conference Room A',
      floorName: 'Ground Floor',
      // Füge alle anderen fehlenden Properties hinzu
      // basierend auf deinem Seat Interface
    } as Seat
  ];

      const mockEvent = {
        option: { value: mockEmployee }
      } as MatAutocompleteSelectedEvent;

      mockEmployeeService.getEmployeeSeats.and.returnValue(of(mockSeats));
      component.selectedFloorControl.setValue(3);

      spyOn(component.selectedFloorControl, 'setValue');
      spyOn(component.initializing, 'set');
      spyOn(component, 'waitForSvgInitialization').and.returnValue(Promise.resolve());

      component.onEmployeeSelected(mockEvent);
      tick();

      expect(component.selectedFloorControl.setValue).toHaveBeenCalledWith(5);
      expect(component.initializing.set).toHaveBeenCalledWith(true);
      expect(component.waitForSvgInitialization).toHaveBeenCalledWith(mockSeats[0]);
    }));

    it('should wait until initializing is false then call zoomOnEmployee', fakeAsync(() => {
    const mockSeat = { id: 123, floorId: 5, x: 100, y: 200 } as Seat;
    
    // Mock initializing signal - startet als true
    component.initializing.set(true);
    spyOn(component, 'zoomOnEmployee');

    // Simuliere dass initializing nach 200ms auf false wechselt
    setTimeout(() => {
      component.initializing.set(false);
    }, 200);

    // waitForSvgInitialization aufrufen
    component.waitForSvgInitialization(mockSeat);

    // Simuliere die Zeit bis initializing false wird
    tick(300); // Warte mehr als 200ms

    // Prüfe dass zoomOnEmployee aufgerufen wurde
    expect(component.zoomOnEmployee).toHaveBeenCalledWith(mockSeat);
  }));

  it('should handle multiple loops in while condition', fakeAsync(() => {
    const mockSeat = { id: 123, floorId: 5, x: 100, y: 200 } as Seat;
    
    component.initializing.set(true);
    spyOn(component, 'zoomOnEmployee');

    // Simuliere dass initializing nach mehreren Zyklen auf false wechselt
    setTimeout(() => component.initializing.set(false), 250); // Nach 2.5 Zyklen

    component.waitForSvgInitialization(mockSeat);

    // Simuliere die Zeit für mehrere while-Schleifen-Zyklen
    tick(300);

    expect(component.zoomOnEmployee).toHaveBeenCalledWith(mockSeat);
  }));
 
  it('should set initial states when loading floor plan', () => {
    spyOn(console, 'log');
    spyOn(component.initializing, 'set');
    spyOn(component.loading, 'set');
    spyOn(component.error, 'set');
    spyOn(component.svgNotAvailable, 'set');
    spyOn(component, 'clearSvgContainer');
    spyOn(component, 'initializeSvg');

    component.svg = undefined as unknown as d3.Selection<SVGSVGElement, unknown, null, undefined>; // SVG not initialized

    component['loadFloorPlan'](5);

    expect(component.initializing.set).toHaveBeenCalledWith(true);
    expect(component.loading.set).toHaveBeenCalledWith(true);
    expect(component.error.set).toHaveBeenCalledWith(null);
    expect(component.svgNotAvailable.set).toHaveBeenCalledWith(false);
  });

  // D3/SVG Rendering Tests
  describe('D3/SVG Rendering', () => {
    it('should clear SVG container correctly', () => {
      const mockContainer = document.createElement('div');
      const child1 = document.createElement('div');
      const child2 = document.createElement('div');
      mockContainer.appendChild(child1);
      mockContainer.appendChild(child2);

      component.canvasContainer = { nativeElement: mockContainer };

      component.clearSvgContainer();

      expect(mockContainer.children.length).toBe(0);
    });

    it('should not error when clearing empty container', () => {
      const mockContainer = document.createElement('div');
      component.canvasContainer = { nativeElement: mockContainer };

      expect(() => component.clearSvgContainer()).not.toThrow();
    });

    it('should handle missing canvas container in clearSvgContainer', () => {
      component.canvasContainer = undefined as unknown as ElementRef<HTMLDivElement>;

      expect(() => component.clearSvgContainer()).not.toThrow();
    });

    it('should call initializeSvg when svg is not initialized', () => {
      component.svg = undefined as unknown as d3.Selection<SVGSVGElement, unknown, null, undefined>;
      spyOn(component, 'clearSvgContainer');
      spyOn(component, 'initializeSvg');
      spyOn(component.initializing, 'set');
      spyOn(component.loading, 'set');
      spyOn(component.error, 'set');
      spyOn(component.svgNotAvailable, 'set');

      component.loadFloorPlan(5);

      expect(component.clearSvgContainer).toHaveBeenCalled();
      expect(component.initializeSvg).toHaveBeenCalledWith(5);
    });
  });

  // Room and Seat Drawing Tests
  describe('Room Drawing', () => {
    it('should create info box with correct positioning when room y > 200', () => {
      const mockXhtmlDiv = jasmine.createSpyObj('xhtmlDiv', ['style', 'html']);
      mockXhtmlDiv.style.and.returnValue(mockXhtmlDiv);
      mockXhtmlDiv.html.and.returnValue(mockXhtmlDiv);

      const mockForeignObject = jasmine.createSpyObj('foreignObject', ['attr', 'append']);
      mockForeignObject.attr.and.returnValue(mockForeignObject);
      mockForeignObject.append.and.returnValue(mockXhtmlDiv);

      const mockInfoBox = jasmine.createSpyObj('infoBox', ['attr']);
      mockInfoBox.attr.and.returnValue(mockInfoBox);

      const mockRoomGroup = jasmine.createSpyObj('roomGroup', ['append']);
      mockRoomGroup.append.and.returnValues(mockInfoBox, mockForeignObject);

      const mockRect = jasmine.createSpyObj('rect', ['attr']);
      mockRect.attr.and.callFake((name: string) => {
        if (name === 'width') return '200';
        if (name === 'height') return '150';
        return mockRect;
      });

      const mockRoom = {
        id: 1,
        name: 'Room A',
        roomNumber: '101',
        x: 100,
        y: 300,
        width: 200,
        height: 150,
        seatIds: [],
        seats: [],
        createdAt: []
      };

      component['createInfoBox'](mockRoomGroup, mockRect, mockRoom);

      expect(mockRoomGroup.append).toHaveBeenCalledWith('rect');
      expect(mockInfoBox.attr).toHaveBeenCalledWith('y', 150);
    });

    it('should handle room with zero coordinates', () => {
      const mockText = jasmine.createSpyObj('text', ['attr']);
      mockText.attr.and.returnValue(mockText);

      const mockRect = jasmine.createSpyObj('rect', ['attr']);
      mockRect.attr.and.returnValue(mockRect);

      const mockXhtmlDiv = jasmine.createSpyObj('xhtmlDiv', ['style', 'html']);
      mockXhtmlDiv.style.and.returnValue(mockXhtmlDiv);
      mockXhtmlDiv.html.and.returnValue(mockXhtmlDiv);

      const mockForeignObject = jasmine.createSpyObj('foreignObject', ['attr', 'append']);
      mockForeignObject.attr.and.returnValue(mockForeignObject);
      mockForeignObject.append.and.returnValue(mockXhtmlDiv);

      const mockInfoBox = jasmine.createSpyObj('infoBox', ['attr']);
      mockInfoBox.attr.and.returnValue(mockInfoBox);

      const mockGroup = jasmine.createSpyObj('group', ['attr', 'append']);
      mockGroup.attr.and.returnValue(mockGroup);
      mockGroup.append.and.returnValues(mockRect, mockText, mockInfoBox, mockForeignObject);

      const mockRoom = {
        id: 1,
        name: 'Room A',
        roomNumber: '101',
        x: 0,
        y: 0,
        width: 200,
        height: 150,
        seatIds: [],
        seats: [],
        createdAt: []
      };

      expect(() => {
        component['drawRoomContainer'](mockGroup, mockRoom);
      }).not.toThrow();
    });
  });

  // Employee Search Tests
  describe('Employee Search', () => {
    it('should initialize search control value changes subscription', () => {
      expect(component.searchControl).toBeDefined();
      expect(component.searchControl.value).toBe('');
    });

    it('should handle empty search term', () => {
      component.searchControl.setValue('');
      fixture.detectChanges();

      expect(component.filteredNames.value).toEqual([]);
    });

    it('should display employee name correctly', () => {
      const employee = { id: 1, name: 'John', surname: 'Doe' };
      const result = component.displayFn(employee);

      expect(result).toBe('John Doe');
    });

    it('should return empty string for null employee', () => {
      const result = component.displayFn(null as unknown as { id: number; name: string; surname: string });

      expect(result).toBe('');
    });
  });

  // Zoom Functionality Tests
  describe('Zoom Functionality', () => {
    it('should handle zoom on employee with valid seat', () => {
      const mockContainer = document.createElement('div');
      component.canvasContainer = { nativeElement: mockContainer };

      const mockSeat: Seat = {
        id: 1,
        roomId: 10,
        floorId: 5,
        x: 100,
        y: 200,
        width: 50,
        height: 30,
        rotation: 0,
        seatNumber: 'A1',
        roomName: 'Room A',
        floorName: 'Floor 5',
        employees: [],
        createdAt: [],
        employeeIds: [],
        occupied: false
      };

      // Mock d3.select to return a mock node
      spyOn(console, 'error');

      component.zoomOnEmployee(mockSeat);

      expect(console.error).toHaveBeenCalledWith('No rectangle found for room ID:', 10);
    });

    it('should handle missing canvas container in zoomOnEmployee', () => {
      component.canvasContainer = undefined as unknown as ElementRef<HTMLDivElement>;

      const mockSeat: Seat = {
        id: 1,
        roomId: 10,
        floorId: 5,
        x: 100,
        y: 200,
        width: 50,
        height: 30,
        rotation: 0,
        seatNumber: 'A1',
        roomName: 'Room A',
        floorName: 'Floor 5',
        employees: [],
        createdAt: [],
        employeeIds: [],
        occupied: false
      };

      spyOn(console, 'error');

      component.zoomOnEmployee(mockSeat);

      expect(console.error).toHaveBeenCalledWith('Canvas container not found');
    });
  });

  // Error Handling Tests
  describe('Error Handling', () => {
    xit('should handle employee with no seats gracefully', fakeAsync(() => {
      const mockEmployee = { id: 1, name: 'Jane', surname: 'Doe', seatId: 123 };
      const mockEvent = {
        option: { value: mockEmployee }
      } as MatAutocompleteSelectedEvent;

      mockEmployeeService.getEmployeeSeats.and.returnValue(of([]));

      component.onEmployeeSelected(mockEvent);
      tick();
      fixture.detectChanges();

      expect(mockSnackBar.open).toHaveBeenCalledWith(
        'No seat found for employee: Jane Doe',
        'Close',
        jasmine.any(Object)
      );
    }));

    xit('should handle seat with x=0 and y=0', fakeAsync(() => {
      const mockEmployee = { id: 1, name: 'Jane', surname: 'Doe', seatId: 123 };
      const mockSeats: Seat[] = [{
        id: 123,
        floorId: 5,
        x: 0,
        y: 0,
        seatNumber: 'A1',
        roomId: 10,
        roomName: 'Room A',
        floorName: 'Floor 5',
        width: 50,
        height: 30,
        rotation: 0,
        employees: [],
        createdAt: [],
        employeeIds: [],
        occupied: false
      }];

      const mockEvent = {
        option: { value: mockEmployee }
      } as MatAutocompleteSelectedEvent;

      mockEmployeeService.getEmployeeSeats.and.returnValue(of(mockSeats));

      component.onEmployeeSelected(mockEvent);
      tick();
      fixture.detectChanges();

      expect(mockSnackBar.open).toHaveBeenCalledWith(
        'No Room or Seat created yet',
        'Close',
        jasmine.any(Object)
      );
      expect(component.error()).toBe('No Room or Seat created yet');
    }));

    it('should handle unexpected response format', fakeAsync(() => {
      const mockEmployee = { id: 1, name: 'Jane', surname: 'Doe', seatId: 123 };
      const mockEvent = {
        option: { value: mockEmployee }
      } as MatAutocompleteSelectedEvent;

      mockEmployeeService.getEmployeeSeats.and.returnValue(of(null as unknown as Seat[]));
      spyOn(component.error, 'set');

      component.onEmployeeSelected(mockEvent);
      tick();

      expect(component.error.set).toHaveBeenCalledWith('Unexpected response format.');
    }));

    xit('should handle employee seats loading error', fakeAsync(() => {
      const mockEmployee = { id: 1, name: 'Jane', surname: 'Doe', seatId: 123 };
      const mockEvent = {
        option: { value: mockEmployee }
      } as MatAutocompleteSelectedEvent;

      spyOn(console, 'error');
      mockEmployeeService.getEmployeeSeats.and.returnValue(of([]));

      component.onEmployeeSelected(mockEvent);
      tick();
      fixture.detectChanges();

      // Should handle the empty array case
      expect(mockSnackBar.open).toHaveBeenCalled();
    }));
  });

  // Floor Control Tests
  describe('Floor Control', () => {
    it('should handle floor selection change', fakeAsync(() => {
      spyOn(component, 'loadFloorPlan');

      mockFloorService.loadFloor.and.returnValue(Promise.resolve());

      // Trigger initial ngOnInit and ngAfterViewInit
      // ngAfterViewInit will call setValue(9) which triggers the subscription in ngOnInit
      fixture.detectChanges();
      tick();

      // Check the signal value directly
      expect(component.loading()).toBeTrue();
    }));

    it('should handle null floor selection', () => {
      spyOn(component.loading, 'set');

      component.selectedFloorControl.setValue(null);

      // Should not set loading to true for null value
      expect(component.loading.set).not.toHaveBeenCalled();
    });
  });
});
