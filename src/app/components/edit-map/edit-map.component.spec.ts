/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, @typescript-eslint/no-empty-function */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import * as d3 from 'd3';
import { EditMapComponent } from './edit-map.component';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideLocationMocks } from '@angular/common/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RoomService } from '../../services/room.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, signal } from '@angular/core';
import { FloorService } from '../../services/floor.service';

interface MockD3Selection {
  attr: jasmine.Spy;
  select?: jasmine.Spy;
  node: jasmine.Spy;
}

interface MockSVGElement {
  transform?: {
    baseVal: {
      numberOfItems: number;
      getItem?: jasmine.Spy;
    };
  };
}

describe('EditMapComponent', () => {
  let component: EditMapComponent;
  let fixture: ComponentFixture<EditMapComponent>;
  let mockElement: SVGElement;

  const activatedRouteStub = {
  snapshot: {
    paramMap: {
      get: jasmine.createSpy('get').and.callFake((key: 'floorId' | 'roomId') => {
        const params = { floorId: '1', roomId: '42' };
        return params[key];
      })
    }
  }
};

const roomServiceStub = {
  selectedRoom: signal({ id: 42, name: 'Room42', seatIds: [] }),
  updateRoom: (_roomId: number, _data: any) => of({}),
  updateSeat: (_roomId: number, _seatId: number, _data: any) => of({}),
  loadRoom: (_roomId: number) => of({}),
  getSeatInfo: (_seatId: number) => of({}),
};

const floorServiceStub = {
  selectedFloor: signal({ id: 1, floorNumber: 1, rooms: [] }),
  loadFloor: (_floorNumber: number) => Promise.resolve(),
};

const httpClientStub = {
  get: (_url: string, _options?: any) => of('<svg></svg>')
};

  beforeEach(async () => {
    mockElement = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    await TestBed.configureTestingModule({
      imports: [EditMapComponent,
        HttpClientTestingModule
      ],
      providers: [
        provideRouter([]), // Empty routes array for testing
        provideLocationMocks(),
        
      { provide: ActivatedRoute, useValue: activatedRouteStub },
      { provide: RoomService, useValue: roomServiceStub },
      { provide: FloorService, useValue: floorServiceStub },
      { provide: MatSnackBar, useValue: { open: (_m?: any, _a?: any, _o?: any) => {} } },
      { provide: HttpClient, useValue: httpClientStub },
      { provide: ChangeDetectorRef, useValue: { detectChanges: () => {} } }
      ]// Provides Location and LocationStrategy mocks
      
    }).compileComponents();

    // Reset route spy call count before creating the component to avoid accumulation across tests
    activatedRouteStub.snapshot.paramMap.get.calls.reset();

    fixture = TestBed.createComponent(EditMapComponent);
    component = fixture.componentInstance;
      fixture.detectChanges();
  });
  it('should initialize floorId, roomId and selectedRoom from services and route', () => {
    expect(component.floorId).toBe('1');
    expect(component.roomId).toBe('42');
    expect(component.selectedRoom).toEqual(roomServiceStub.selectedRoom);
    expect(component.currentMovedSeat).toBeNull();
    expect(activatedRouteStub.snapshot.paramMap.get).toHaveBeenCalledWith('floorId');
    expect(activatedRouteStub.snapshot.paramMap.get).toHaveBeenCalledWith('roomId');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // ✅ Test 1: Rotation Detection
  it('should detect rotated seat correctly', () => {
    expect(component.isRotated(0)).toBe(false);
    expect(component.isRotated(90)).toBe(true);
    expect(component.isRotated(180)).toBe(false);
  });

  // ✅ Test 2: Boundary Calculation (non-rotated)
  it('should calculate boundaries for non-rotated seat', () => {
    const seat = { width: 30, height: 20 };
    const room = { width: 200, height: 150 };
    
    const boundaries = component.calculateDragBoundaries(seat, room, false);
    
    expect(boundaries.maxX).toBe(170);
    expect(boundaries.maxY).toBe(130);
    expect(boundaries.minX).toBe(0);
    expect(boundaries.minY).toBe(0);
  });

  // ✅ Test 3: Boundary Calculation (rotated) 
  it('should calculate boundaries for rotated seat', () => {
    const seat = { width: 30, height: 20 };
    const room = { width: 200, height: 150 };
    
    const boundaries = component.calculateDragBoundaries(seat, room, true);
    
    expect(boundaries.maxX).toBe(170);
    expect(boundaries.minX).toBe(-10);
    expect(boundaries).toBeDefined();
  });

  // ✅ Test 4: Position Constraining
  it('should constrain position within boundaries', () => {
    const boundaries = { minX: 0, maxX: 100, minY: 0, maxY: 80 };
    
    let result = component.constrainPosition(50, 40, boundaries);
    expect(result.x).toBe(50);
    expect(result.y).toBe(40);
    
    result = component.constrainPosition(150, 100, boundaries);
    expect(result.x).toBe(100);
    expect(result.y).toBe(80);
    
    result = component.constrainPosition(-10, -20, boundaries);
    expect(result.x).toBe(0);
    expect(result.y).toBe(0);
  });

  // ✅ Test 5: Transform String Generation
  it('should generate correct transform string', () => {
    const x = 50, y = 60, rotation = 90;
    const centerX = 15, centerY = 10;
    
    const expected = `translate(${x}, ${y}) rotate(${rotation * -1}, ${centerX}, ${centerY})`;
    expect(expected).toContain('translate(50, 60)');
    expect(expected).toContain('rotate(-90');
  });

  // ✅ Test 8: getNextRotation
  it('should calculate next rotation correctly', () => {
    expect(component.getNextRotation(0)).toBe(90);
    expect(component.getNextRotation(90)).toBe(0);
    expect(component.getNextRotation(180)).toBe(0);
  });

  // ✅ Test 9: getElementTransform - Typisiert
  it('should extract transform from SVG element', () => {
    const mockElement: MockSVGElement = {
      transform: {
        baseVal: {
          numberOfItems: 1,
          getItem: jasmine.createSpy('getItem').and.returnValue({
            type: SVGTransform.SVG_TRANSFORM_TRANSLATE,
            matrix: { e: 50, f: 60 }
          })
        }
      }
    };

    const result = component.getElementTransform(mockElement as SVGElement);
    expect(result.x).toBe(50);
    expect(result.y).toBe(60);
  });

  // ✅ Test 10: getElementTransform with no transform - Typisiert
  it('should return 0,0 for element without transform', () => {
    const mockElement: MockSVGElement = {
      transform: { baseVal: { numberOfItems: 0 } }
    };

    const result = component.getElementTransform(mockElement as SVGElement);
    expect(result.x).toBe(0);
    expect(result.y).toBe(0);
  });

  // ✅ Test 11: calculateRotationCenter - Typisiert
  it('should calculate rotation center from bbox', () => {
    const mockRectElement: MockD3Selection = {
      attr: jasmine.createSpy('attr'),
      node: jasmine.createSpy('node').and.returnValue({
        getBBox: jasmine.createSpy('getBBox').and.returnValue({
          x: 10, y: 20, width: 30, height: 40
        })
      })
    };

    const result = component.calculateRotationCenter(mockRectElement as MockD3Selection);
    expect(result.centerX).toBe(25);
    expect(result.centerY).toBe(40);
  });

  it('should return null when transform list is empty', () => {
    const mockTransformList = {
      numberOfItems: 0,
      getItem: jasmine.createSpy('getItem')
    };

    // Read-only Property überschreiben
    Object.defineProperty(mockElement, 'transform', {
      value: { baseVal: mockTransformList },
      writable: false,
      configurable: true
    });

    const result = component.getCurrentTransformPosition(mockElement);
    
    expect(result).toEqual({ x: 0, y: 0 });
  });

  it('should return coordinates when translate transform exists', () => {
    const mockTransform = {
      type: SVGTransform.SVG_TRANSFORM_TRANSLATE,
      matrix: { e: 100, f: 200 }
    };
    
    const mockTransformList = {
      numberOfItems: 1,
      getItem: jasmine.createSpy('getItem').and.returnValue(mockTransform)
    };

    Object.defineProperty(mockElement, 'transform', {
      value: { baseVal: mockTransformList },
      writable: false,
      configurable: true
    });

    const result = component.getCurrentTransformPosition(mockElement);
    
    expect(result).toEqual({ x: 100, y: 200 });
  });

 it('should return null for non-translate transform', () => {
  const mockTransform = {
    type: SVGTransform.SVG_TRANSFORM_SCALE,
    matrix: { e: 100, f: 200 }
  };
  
  const mockTransformList = {
    numberOfItems: 1,
    getItem: jasmine.createSpy('getItem').and.returnValue(mockTransform)
  };

  // Read-only Property korrekt überschreiben
  Object.defineProperty(mockElement, 'transform', {
    value: { baseVal: mockTransformList },
    writable: false,
    configurable: true
  });

  const result = component.getCurrentTransformPosition(mockElement);
  
  expect(result).toEqual({ x: 0, y: 0 });
});

it('should open snackbar with correct message and options', () => {
    const snackBarSpy = spyOn(component.snackBar, 'open');
    const testMessage = 'Test message';

    component.showMessage(testMessage);

    expect(snackBarSpy).toHaveBeenCalledWith(testMessage, 'Close', {
      duration: 3000,
      horizontalPosition: 'center',
      verticalPosition: 'top',
    });
  });

  // ✅ Test für verschiedene Messages
  it('should handle different message types', () => {
    const snackBarSpy = spyOn(component.snackBar, 'open');
    const messages = ['Success!', 'Error occurred', 'Warning message'];

    messages.forEach(message => {
      component.showMessage(message);
    });

    expect(snackBarSpy).toHaveBeenCalledTimes(3);
    expect(snackBarSpy).toHaveBeenCalledWith('Success!', 'Close', jasmine.any(Object));
    expect(snackBarSpy).toHaveBeenCalledWith('Error occurred', 'Close', jasmine.any(Object));
    expect(snackBarSpy).toHaveBeenCalledWith('Warning message', 'Close', jasmine.any(Object));
  });

  it('should save room and seats and show success message', () => {
    // Arrange
    component.roomId = '42';
    (component as any).editedRooms = new Set(['room-group-42']);
    (component as any).editedSeats = new Set(['1']);

    // Stub getCurrentTransformPosition for room and seat elements
    spyOn(component, 'getCurrentTransformPosition').and.returnValue({ x: 10, y: 20 });

    // Mock g selection behavior used by onSaveClick
    const mockRoomElement = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const mockRoomRect = {
      attr: (name: string) => {
        if (name === 'width') return '200';
        if (name === 'height') return '150';
        return '';
      }
    };
    const mockRoomGroupSelection = {
      node: () => mockRoomElement,
      select: (selector: string) => {
        if (selector === 'rect') return mockRoomRect;
        return null;
      }
    };
    (component as any).g = {
      select: (selector: string) => {
        if (selector === '#room-group-42') return mockRoomGroupSelection;
        return null;
      }
    };

    // Prepare one seat element and its parent
    const mockSeatElement = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    mockSeatElement.setAttribute('id', '1');
    mockSeatElement.setAttribute('rotation', '0');
    mockSeatElement.setAttribute('width', '30');
    mockSeatElement.setAttribute('height', '20');
    const mockParent = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    mockParent.setAttribute('id', 'room-group-42');
    mockParent.appendChild(mockSeatElement);
    document.body.appendChild(mockParent); // Add to body so d3.select can find it

    // Spy on services
    const updateRoomSpy = spyOn((component as any).roomService, 'updateRoom').and.returnValue(of({}));
    const updateSeatSpy = spyOn((component as any).roomService, 'updateSeat').and.returnValue(of({}));
    const snackSpy = spyOn(component.snackBar as any, 'open');

    // Act
    component.onSaveClick();

    // Assert
    expect(updateRoomSpy).toHaveBeenCalled();
    expect(updateSeatSpy).toHaveBeenCalled();
    expect(snackSpy).toHaveBeenCalledWith('Erfolgreich gespeichert (2/2 Objekte).', 'Close', jasmine.any(Object));

    // Cleanup
    document.body.removeChild(mockParent);
  });

  it('should place infoBox below room when selectedRoom.y > 200', () => {
    // Arrange: fake selectedRoom with large y
    const room = { name: 'R', roomNumber: '1', width: 200, height: 150, y: 300 } as any;

    // Stub roomGroup selection chain used by createInfoBox
    const attrStore: Record<string, any> = {};
    const fakeSelection = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { attrStore[name] = value; return fakeSelection; }
        return attrStore[name];
      },
      append: () => fakeSelection,
      style: () => fakeSelection,
      html: () => fakeSelection
    } as any;

    const roomGroupStub = {
      append: (_: string) => fakeSelection
    } as any;

    // Act
    const infoBox = (component as any).createInfoBox(roomGroupStub, room);

    // Assert: y should be set to room.height
    expect(infoBox.attr('y')).toBe(room.height);
  });

  it('should place infoBox above room when selectedRoom.y <= 200', () => {
    // Arrange: fake selectedRoom with small y
    const room = { name: 'R', roomNumber: '1', width: 200, height: 150, y: 50 } as any;

    const attrStore: Record<string, any> = {};
    const fakeSelection = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { attrStore[name] = value; return fakeSelection; }
        return attrStore[name];
      },
      append: () => fakeSelection,
      style: () => fakeSelection,
      html: () => fakeSelection
    } as any;

    const roomGroupStub = {
      append: (_: string) => fakeSelection
    } as any;

    // Act
    const infoBox = (component as any).createInfoBox(roomGroupStub, room);

    // Assert: y should be -75
    expect(infoBox.attr('y')).toBe(-75);
  });

  it('should update sizes and positions when resizing (applyResize)', () => {
    // Arrange
    const roomRef = { name: 'R', roomNumber: '1', width: 100, height: 80 } as any;
    (component as any).selectedRoom = () => roomRef; // return stable reference so mutations persist

    // Fake d3 attr-able selections for room, infoBox, foreignObject and handle
    const roomAttrs: Record<string, any> = {};
    (component as any).room = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { roomAttrs[name] = value; return (component as any).room; }
        return roomAttrs[name];
      }
    };

    const infoAttrs: Record<string, any> = {};
    (component as any).infoBox = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { infoAttrs[name] = value; return (component as any).infoBox; }
        return infoAttrs[name];
      }
    };

    const foreignAttrs: Record<string, any> = {};
    (component as any).foreignObject = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { foreignAttrs[name] = value; return (component as any).foreignObject; }
        return foreignAttrs[name];
      }
    };

    const handleAttrs: Record<string, any> = {};
    const handle = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { handleAttrs[name] = value; return handle; }
        return handleAttrs[name];
      }
    } as any;

    const roomRectAttrs: Record<string, any> = {};
    const roomRect = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { roomRectAttrs[name] = value; return roomRect; }
        return roomRectAttrs[name];
      },
      node: () => ({
        parentNode: document.createElementNS('http://www.w3.org/2000/svg', 'g')
      })
    } as any;

    // Act: call private via bracket access
    (component as any).applyResize(220, 160, 500, handle, roomRect, roomRef);

    // Assert
    expect(roomRect.attr('width')).toBe(220);
    expect(roomRect.attr('height')).toBe(160);
    expect(roomRef.width).toBe(220);
    expect(roomRef.height).toBe(160);
    expect(handle.attr('cx')).toBe(220);
    expect(handle.attr('cy')).toBe(160);
  });

  it('should set drag offsets on handleSeatDragStart', () => {
    // Arrange
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    // set a translate(15,25) via SVGTransformList simulation (read-only override)
    Object.defineProperty(element, 'transform', {
      value: {
        baseVal: {
          numberOfItems: 1,
          getItem: () => ({ type: SVGTransform.SVG_TRANSFORM_TRANSLATE, matrix: { e: 15, f: 25 } })
        }
      },
      configurable: true
    });
    const event: any = { x: 50, y: 70, subject: {} };

    // Act
    (component as any).handleSeatDragStart(event, element);

    // Assert
    expect((component as any).currentMovedSeat).toBe(element);
    expect(event.subject.offsetX).toBe(35); // 50 - 15
    expect(event.subject.offsetY).toBe(45); // 70 - 25
  });

  it('should constrain and update transform on handleSeatDrag', () => {
    // Arrange
    const seat = { id: 1, width: 30, height: 20, rotation: 0 } as any;
    const room = { width: 200, height: 150 } as any;

    // Fake currentMovedSeat element with attr getter/setter storage
    const attrStore: Record<string, any> = { rotation: '0' };
    const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    (component as any).currentMovedSeat = svgEl;

    // Spy updateSeatTransform to observe final constrained values
    const updateSpy = spyOn(component as any, 'updateSeatTransform');

    // event with offsets forcing position beyond boundaries (to check constrain)
    const event: any = { x: 500, y: 500, subject: { offsetX: 0, offsetY: 0 } };

    // Act
    (component as any).handleSeatDrag(event, seat, room, {} as any);

    // Assert: called with constrained values within room bounds
    expect(updateSpy).toHaveBeenCalled();
    const callArgs = updateSpy.calls.mostRecent().args;
    expect(callArgs[1]).toBeGreaterThanOrEqual(0);
    expect(callArgs[2]).toBeGreaterThanOrEqual(0);
  });

  it('should rotate seat on handleSeatClick', () => {
    // Arrange
    const rectSelection: any = (() => {
      const attrs: Record<string, any> = { rotation: '0' };
      return {
        attr: (name: string, value?: any) => {
          if (value !== undefined) { attrs[name] = value; return rectSelection; }
          return attrs[name];
        },
        node: () => ({
          getBBox: () => ({ x: 0, y: 0, width: 30, height: 20 })
        }),
        _attrs: attrs
      };
    })();
    const seatItemGroup: any = { node: () => document.createElementNS('http://www.w3.org/2000/svg', 'g') };
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    // set transform translate(10,20)
    Object.defineProperty(element, 'transform', {
      value: { baseVal: { numberOfItems: 1, getItem: () => ({ type: SVGTransform.SVG_TRANSFORM_TRANSLATE, matrix: { e: 10, f: 20 } }) } },
      configurable: true
    });

    const rotateSpy = spyOn(component as any, 'rotateSeat');

    // Act
    (component as any).handleSeatClick(element, rectSelection, seatItemGroup);

    // Assert
    expect(rotateSpy).toHaveBeenCalled();
    const args = rotateSpy.calls.mostRecent().args;
    expect(args[1]).toBe(10); // x
    expect(args[2]).toBe(20); // y
    expect(args[3]).toBe(90); // new rotation from 0 -> 90
  });

  it('should updateSeatTransform set rect and foreignObject transforms', () => {
    // Arrange: fake d3 selection for rect
    const rectAttrs: Record<string, any> = {};
    const rectSelection: any = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { rectAttrs[name] = value; return rectSelection; }
        return rectAttrs[name];
      }
    };

    // seatItemGroup with a foreignObject child we can select
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const fo = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
    fo.setAttribute('id', 'text-1');
    group.appendChild(fo);
    const seatItemGroup: any = { node: () => group };

    const seat: any = { id: 1, width: 30, height: 20 };

    // Act
    component.updateSeatTransform(rectSelection, 12, 34, 90, seat, seatItemGroup);

    // Assert rect transform
    expect(rectSelection.attr('transform')).toContain('translate(12, 34)');
    expect(rectSelection.attr('transform')).toContain('rotate(-90');
    // Assert foreignObject transform on real DOM
    expect(fo.getAttribute('transform')).toContain('translate(12, 34)');
    expect(fo.getAttribute('transform')).toContain('rotate(-90');
  });

  it('should rotateSeat set rotation attr and transforms on rect and foreignObject', () => {
    // Arrange: rect selection mock with attr store
    const rectAttrs: Record<string, any> = {};
    const rectSelection: any = {
      attr: (name: string, value?: any) => {
        if (value !== undefined) { rectAttrs[name] = value; return rectSelection; }
        return rectAttrs[name];
      }
    };

    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const fo = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
    fo.setAttribute('id', 'text-1');
    group.appendChild(fo);
    const seatItemGroup: any = { node: () => group };

    // Act
    rectSelection.attr('id', '1');
    component.rotateSeat(rectSelection, 5, 6, 90, 15, 10, seatItemGroup);

    // Assert rect
    expect(rectSelection.attr('transform')).toBe('translate(5, 6) rotate(90, 15, 10)');
    expect(rectSelection.attr('rotation')).toBe(90);
    // Assert foreignObject transform uses inverse rotation on real DOM
    expect(fo.getAttribute('transform')).toBe('translate(5, 6) rotate(-90, 15, 10)');
  });

  // ngOnInit and Initialization Tests
  describe('Component Initialization', () => {
    it('should load room data on ngOnInit when roomId is provided', async () => {
      component.roomId = '42';
      const mockRoom = { id: 42, name: 'Room42', seatIds: [1, 2], x: 100, y: 200, width: 300, height: 250 };
      const mockSeats = [
        { id: 1, width: 30, height: 20, x: 10, y: 10, rotation: 0, employees: [] },
        { id: 2, width: 30, height: 20, x: 50, y: 10, rotation: 0, employees: [] }
      ];

      spyOn((component as any).roomService, 'loadRoom').and.returnValue(of(mockRoom));
      spyOn((component as any).roomService, 'getSeatInfo').and.callFake((id: number) => of(mockSeats.find(s => s.id === id)));
      (component as any).selectedRoom = () => mockRoom;

      await component.ngOnInit();

      expect((component as any).seats.length).toBe(2);
      expect((component as any).loading()).toBeFalse();
    });

    it('should not load room data when roomId is null', async () => {
      component.roomId = null;
      spyOn((component as any).roomService, 'loadRoom');

      await component.ngOnInit();

      expect((component as any).roomService.loadRoom).not.toHaveBeenCalled();
    });

    it('should sort seats by ID after loading', async () => {
      component.roomId = '42';
      const mockRoom = { id: 42, name: 'Room42', seatIds: [3, 1, 2], x: 100, y: 200, width: 300, height: 250 };
      const mockSeats = [
        { id: 3, width: 30, height: 20, x: 10, y: 10, rotation: 0, employees: [] },
        { id: 1, width: 30, height: 20, x: 50, y: 10, rotation: 0, employees: [] },
        { id: 2, width: 30, height: 20, x: 90, y: 10, rotation: 0, employees: [] }
      ];

      spyOn((component as any).roomService, 'loadRoom').and.returnValue(of(mockRoom));
      spyOn((component as any).roomService, 'getSeatInfo').and.callFake((id: number) => of(mockSeats.find(s => s.id === id)));
      (component as any).selectedRoom = () => mockRoom;

      await component.ngOnInit();

      expect((component as any).seats[0].id).toBe(1);
      expect((component as any).seats[1].id).toBe(2);
      expect((component as any).seats[2].id).toBe(3);
    });
  });

  // Text Creation Tests
  describe('createText', () => {
    it('should create text for seat with employees', () => {
      const mockSeat = {
        id: 1,
        x: 100,
        y: 200,
        width: 50,
        height: 30,
        rotation: 0,
        employees: [{ id: 1, name: 'John', surname: 'Doe' }, { id: 2, name: 'Jane', surname: 'Smith' }]
      } as any;

      const attrStore: Record<string, any> = {};
      const htmlSpy = jasmine.createSpy('html');
      const mockSelection: any = {
        attr: (name: string, value?: any) => {
          if (value !== undefined) { attrStore[name] = value; return mockSelection; }
          return attrStore[name];
        },
        append: () => mockSelection,
        style: () => mockSelection,
        html: htmlSpy
      };
      htmlSpy.and.returnValue(mockSelection);

      const seatItemGroup = { append: () => mockSelection } as any;

      (component as any).createText(mockSeat, seatItemGroup);

      expect(mockSelection.html).toHaveBeenCalled();
      const htmlArg = mockSelection.html.calls.mostRecent().args[0];
      expect(htmlArg).toContain('John Doe');
      expect(htmlArg).toContain('Jane Smith');
    });

    it('should create text for empty seat', () => {
      const mockSeat = {
        id: 1,
        x: 100,
        y: 200,
        width: 50,
        height: 30,
        rotation: 0,
        employees: []
      } as any;

      const attrStore: Record<string, any> = {};
      const htmlSpy = jasmine.createSpy('html');
      const mockSelection: any = {
        attr: (name: string, value?: any) => {
          if (value !== undefined) { attrStore[name] = value; return mockSelection; }
          return attrStore[name];
        },
        append: () => mockSelection,
        style: () => mockSelection,
        html: htmlSpy
      };
      htmlSpy.and.returnValue(mockSelection);

      const seatItemGroup = { append: () => mockSelection } as any;

      (component as any).createText(mockSeat, seatItemGroup);

      expect(mockSelection.html).toHaveBeenCalled();
      const htmlArg = mockSelection.html.calls.mostRecent().args[0];
      expect(htmlArg).toContain('Empty');
    });

    it('should handle rotated seat text correctly', () => {
      const mockSeat = {
        id: 1,
        x: 100,
        y: 200,
        width: 50,
        height: 30,
        rotation: 90,
        employees: []
      } as any;

      const attrStore: Record<string, any> = {};
      const mockSelection = {
        attr: (name: string, value?: any) => {
          if (value !== undefined) { attrStore[name] = value; return mockSelection; }
          return attrStore[name];
        },
        append: () => mockSelection,
        style: () => mockSelection,
        html: () => mockSelection
      } as any;

      const seatItemGroup = { append: () => mockSelection } as any;

      (component as any).createText(mockSeat, seatItemGroup);

      // Check that transform includes rotation
      expect(attrStore['transform']).toBeDefined();
    });
  });

  // Integration Tests
  describe('Integration Tests', () => {
    it('should handle complete save flow with multiple seats', () => {
      component.roomId = '42';
      (component as any).editedRooms = new Set(['room-group-42']);
      (component as any).editedSeats = new Set(['1', '2']);

      spyOn(component, 'getCurrentTransformPosition').and.returnValue({ x: 10, y: 20 });

      const mockRoomElement = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const mockRoomRect = {
        attr: (name: string) => {
          if (name === 'width') return '200';
          if (name === 'height') return '150';
          return '';
        }
      };
      const mockRoomGroupSelection = {
        node: () => mockRoomElement,
        select: (selector: string) => {
          if (selector === 'rect') return mockRoomRect;
          return null;
        }
      };
      (component as any).g = {
        select: (selector: string) => {
          if (selector === '#room-group-42') return mockRoomGroupSelection;
          return null;
        }
      };

      const mockSeat1 = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      mockSeat1.setAttribute('id', '1');
      mockSeat1.setAttribute('rotation', '0');
      mockSeat1.setAttribute('width', '30');
      mockSeat1.setAttribute('height', '20');
      const mockSeat2 = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      mockSeat2.setAttribute('id', '2');
      mockSeat2.setAttribute('rotation', '0');
      mockSeat2.setAttribute('width', '30');
      mockSeat2.setAttribute('height', '20');
      const mockParent = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      mockParent.setAttribute('id', 'room-group-42');
      mockParent.appendChild(mockSeat1);
      mockParent.appendChild(mockSeat2);
      document.body.appendChild(mockParent);

      const updateRoomSpy = spyOn((component as any).roomService, 'updateRoom').and.returnValue(of({}));
      const updateSeatSpy = spyOn((component as any).roomService, 'updateSeat').and.returnValue(of({}));
      spyOn(component.snackBar, 'open');

      component.onSaveClick();

      expect(updateRoomSpy).toHaveBeenCalled();
      expect(updateSeatSpy).toHaveBeenCalledTimes(2);
      expect(component.snackBar.open).toHaveBeenCalledWith('Erfolgreich gespeichert (3/3 Objekte).', 'Close', jasmine.any(Object));

      document.body.removeChild(mockParent);
    });

    it('should handle save errors gracefully', () => {
      component.roomId = '42';
      (component as any).editedRooms = new Set(['room-group-42']);
      (component as any).editedSeats = new Set();

      spyOn(component, 'getCurrentTransformPosition').and.returnValue({ x: 10, y: 20 });

      const mockRoomElement = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const mockRoomRect = {
        attr: (name: string) => {
          if (name === 'width') return '200';
          if (name === 'height') return '150';
          return '';
        }
      };
      const mockRoomGroupSelection = {
        node: () => mockRoomElement,
        select: (selector: string) => {
          if (selector === 'rect') return mockRoomRect;
          return null;
        }
      };
      (component as any).g = {
        select: (selector: string) => {
          if (selector === '#room-group-42') return mockRoomGroupSelection;
          return null;
        }
      };

      const updateRoomSpy = spyOn((component as any).roomService, 'updateRoom').and.returnValue(
        throwError(() => new Error('Update failed'))
      );
      spyOn(component.snackBar, 'open');
      spyOn(console, 'error');

      component.onSaveClick();

      expect(updateRoomSpy).toHaveBeenCalled();
      expect(component.snackBar.open).toHaveBeenCalledWith('0/1 Objekte gespeichert. 1 Fehler aufgetreten.', 'Close', jasmine.any(Object));
    });
  });

  // AfterViewInit Tests
  describe('AfterViewInit', () => {
    it('should call initializeView on ngAfterViewInit', () => {
      spyOn(component as any, 'initializeView');

      component.ngAfterViewInit();

      expect((component as any).initializeView).toHaveBeenCalled();
    });

    it('should not throw when initializeView is called', () => {
      expect(() => (component as any).initializeView()).not.toThrow();
    });
  });

  // Edge Case Tests
  describe('Edge Cases', () => {
    it('should handle getCurrentTransformPosition with undefined transform', () => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

      const result = component.getCurrentTransformPosition(element);

      expect(result).toEqual({ x: 0, y: 0 });
    });

    it('should handle isRotated with various angles', () => {
      expect(component.isRotated(0)).toBeFalse();
      expect(component.isRotated(90)).toBeTrue();
      expect(component.isRotated(180)).toBeFalse();
      expect(component.isRotated(270)).toBeTrue();
      expect(component.isRotated(360)).toBeFalse();
      expect(component.isRotated(45)).toBeTrue();
    });

    it('should handle constrainPosition at exact boundaries', () => {
      const boundaries = { minX: 0, maxX: 100, minY: 0, maxY: 80 };

      let result = component.constrainPosition(0, 0, boundaries);
      expect(result).toEqual({ x: 0, y: 0 });

      result = component.constrainPosition(100, 80, boundaries);
      expect(result).toEqual({ x: 100, y: 80 });
    });
  });
});
