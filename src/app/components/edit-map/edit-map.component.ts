import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, inject, OnInit, Signal, signal, ViewChild, DestroyRef } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import * as d3 from 'd3';
import { Room } from '../../interfaces/room.interface';
import { RoomService } from '../../services/room.service';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, forkJoin, of, Observable, catchError } from 'rxjs';
import { Seat } from '../../interfaces/seat.interface';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import { FloorService } from '../../services/floor.service';

interface DragBoundaries {
  maxX: number;
  minX: number;
  maxY: number;
  minY: number;
}

interface Position {
  x: number;
  y: number;
}

interface SeatDimensions{
  width: number;
  height: number;
}

interface RoomDimensions{
  width: number;
  height: number;
}

interface D3Selection {
  attr: (name: string, value?: string | number) => D3Selection | string;
  node: () => Element | null;
}

interface SeatItemGroup {
  node: () => Element | null;
}

@Component({
  selector: 'app-edit-map',
  standalone: true,
  imports: [
    MatButtonModule,
    MatSnackBarModule,
    RouterModule
  ],
  templateUrl: './edit-map.component.html',
  styleUrls: ['./edit-map.component.scss']
})
export class EditMapComponent implements OnInit, AfterViewInit{
  selectedRoomControl = new FormControl<number | null>(null);
  selectedRoom!: Signal<Room | null>;
  floorId: string | null;
  private readonly destroyRef = inject(DestroyRef);
  roomId: string | null;
  
  private readonly floorService = inject(FloorService);
  selectedFloor = this.floorService.selectedFloor;

  @ViewChild('canvasContainer', { static: false }) canvasContainer!: ElementRef;
    private readonly roomObj: Room | null = null;
    private svg!: d3.Selection<SVGSVGElement, unknown, null, undefined>;
    private g!: d3.Selection<SVGGElement, unknown, null, undefined>;
    private roomGroup!: d3.Selection<SVGGElement, unknown, null, undefined>;
    private room!: d3.Selection<SVGRectElement, unknown, null, undefined>;
    private readonly seat!: d3.Selection<SVGRectElement, unknown, null, undefined>;
    private seatGroup!: d3.Selection<SVGGElement, unknown, null, undefined>;
    private readonly text!: d3.Selection<SVGTextElement, unknown, null, undefined>;
    private readonly seatsGeometry = new Set<d3.Selection<SVGRectElement, unknown, null, undefined>>();
    private zoom!: d3.ZoomBehavior<SVGSVGElement, unknown>;
    private seats: Seat[] = [];
    private allSeats: Set<d3.Selection<SVGRectElement, unknown, null, undefined>> = new Set<d3.Selection<SVGRectElement, unknown, null, undefined>>();
    private editedSeats: Set<string> = new Set<string>();
    private editedRooms: Set<string> = new Set<string>();
    private infoBox!: d3.Selection<SVGRectElement, unknown, null, undefined>;
    private foreignObject!: d3.Selection<SVGForeignObjectElement, unknown, null, undefined>;
    private readonly apiUrl = environment.apiBaseUrl;
    public currentMovedSeat: SVGElement | null;
    
    // Signals for reactive state management
    loading = signal<boolean>(false);
    error = signal<string | null>(null);
  
    constructor(
      private readonly route: ActivatedRoute,
      private readonly roomService: RoomService,
      public snackBar: MatSnackBar,
      private readonly http: HttpClient,
      private readonly cdRef: ChangeDetectorRef
      ) {
        this.floorId = this.route.snapshot.paramMap.get('floorId');
        this.roomId = this.route.snapshot.paramMap.get('roomId');
        this.selectedRoom = this.roomService.selectedRoom;
        this.currentMovedSeat = null;
      }
  
    async ngOnInit() {

      if(this.floorId){
        this.loading.set(true);
        await this.floorService.loadFloor(Number(this.floorId));
        console.log('Floor loaded:', this.selectedFloor());
        this.initializeSvg(Number(this.floorId));
        this.loading.set(false);
      }

      if (this.roomId) {
        this.loading.set(true);
        const room = await firstValueFrom(this.roomService.loadRoom(Number.parseInt(this.roomId)));
        
        const seatIds = room.seatIds || [];
        const seatPromises = seatIds.map(seatId => {
          return firstValueFrom(this.roomService.getSeatInfo(seatId));
        });

        this.seats = await Promise.all(seatPromises);
        // Sort seats by ID for consistent ordering
        this.seats.sort((a, b) => a.id - b.id);
        
        if (this.selectedRoom()) {
          this.initializeSvg(Number(this.floorId));
          this.loading.set(false);
        }
      }
    }

  private loadFloorPlan(floorNumber: number): void {
    // this.initliazing.set(true);
    // this.loading.set(true);
    // this.error.set(null);
    // this.svgNotAvailable.set(false);

    this.initializeSvg(floorNumber);
  }

  ngAfterViewInit(): void {
    // Initialize view after component is ready
    this.initializeView();
  }
  
  private initializeView(): void {
    // View initialization logic will be added here if needed
  }
  
    onSaveClick(): void{
      const roomUpdates: Observable<Room | { error: boolean, type: string, id: number }>[] = [];
      const seatUpdates: Observable<Seat | { error: boolean, type: string, id: number }>[] = [];

      // Collect room updates
      if(this.editedRooms){
        this.editedRooms.forEach((id) => {
          const roomGroup = this.g.select(`#${id}`);
          const roomNode = roomGroup.node() as SVGElement;
          const { x, y } = this.getCurrentTransformPosition(roomNode);
          const roomRect = roomGroup.select('rect');
          
          const roomId = Number(id.replace('room-group-', ''));
          const roomData: Partial<Room> = {
            id: roomId,
            x: x,
            y: y,
            width: Number.parseFloat(roomRect.attr('width')),
            height: Number.parseFloat(roomRect.attr('height')),
          };
          
          roomUpdates.push(this.roomService.updateRoom(roomId, roomData).pipe(
            catchError(error => {
              console.error(`Failed to update room ${roomId}:`, error);
              return of({ error: true, type: 'room', id: roomId });
            })
          ));
        });
      }

      // Collect seat updates
      if(this.editedSeats){
        this.editedSeats.forEach((id) => {
          const seat = d3.select(`[id="${id}"]`);
          const seatNode = seat.node() as SVGElement;  
          
          const parentGroup = seatNode.parentNode as SVGElement;
          const parentId = parentGroup.getAttribute('id') || '';
          const roomId = Number(parentId.replace('room-group-', ''));

          const { x, y } = this.getCurrentTransformPosition(seatNode);

          const seatData = {
            id: Number(seat.attr('id')),
            roomId: roomId,
            rotation: Number.parseFloat(seat.attr('rotation') || '0'),
            x: x,
            y: y,
            width: Number.parseFloat(seat.attr('width')),
            height: Number.parseFloat(seat.attr('height'))
          };

          seatUpdates.push(this.roomService.updateSeat(seatData.roomId, Number(seatData.id), seatData).pipe(
            catchError(error => {
              console.error(`Failed to update seat ${seatData.id}:`, error);
              return of({ error: true, type: 'seat', id: seatData.id });
            })
          ));
        });
      }

      const allUpdates = [...roomUpdates, ...seatUpdates];
      
      if (allUpdates.length === 0) {
        this.showMessage('Keine Änderungen zum Speichern vorhanden.');
        return;
      }

      this.loading.set(true);
      forkJoin(allUpdates)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (results) => {
            this.loading.set(false);
            const errors = results.filter(r => r && 'error' in r).length;
            const total = results.length;
            const successful = total - errors;

            if (errors === 0) {
              this.showMessage(`Erfolgreich gespeichert (${total}/${total} Objekte).`);
              this.editedRooms.clear();
              this.editedSeats.clear();
              // Synchronize the global floor service state after saving
              if (this.floorId) {
                this.floorService.loadFloor(Number(this.floorId), true);
              }
            } else {
              this.showMessage(`${successful}/${total} Objekte gespeichert. ${errors} Fehler aufgetreten.`);
            }
          },
          error: (err) => {
            this.loading.set(false);
            console.error('Unexpected error during batch save:', err);
            this.showMessage('Ein unerwarteter Fehler ist beim Speichern aufgetreten.');
          }
        });
    }

    showMessage(message: string): void {
      this.snackBar.open(message, 'Close', {
        duration: 3000,
        horizontalPosition: 'center',
        verticalPosition: 'top',
      });
    }

    private initializeSvg(floorNumber: number): void {
      console.log('Initializing SVG for floor', floorNumber);
      const container = this.canvasContainer.nativeElement;
      
      // Create the main SVG container with D3
      this.svg = d3.select(container)
        .append('svg')
        .attr('width', '100%')
        .attr('height', '100%')
        .style('border', '1px solid #e0e0e0')
        .style('border-radius', '8px')
        .style('box-shadow', '0 2px 8px rgba(0, 0, 0, 0.1)')
        .style('background', 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)');
  
      // Create a background group for the floor plan SVG
      // This layer will contain the imported background SVG
      const backgroundGroup = this.svg.append('g')
        .attr('class', 'background-layer');
  
      // Create the main group for interactive elements
      // This layer will contain rooms, seats, and handles
      this.g = this.svg.append('g')
        .attr('class', 'interactive-layer');
  
        // Load the background SVG using Angular HttpClient (which goes through auth interceptor)
      console.log(`Loading SVG from: ${this.apiUrl}/floors/${floorNumber}/svg`);
      this.http.get(`${this.apiUrl}/floors/${floorNumber}/svg`, { 
        responseType: 'text',
        headers: { 'Accept': 'image/svg+xml' }
      }).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (svgText) => {
          this.loading.set(false);
          
          // Parse the SVG text into a DOM element
          const parser = new DOMParser();
          const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
          const backgroundSvg = svgDoc.documentElement;
          
          // Extract the viewBox from the original SVG to maintain proportions
          const viewBox = backgroundSvg.getAttribute('viewBox');
          
          console.log('SVG loaded successfully, viewBox:', viewBox);
          
          // Set the viewBox on our main SVG to match the background
          let svgWidth = 0;
          let svgHeight = 0;

          if (viewBox) {
            this.svg.attr('viewBox', viewBox);
            const viewBoxParts = viewBox.split(' ');
            if (viewBoxParts.length === 4) {
              svgWidth = Number(viewBoxParts[2]);
              svgHeight = Number(viewBoxParts[3]);
            }
          } else {
            // Fallback if viewBox is not present, use explicit width/height
            svgWidth = Number(backgroundSvg.getAttribute('width')) || 0;
            svgHeight = Number(backgroundSvg.getAttribute('height')) || 0;
          }

          d3.select(backgroundSvg).attr('preserveAspectRatio', 'none');

          // Hardcoded width/height for specific floor numbers - this should be dynamically handled eventually
          if (floorNumber == 2) {
            d3.select(backgroundSvg)
              .attr('width', 3300)
              .attr('height', 1325);
            svgWidth = 3300;
            svgHeight = 1325;
          } else if(floorNumber == 7){
            d3.select(backgroundSvg)
              .attr('width', "2400pt")
              .attr('height', "750pt");
            svgWidth = 2400; // assuming 1pt = 1px for calculation
            svgHeight = 750;
          } else if(floorNumber == 8){
            d3.select(backgroundSvg)
              .attr('width', "2400pt")
              .attr('height', "650pt");
            svgWidth = 2400;
            svgHeight = 650;
          } else if(floorNumber == 9){
            d3.select(backgroundSvg)
              .attr('width', "2300pt")
              .attr('height', "700pt");
            svgWidth = 2300;
            svgHeight = 700;
          }
          
          // Append the background SVG content to our background layer
          (backgroundGroup.node() as Element).appendChild(backgroundSvg);
          
          // Configure D3 zoom behavior for pan and zoom functionality
          this.configureZoom(backgroundGroup, svgWidth, svgHeight);

          this.drawRoomsAndSeats(this.g);
        },
        error: () => {
          this.loading.set(false);
          console.warn('Floor plan SVG not available in edit mode, using white background fallback');
          
          // Default white background and viewBox for new floors
          const svgWidth = 2000;
          const svgHeight = 1000;
          this.svg.attr('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
          this.svg.style('background', '#ffffff');
          
          this.configureZoom(backgroundGroup, svgWidth, svgHeight);
          this.drawRoomsAndSeats(this.g);
        }
      });
    }

    private drawRoomsAndSeats(g: d3.Selection<SVGGElement, unknown, null, undefined>): void {

      const rooms = this.selectedFloor()?.rooms || [];
      
      const roomGroups = rooms.map(room => {
        const roomGroup = g.append('g')
          .attr('id', `room-group-${room.id}`)
          .attr('class', 'room-group');
          
        if(room.x != null && room.y != null) {
          this.drawRoomContainer(roomGroup, room);
        } 

        const infoBox = this.createInfoBox(roomGroup, room);
        const foreignObject = roomGroup.selectChild('foreignObject');

        // Information for dragging
        const INFOBOX_Y_THRESHOLD = Number(this.floorId) == 2 ? 750 : 200;
        const INFOBOX_Y_OFFSET = -75;
    
        const getInfoBoxY = (newY: number, roomHeight: number) =>
          newY > INFOBOX_Y_THRESHOLD ? roomHeight : INFOBOX_Y_OFFSET;

        roomGroup.call(d3.drag<SVGGElement, unknown>()
          .on('start', (event) => {
            const roomElement = roomGroup.node() as SVGGElement;
            const { x: currentX, y: currentY } = this.getCurrentTransformPosition(roomElement);
            
            event.subject.offsetX = event.x - currentX;
            event.subject.offsetY = event.y - currentY;
          })
          .on('drag', (event) => {
            const newX = event.x - event.subject.offsetX;
            const newY = event.y - event.subject.offsetY;
            const roomHeight = (room.height) || 0;
            const infoBoxY = getInfoBoxY(newY, roomHeight);

            d3.select(roomGroup.node()).attr('transform', `translate(${newX}, ${newY})`);
            d3.select(infoBox.node()).attr('y', infoBoxY);
            d3.select(foreignObject.node()).attr('y', infoBoxY);
            this.roomMoved(roomGroup.attr('id'));
          })
        )
        return {roomGroup, room};
    });
    
      roomGroups.forEach(({roomGroup, room}) => {
        if(room.x != null && room.y != null) {
          const roomSeats = (room.seats || []).sort((a,b) => a.id - b.id);
          this.drawRoomSeats(roomGroup, room, roomSeats);
        }
      })


//       this.roomGroup = this.g.append('g')
//       .attr('class', 'room-group')
//       .attr('transform', `translate(${this.selectedRoom()?.x ?? 0}, ${this.selectedRoom()?.y ?? 0})`);
     

//         this.createInfoBox(this.roomGroup, this.selectedRoom()!);
        
       
// const INFOBOX_Y_THRESHOLD = Number(this.floorId) == 2 ? 750 : 200;
// const INFOBOX_Y_OFFSET = -75;
// const HANDLE_RADIUS = 5;

// const getInfoBoxY = (newY: number, roomHeight: number) =>
//   newY > INFOBOX_Y_THRESHOLD ? roomHeight : INFOBOX_Y_OFFSET;

// this.roomGroup.call(
//   d3.drag<SVGGElement, unknown>()
//     .on('start', (event) => {
//       // Get current transform using DOM API
//       const roomElement = this.roomGroup.node() as SVGGElement;
//       const { x: currentX, y: currentY } = this.getCurrentTransformPosition(roomElement);
      
//       event.subject.offsetX = event.x - currentX;
//       event.subject.offsetY = event.y - currentY;
//     })
//     .on('drag', (event) => {
//       const newX = event.x - event.subject.offsetX;
//       const newY = event.y - event.subject.offsetY;
//       const roomHeight = Number.parseFloat(this.room.attr('height')) || 0;
//       const infoBoxY = getInfoBoxY(newY, roomHeight);

//       d3.select(this.roomGroup.node()).attr('transform', `translate(${newX}, ${newY})`);
//       d3.select(this.infoBox.node()).attr('y', infoBoxY);
//       d3.select(this.foreignObject.node()).attr('y', infoBoxY);
//     })
// );

// const handle = this.roomGroup.append('circle')
//   .attr('cx', this.selectedRoom()?.width ?? 0)
//   .attr('cy', this.selectedRoom()?.height ?? 0)
//   .attr('r', HANDLE_RADIUS)
//   .attr('fill', 'blue')
//   .style('cursor', 'pointer');

// handle.call(d3.drag<SVGCircleElement, unknown>()
//     .on('start', (event) => {
//         const rectElement = this.room;
//         event.subject.offsetX = event.x - Number.parseFloat(rectElement.attr('x'));
//         event.subject.offsetY = event.y - Number.parseFloat(rectElement.attr('y'));
//     })
//     .on('drag', (event) => {
//         const rectElement = this.room;
        
//         let newWidth = event.x - Number.parseFloat(rectElement.attr('x'));
//         let newHeight = event.y - Number.parseFloat(rectElement.attr('y'));
        
//         newWidth = Math.max(newWidth, 10); 
//         newHeight = Math.max(newHeight, 10);   
        
//         // Get room Y position using DOM API
//         const roomElement = this.roomGroup.node() as SVGGElement;
//         const {y: roomY } = this.getCurrentTransformPosition(roomElement);
        
//         this.applyResize(newWidth, newHeight, roomY ?? 0, handle);
//     })
//   );

//     this.seatGroup = this.roomGroup.append('g')
//       .attr('class', 'seat-group'); // Startposition

//     this.seats.forEach((seat: Seat) => {
//       const seatItemGroup = this.seatGroup.append('g')
//         .attr('class', 'seat-item')
//         .attr('id', seat.id);
//       this.createSmallRect(seat, this.selectedRoom()!, seatItemGroup, this.seatsGeometry);
//     });
      
    }

    private drawRoomContainer(roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, room: Room): void {
      roomGroup.attr('transform', `translate(${room.x}, ${room.y})`);

      const roomRect = roomGroup.append('rect')
        .attr('width', room.width)
        .attr('height' , room.height)
        .attr('fill', 'rgba(255, 255, 255, 0.5)')
        .attr('stroke', 'black')
        .attr('stroke-width', 2);

        const HANDLE_RADIUS = 5;

        const handle = roomGroup.append('circle')
        .attr('cx', room.width ?? 0)
        .attr('cy', room.height ?? 0)
        .attr('r', HANDLE_RADIUS)
        .attr('fill', 'blue')
        .style('cursor', 'pointer');

      handle.call(d3.drag<SVGCircleElement, unknown>()
          .on('start', (event) => {
              event.sourceEvent.stopPropagation();
          })
          .on('drag', (event) => {
              let newWidth = event.x;
              let newHeight = event.y;
              
              newWidth = Math.max(newWidth, 10); 
              newHeight = Math.max(newHeight, 10);   
              
              // Get room Y position using DOM API
              const roomElement = roomGroup.node() as SVGGElement;
              const {y: roomY } = this.getCurrentTransformPosition(roomElement);
              
              this.applyResize(newWidth, newHeight, roomY ?? 0, handle, roomRect, room);
          })
        );
    }

    private drawRoomSeats(roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, room: Room, seats: Seat[]): void {
      seats.forEach((seat, index) => {
        this.drawSeat(roomGroup, room, seat, index + 1);
      });
    }
    
    private configureZoom(backgroundGroup: d3.Selection<SVGGElement, unknown, null, undefined>, svgWidth: number, svgHeight: number): void {
      // Configure D3 zoom behavior for pan and zoom functionality
      this.zoom = d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.1, 4]) // Limit zoom scale between 0.1x and 4x
        .on('zoom', (event) => {
          // Apply the same transform to both layers to keep them in sync
          backgroundGroup.attr('transform', event.transform);
          this.g.attr('transform', event.transform);
        });
  
      // Apply zoom behavior to the SVG
      this.svg.call(this.zoom);
      
      // Calculate initial transform to center the SVG
      const containerWidth = this.canvasContainer.nativeElement.clientWidth;
      const containerHeight = this.canvasContainer.nativeElement.clientHeight;

      const scaleX = containerWidth / svgWidth;
      const scaleY = containerHeight / svgHeight;
      const scale = Math.min(scaleX, scaleY) * 0.9; // Use 90% of the minimum scale to add some padding

      const translateX = (containerWidth - svgWidth * scale) / 2;
      const translateY = (containerHeight - svgHeight * scale) / 2;

      let translateXOffset = 0;
      const currentFloorId = Number(this.floorId);
      if (currentFloorId === 7 || currentFloorId === 8 || currentFloorId === 9) {
        translateXOffset = -300; // Adjust this value as needed to shift further left
      }
      
      const initialTransform = d3.zoomIdentity.translate(translateX + translateXOffset, translateY).scale(scale);
      this.svg.call(this.zoom.transform, initialTransform);
    }

    private drawSeat(roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, room: Room, seat: Seat, displayNumber: number): void {
      const seatRect = roomGroup.append('rect')
        .attr('id', seat.id)
        .attr('transform', `translate(${seat.x}, ${seat.y}) rotate(${seat.rotation}, ${seat.width / 2}, ${seat.height / 2})`)
        .attr('width', seat.width)
        .attr('height', seat.height)
        .attr('fill', 'rgb(221, 235, 247)')
        .attr('stroke', 'rgb(34, 74, 144)')
        .attr('stroke-width', 2)
        .attr('rotation', seat.rotation)
        .call(
          d3.drag<SVGRectElement, unknown>()
            .on('start', (event) => {
              const element = d3.select(event.sourceEvent.target as SVGElement).node();
              this.handleSeatDragStart(event, element);
            })
            .on('drag', (event) =>{
              this.handleSeatDrag(event, seat, room, roomGroup);
              
            })
        )
        .on('click', (event: MouseEvent) => {
          const rectElement = d3.select(event.currentTarget as SVGRectElement);
          const element = event.currentTarget as SVGElement;
          this.handleSeatClick(element, rectElement as unknown as d3.Selection<SVGRectElement, unknown, null, undefined>, roomGroup);
          this.seatMoved(rectElement.attr('id'));
        });

      this.createText(seat, roomGroup, displayNumber);
      this.allSeats.add(seatRect);
    }

    private seatMoved(seat: string):void{
      if(!this.editedSeats.has(seat)){
        this.editedSeats.add(seat);
      }
    }

    private roomMoved(room: string):void{
      if(!this.editedRooms.has(room)){
        this.editedRooms.add(room);
      }
    }

  // Extracted for testability: computes drag offsets and sets currentMovedSeat
  private handleSeatDragStart(event: { x: number; y: number; subject: { offsetX?: number; offsetY?: number } }, element: SVGElement | null): void {
    this.currentMovedSeat = element;
    let currentX = 0, currentY = 0;
    let position = { x: 0, y: 0 };
    if (element) {
      position = this.getCurrentTransformPosition(element);
      if (position) {
        currentX = position.x;
        currentY = position.y;
      }
    }
    event.subject.offsetX = event.x - currentX;
    event.subject.offsetY = event.y - currentY;
  }

  // Extracted for testability: applies drag movement with constraints and updates transform
  private handleSeatDrag(event: { x: number; y: number; subject: { offsetX: number; offsetY: number } }, seat: Seat, room: Room, seatItemGroup: SeatItemGroup): void {
    const rectElement = d3.select(this.currentMovedSeat) as unknown as d3.Selection<SVGRectElement, unknown, null, undefined>;
    const currentRotation = parseInt(rectElement.attr('rotation') || '0');
    const isRotated = this.isRotated(currentRotation);
    const boundaries = this.calculateDragBoundaries(seat, room, isRotated);
    const newX = event.x - event.subject.offsetX;
    const newY = event.y - event.subject.offsetY;
    const constrainedPos = this.constrainPosition(newX, newY, boundaries);
    this.updateSeatTransform(rectElement as unknown as D3Selection, constrainedPos.x, constrainedPos.y, currentRotation, seat, seatItemGroup);
    this.seatMoved(rectElement.attr('id'));
  }

  // Extracted for testability: computes rotation and calls rotateSeat
  private handleSeatClick(element: SVGElement, rectElement: d3.Selection<SVGRectElement, unknown, null, undefined>, seatItemGroup: SeatItemGroup): void {
    const { x, y } = this.getElementTransform(element);
    const { centerX, centerY } = this.calculateRotationCenter(rectElement as unknown as D3Selection);
    const currentRotation = parseInt(rectElement.attr('rotation')) || 0;
    const newRotation = this.getNextRotation(currentRotation);
    this.rotateSeat(rectElement as unknown as D3Selection, x, y, newRotation, centerX, centerY, seatItemGroup);
  }

  private applyResize(newWidth: number, newHeight: number, roomY: number, handle: d3.Selection<SVGCircleElement, unknown, null, undefined>, roomRect: d3.Selection<SVGRectElement, unknown, null, undefined>, room: Room): void {
    roomRect.attr('width', newWidth).attr('height', newHeight);
    
    // Update the room object so that room dragging logic (which uses room.height) stays in sync
    room.width = newWidth;
    room.height = newHeight;
    
    const roomGroup = d3.select(roomRect.node()?.parentNode as SVGGElement);
    const infoBox = roomGroup.select('.room-info-box');
    const foreignObject = roomGroup.select('.room-info-text');

    const infoY = (roomY > (Number(this.floorId) == 2 ? 750 : 200)) ? newHeight : -75;
    
    if (!infoBox.empty()) {
      infoBox.attr('y', infoY);
      infoBox.attr('width', Math.max(0, newWidth - 20));
    }
    
    if (!foreignObject.empty()) {
      foreignObject.attr('y', infoY);
      foreignObject.attr('width', Math.max(0, newWidth - 20));
    }

    handle.attr('cx', newWidth).attr('cy', newHeight);
    this.roomMoved(roomGroup.attr('id'));
  }

  getCurrentTransformPosition(element:SVGElement): {x: number, y: number}{
    const transformList = (element as SVGGraphicsElement).transform?.baseVal;
      if (!transformList || transformList.numberOfItems === 0) {
        return { x: 0, y: 0 };
      }
      const transform = transformList.getItem(0);
      if (transform.type === SVGTransform.SVG_TRANSFORM_TRANSLATE) {
        return {
           x: transform.matrix.e,
          y: transform.matrix.f
        };
      }
      return { x: 0, y: 0};   
  }

    // Helper methods for d3 drag handler
    calculateDragBoundaries(seat: SeatDimensions, room: RoomDimensions, isRotated: boolean): DragBoundaries {
    const largeX = 0, largeY = 0;
    const largeWidth = room.width;
    const largeHeight = room.height;
    
    const maxX = largeX + (isRotated ? largeWidth - 1.5 * seat.height : largeWidth - seat.width);
    const minX = 0 + (isRotated ? 0 - seat.height / 2 : 0);
    const maxY = largeY + (isRotated ? largeHeight - 1.5 * seat.height : largeHeight - seat.height);
    const minY = 0 + (isRotated ? 0 + seat.height / 2 : 0);
    
    return { maxX, minX, maxY, minY };
  }

  constrainPosition(newX: number, newY: number, boundaries: DragBoundaries): Position {
    return {
      x: Math.min(Math.max(newX, boundaries.minX), boundaries.maxX),
      y: Math.min(Math.max(newY, boundaries.minY), boundaries.maxY)
    };
  }

  isRotated(rotation: number): boolean {
    return rotation % 180 !== 0;
  }

  updateSeatTransform(rectElement: D3Selection, x: number, y: number, rotation: number, seat: Seat, seatItemGroup?: SeatItemGroup): void {
    const centerX = seat.width / 2;
    const centerY = seat.height / 2;
    
    // Update rect element transform
    rectElement.attr('transform', `translate(${x}, ${y}) rotate(${rotation * -1}, ${centerX}, ${centerY})`);
    
    // Update foreignObject transform if seatItemGroup is provided
    if (seatItemGroup) {
      const group = d3.select(seatItemGroup.node());
      group.select(`#text-${seat.id}`).attr('transform', `translate(${x}, ${y}) rotate(${rotation * -1}, ${centerX}, ${centerY})`);
    }
  }

  //Helper methods for d3 on click handler
getElementTransform(element: SVGElement): Position{
  let x = 0, y = 0;
  
  const transformList = (element as SVGGraphicsElement).transform?.baseVal;
  if (transformList && transformList.numberOfItems > 0) {
    const transform = transformList.getItem(0);
    if (transform.type === SVGTransform.SVG_TRANSFORM_TRANSLATE) {
      x = transform.matrix.e;
      y = transform.matrix.f;
    }
  }
  
  return { x, y };
}

calculateRotationCenter(rectElement: D3Selection): { centerX: number, centerY: number } {
  const element = rectElement.node() as SVGGraphicsElement;
  const bbox = element.getBBox();
  const centerX = bbox.x + bbox.width / 2;
  const centerY = bbox.y + bbox.height / 2;
  
  return { centerX, centerY };
}

  getNextRotation(currentRotation: number): number {
    let newRotation = currentRotation + 90;
    if (newRotation > 90) newRotation = 0;
    return newRotation;
  }

  rotateSeat(rectElement: D3Selection, x: number, y: number, newRotation: number, centerX: number, centerY: number, seatItemGroup: SeatItemGroup): void {
    rectElement.attr("transform", `translate(${x}, ${y}) rotate(${newRotation}, ${centerX}, ${centerY})`);
    rectElement.attr('rotation', newRotation);
    
    const seatItem = d3.select(seatItemGroup.node());
    seatItem.select(`#text-${rectElement.attr('id')}`).attr('transform', `translate(${x}, ${y}) rotate(${newRotation * -1}, ${centerX}, ${centerY})`);
  }


  createText(seat: Seat, roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, displayNumber: number): d3.Selection<SVGForeignObjectElement, unknown, null, undefined> {
    const text = roomGroup.append('foreignObject')
      .attr('id', `text-${seat.id}`)
      .attr('transform', `translate(${seat.x}, ${seat.y})`)
      .attr('transform', seat.rotation === 0 ? `
        translate(${seat.x}, ${seat.y})` : 
        `translate(${seat.x} , ${seat.y}) rotate(${seat.rotation*-1}, ${seat.width / 2}, ${seat.height / 2})`)
      .attr('width', seat.width)
      .attr('height', seat.height)
      .attr('stroke', 'black')
      .attr('fill', 'none')
      .style('pointer-events', 'none');
      
    let htmlContent = '';
    const numberLabel = `<div style="font-size: 10px; font-weight: bold; color: #1976d2; margin-bottom: 2px;">${displayNumber}</div>`;

    if (seat.employees && seat.employees.length > 0) {
      htmlContent = `
        <div style="
          width: 100%; height: 100%;
          display: flex; 
          flex-direction: column;
          justify-content: center; 
          align-items: center;
        ">
          ${numberLabel}
          <div style="
            text-align: center; 
            font-size: 9px;
            writing-mode: horizontal-tb; 
          ">
            ${seat.employees.map((e) => `${e.name} ${e.surname}`).join('<br/>')}
          </div>
        </div>
      `;
    } else {
      htmlContent = `
        <div style="
          width: 100%; height: 100%;
          display: flex; flex-direction: column; justify-content: center; align-items: center;
        ">
          ${numberLabel}
          <div style="
            width: 100%; text-align: center;
            font-weight: bold; font-size: 9px; 
            writing-mode: horizontal-tb; 
          ">
            Empty
          </div>
        </div>
      `;
    }

    text.append('xhtml:div')
      .style('width', '100%')
      .style('height', '100%')
      .style('padding', '0px')
      .style('font-size', '12px')
      .style('font-family', 'Arial, sans-serif')
      .html(htmlContent);
    return text;
  }

 private createInfoBox(roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, room: Room): d3.Selection<SVGRectElement, unknown, null, undefined> {
     const infoBox = roomGroup.append('rect')
      .attr('class', 'room-info-box')
      .attr('x', 10)
      .attr('y', room.y > (Number(this.floorId) == 2 ? 750 : 200) ? room.height : -75)
      .attr('width', room.width - 20)
      .attr('height', 75)
      .attr('fill', 'rgb(254, 243, 205)')
      .attr('stroke', 'black')
      .attr('stroke-width', 2);

    const foreignObject = roomGroup.append('foreignObject')
      .attr('class', 'room-info-text')
      .attr('x', 10)
      .attr('y', infoBox.attr('y'))
      .attr('width', infoBox.attr('width'))
      .attr('height', 75)

    foreignObject.append('xhtml:div')
      .style('height', '100%')
      .style('padding', '0px')
      .style('font-size', '14px')
      .style('font-family', 'Arial, sans-serif')
      .html(`
        <div style="display: flex; flex-direction: column; gap: 0; height: 100%; justify-content: center;">
          <div style="text-align: center;">
            <b>${room.name}</b> 
            <br/>
            <b>${room.roomNumber}</b>
          </div>
        </div>
      `)

      return infoBox;
  }
}
