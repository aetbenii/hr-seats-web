import { AfterViewInit, Component, ElementRef, inject, OnInit, signal, ViewChild, DestroyRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FloorService } from '../../services/floor.service';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { HttpClient } from '@angular/common/http';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Room } from '../../interfaces/room.interface';
import * as d3 from 'd3';
import { Seat } from '../../interfaces/seat.interface';
import { EmployeeService } from '../../services/employee.service';
import { MatInputModule } from '@angular/material/input';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { catchError, EMPTY, BehaviorSubject, firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-floor-map',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatAutocompleteModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatSnackBarModule
  ],
  templateUrl: './floor-map.component.html',
  styleUrls: ['./floor-map.component.scss']
})
export class FloorMapComponent implements OnInit, AfterViewInit {
  @ViewChild('canvasContainer', { static: false }) canvasContainer!: ElementRef;
  private readonly destroyRef = inject(DestroyRef);

  @HostListener('window:resize')
  onResize(): void {
    const currentFloor = this.selectedFloor();
    if (currentFloor?.floorNumber === 10 || currentFloor?.name === 'NOI Techpark') {
      this.applyResponsiveCenter();
    }
  }

  private applyResponsiveCenter(): void {
    if (!this.canvasContainer || !this.svg || !this.zoom || !this.g) return;
    
    setTimeout(() => {
      const container = this.canvasContainer.nativeElement;
      const width = container.clientWidth;
      const height = container.clientHeight;
      
      if (width === 0 || height === 0) return;

      const rooms = this.g.selectAll('.room-group');
      if (rooms.empty()) return;

      const bbox = (this.g.node() as SVGGElement).getBBox();
      if (bbox.width === 0 || bbox.height === 0) return;

      // Fit content within the available space with padding
      const padding = 20;
      const scaleX = (width - padding * 2) / bbox.width;
      const scaleY = (height - padding * 2) / bbox.height;
      
      // Use smaller scale to fit everything, max 0.8
      const fitScale = Math.min(scaleX, scaleY);
      const finalScale = Math.min(0.8, fitScale);
      
      // Precise centering formula: 
      // (containerSize - contentSizeInPixels) / 2 - contentOriginInPixels
      const tx = (width - bbox.width * finalScale) / 2 - bbox.x * finalScale;
      const ty = (height - bbox.height * finalScale) / 2 - bbox.y * finalScale;
      
      const initialTransform = d3.zoomIdentity.translate(tx, ty).scale(finalScale);
      this.svg.call(this.zoom.transform, initialTransform);
    }, 60);
  }

  private readonly floorService = inject(FloorService);
  public svg!: d3.Selection<SVGSVGElement, unknown, null, undefined>;
  private g!: d3.Selection<SVGGElement, unknown, null, undefined>;
  private zoom!: d3.ZoomBehavior<SVGSVGElement, unknown>;
  private readonly apiUrl = environment.apiBaseUrl;

  initializing = signal<boolean>(false);
  loading = signal<boolean>(false);
  error = signal<string | null>(null);
  svgNotAvailable = signal<boolean>(false);
  searchControl = new FormControl<string>('');
  selectedFloorControl = new FormControl<number | null>(null);
  floors = this.floorService.floors;
  options: string[] = [];
  filteredNames = new BehaviorSubject<{id: number, name: string, surname: string, floorName: string}[]>([]);
  selectedFloor = this.floorService.selectedFloor;

  constructor(
    private readonly employeeService: EmployeeService,
    private readonly snackBar: MatSnackBar,
    private readonly http: HttpClient
  ) {}

  ngOnInit(): void {
    this.selectedFloorControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(floorId => {
      if (floorId !== null) {
        this.loading.set(true);
        this.floorService.loadFloor(floorId).then(() => {
          this.loadFloorPlan(floorId);
          console.log('Selected floor info:', this.selectedFloor());
        }).catch(error => {
          this.loading.set(false);
          this.initializing.set(false);
          this.error.set('Error while loading floors');
          console.error('Error loading floor:', error);
        });
      }
    });

    this.searchControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(searchTerm => {
      if(searchTerm){
        this.employeeService.getEmployees(
          this.searchControl.value || '',
          0,
          50
        ).pipe(
          catchError(error => {
            this.error.set(error.message);
            this.loading.set(false);
            return EMPTY;
          })
        ).pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(async response => {
          const expandedList: { id: number; name: string; surname: string; floorName: string; seatId: number }[] = [];
          
          // Collect all seat IDs that need floor info
          const seatIds = response.content.flatMap(employee =>
            employee.seatIds && employee.seatIds.length > 1 ? employee.seatIds : []
          );
          
          // Batch fetch seat info if there are any multi-seat employees
          let seatFloorMap = new Map<number, string>();
          if (seatIds.length > 0) {
            try {
              const seatInfoPromises = seatIds.map(id => 
                firstValueFrom(this.floorService.getSeatInfo(id))
              );
              const seatInfos = await Promise.all(seatInfoPromises);
              seatFloorMap = new Map(
                seatInfos.filter(seat => seat != null).map(seat => [seat.id, seat.floorName])
              );
            } catch (error) {
              console.error('Error fetching seat floor info:', error);
            }
          }
          
          // Build expanded list with cached floor info
          response.content.forEach(employee => {
            if (employee.seatIds && employee.seatIds.length > 1) {
              employee.seatIds.forEach(seatId => {
                expandedList.push({
                  id: employee.id,
                  name: employee.name,
                  surname: employee.surname,
                  floorName: seatFloorMap.get(seatId) || "",
                  seatId: seatId
                });
              });
            } else if (employee.seatIds && employee.seatIds.length > 0) {
              expandedList.push({
                id: employee.id,
                name: employee.name,
                surname: employee.surname,
                floorName: "",
                seatId: employee.seatIds[0]
              });
            }
          });
          this.filteredNames.next(expandedList);
        });
      }
    });
  }

  ngAfterViewInit(): void {
    // Component view is initialized
    this.checkCanvasContainer();
    
    // Set initial floor selection to floor number 9 (if available)
    const currentFloors = this.floors();
    if (currentFloors.length > 0) {
      const defaultFloor = currentFloors.find(f => f.floorNumber === 9);
      if (defaultFloor) {
        this.selectedFloorControl.setValue(defaultFloor.id);
      } else {
        this.selectedFloorControl.setValue(currentFloors[0].id);
      }
    }
  }
  
  public checkCanvasContainer(): void {
    // Verify canvas container is available
    if (this.canvasContainer) {
      console.log('Canvas container ready');
    }
  }

  displayFn(employee: { id: number; name: string; surname: string }): string {
    return employee ? `${employee.name} ${employee.surname}` : '';
  }

  async onEmployeeSelected(event: MatAutocompleteSelectedEvent) {
    const selectedEmployee = event.option.value;
    console.log('Selected employee:', selectedEmployee);
    this.employeeService.getEmployeeSeats(selectedEmployee.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: async (response) => {
        console.log('Employee seats response:', response);
        if(!response){
          this.error.set('Unexpected response format.');
          return;
        }
        if( response.length === 0 ){
          console.error('No seats found for employee:', selectedEmployee);
          this.snackBar.open(`No seat found for employee: ${selectedEmployee.name} ${selectedEmployee.surname}`, 'Close', {
            duration: 3000,
            horizontalPosition: 'center',
            verticalPosition: 'bottom',
          });
          return;
        }
        if(response[0].x === 0 && response[0].y === 0){
          this.error.set('No Room or Seat created yet');
          this.snackBar.open('No Room or Seat created yet', 'Close', {
            duration: 3000,
            horizontalPosition: 'center',
            verticalPosition: 'bottom',
          });
          return;
        }
        this.error.set(null);
        response.forEach(async seat => {
          if(seat.id == event.option.value.seatId){
            if( this.selectedFloorControl.value !== seat.floorId){
              this.selectedFloorControl.setValue(seat.floorId);  
              this.initializing.set(true);
              await this.waitForSvgInitialization(seat);
            }else{
              this.zoomOnEmployee(seat);
            }
          }
        });
      },
      error: (error) => {
        console.error('Error loading employee seats:', error);
      }
    });
  }

  async waitForSvgInitialization(seat : Seat): Promise<void> {
    while (this.initializing()) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    this.zoomOnEmployee(seat);
  }

  public loadFloorPlan(floorId: number): void {
    console.log('loadFloorPlan for floor ID', floorId);
    this.initializing.set(true);
    this.loading.set(true);
    this.error.set(null);
    this.svgNotAvailable.set(false);
    
    if (this.svg) {
      // If SVG already exists, just update the content
      this.updateFloorContent();
    } else {
      this.clearSvgContainer();
      this.initializeSvg(floorId);
    }
    
  }

  public clearSvgContainer(): void {
    if (!this.canvasContainer) return;
    const container = this.canvasContainer.nativeElement;
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
  }

  public initializeSvg(floorId: number): void {
    console.log('Initializing SVG for floor ID', floorId);
    const container = this.canvasContainer.nativeElement;
    this.svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .style('border', '1px solid #e0e0e0')
      .style('border-radius', '8px')
      .style('box-shadow', '0 2px 8px rgba(0, 0, 0, 0.1)')
      .style('background', 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)');


    const backgroundGroup = this.svg.append('g')
      .attr('class', 'background-layer');

    this.g = this.svg.append('g')
      .attr('class', 'interactive-layer');

    const currentFloor = this.selectedFloor();
    const shouldSkipSvg = currentFloor?.floorNumber === 10 || currentFloor?.name === 'NOI Techpark';

    if (shouldSkipSvg) {
      console.log('Skipping SVG fetch, using white background fallback');
      this.loading.set(false);
      this.initializing.set(false);
      this.svgNotAvailable.set(true);
      
      this.svg.style('background', '#ffffff');
      this.svg.attr('viewBox', null); // Remove viewBox to use direct pixel coordinates
      
      this.configureZoom(backgroundGroup);
      this.applyResponsiveCenter();

      this.drawRooms(this.g);
      return;
    }

    // Load the background SVG using Angular HttpClient (which goes through auth interceptor)
    const floorNumber = currentFloor?.floorNumber;
    console.log(`Loading SVG from: ${this.apiUrl}/floors/${floorNumber}/svg`);
    this.http.get(`${this.apiUrl}/floors/${floorNumber}/svg`, { 
      responseType: 'text',
      headers: { 'Accept': 'image/svg+xml' }
    }).pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe({
      next: (svgText) => {
        this.loading.set(false);
        this.svgNotAvailable.set(false);
        
        // Parse the SVG text into a DOM element
        const parser = new DOMParser();
        const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
        const backgroundSvg = svgDoc.documentElement;
        
        // Extract the viewBox from the original SVG to maintain proportions
        const viewBox = backgroundSvg.getAttribute('viewBox');
        
        console.log('SVG loaded successfully, viewBox:', viewBox);
        
        // Set the viewBox on our main SVG to match the background
        if (viewBox) {
          this.svg.attr('viewBox', viewBox);
        }

        d3.select(backgroundSvg).attr('preserveAspectRatio', 'none');

        if (floorNumber == 2) {
          d3.select(backgroundSvg)
            .attr('width', 3300)
            .attr('height', 1325);
        } else if (floorNumber == 7) {
          d3.select(backgroundSvg)
            .attr('width', "2400pt")
            .attr('height', "750pt");
        } else if (floorNumber == 8) {
          d3.select(backgroundSvg)
            .attr('width', "2400pt")
            .attr('height', "650pt");
        } else if (floorNumber == 9) {
          d3.select(backgroundSvg)
            .attr('width', "2300pt")
            .attr('height', "700pt");
        }

        // Append the background SVG content to our background layer
        (backgroundGroup.node() as Element).appendChild(backgroundSvg);
        
        // Configure D3 zoom behavior for pan and zoom functionality
        this.configureZoom(backgroundGroup);
        this.drawRooms(this.g).catch(error => {
          console.error('Error drawing rooms:', error);
          this.error.set('Error loading floor data');
        });
      },
      error: () => {
        this.loading.set(false);
        this.initializing.set(false);
        this.svgNotAvailable.set(true);
        this.error.set(null); 
        console.warn('Floor plan SVG not available, using white background fallback');
        
        this.svg.attr('viewBox', '0 0 2000 1000');
        this.svg.style('background', '#ffffff');
        
        this.configureZoom(backgroundGroup);
        this.drawRooms(this.g);
      }
    });

    
  }

  private configureZoom(backgroundGroup: d3.Selection<SVGGElement, unknown, null, undefined>): void {
    this.zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 10])
      .on('zoom', (event) => {
        backgroundGroup.attr('transform', event.transform);
        this.g.attr('transform', event.transform);
      });
    this.svg.call(this.zoom);
    
    const currentFloor = this.selectedFloor();
    if (currentFloor?.floorNumber !== 10 && currentFloor?.name !== 'NOI Techpark') {
      const initialTransform = d3.zoomIdentity.translate(-125, -25).scale(0.7);
      this.svg.call(this.zoom.transform, initialTransform);
    }
  }

  private updateFloorContent(): void {
    // Clear existing rooms immediately
    this.g.selectAll('.room-group').remove();

    // Update background SVG
    this.updateBackgroundSvg();
  }

  private updateBackgroundSvg(): void {
    const backgroundGroup = this.svg.select('.background-layer');
    
    // Clear existing background
    backgroundGroup.selectAll('*').remove();
    // Reset background style
    this.svg.style('background', 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)');
    this.error.set(null);
    
    const currentFloor = this.selectedFloor();
    const shouldSkipSvg = currentFloor?.floorNumber === 10 || currentFloor?.name === 'NOI Techpark';

    if (shouldSkipSvg) {
      console.log('Skipping SVG fetch update, using white background fallback');
      this.loading.set(false);
      this.initializing.set(false);
      this.svgNotAvailable.set(true);
      
      this.svg.style('background', '#ffffff');
      this.svg.attr('viewBox', null); // Remove viewBox to use direct pixel coordinates
      
      this.applyResponsiveCenter();

      this.drawRooms(this.g);
      return;
    }

    // Load new background SVG
    const floorNumber = currentFloor?.floorNumber;
    console.log(`Loading SVG from: ${this.apiUrl}/floors/${floorNumber}/svg`);
    this.http.get(`${this.apiUrl}/floors/${floorNumber}/svg`, { 
      responseType: 'text',
      headers: { 'Accept': 'image/svg+xml' }
    }).pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe({
      next: (svgText) => {
        this.loading.set(false);
        this.svgNotAvailable.set(false);
        
        const parser = new DOMParser();
        const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
        const backgroundSvg = svgDoc.documentElement;
        
        const viewBox = backgroundSvg.getAttribute('viewBox');
        if (viewBox) {
          this.svg.attr('viewBox', viewBox);
        }

        d3.select(backgroundSvg).attr('preserveAspectRatio', 'none');

        if (floorNumber == 2) {
          d3.select(backgroundSvg)
            .attr('width', 3300)
            .attr('height', 1325);
        } else if (floorNumber == 7) {
          d3.select(backgroundSvg)
            .attr('width', "2400pt")
            .attr('height', "750pt");
        } else if (floorNumber == 8) {
          d3.select(backgroundSvg)
            .attr('width', "2400pt")
            .attr('height', "650pt");
        } else if (floorNumber == 9) {
          d3.select(backgroundSvg)
            .attr('width', "2300pt")
            .attr('height', "700pt");
        }
        
        (backgroundGroup.node() as Element).appendChild(backgroundSvg);
        
        // Reset zoom to default position
        if(floorNumber == 2){
          const initialTransform = d3.zoomIdentity.translate(-350, -200).scale(0.7);
          this.svg.call(this.zoom.transform, initialTransform);
        }else{
          const initialTransform = d3.zoomIdentity.translate(-150, -25).scale(0.70);
          this.svg.call(this.zoom.transform, initialTransform);
        }
        

        // Draw rooms with smooth entrance transition
        this.drawRoomsWithTransition(this.g).catch(error => {
          console.error('Error drawing rooms:', error);
          this.error.set('Error loading floor data');
        });
      },
      error: () => {
        this.loading.set(false);
        this.initializing.set(false);
        this.svgNotAvailable.set(true);
        console.warn('Floor plan SVG not available, using white background fallback');
        
        this.svg.attr('viewBox', '0 0 2000 1000');
        this.svg.style('background', '#ffffff');
        
        const initialTransform = d3.zoomIdentity.translate(-150, -25).scale(0.70);
        this.svg.call(this.zoom.transform, initialTransform);

        this.drawRooms(this.g);
      }
    });
  }

  public zoomOnEmployee(seat: Seat): void {
    if (!this.canvasContainer) {
      console.error('Canvas container not found');
      return;
    }
    const container = this.canvasContainer.nativeElement;
    if (!container) {
      console.error('Canvas container not found');
      return;
    }

    const rectNode = d3.select('#room-group-' + seat.roomId).node() as SVGRectElement;
    if (!rectNode) {
      console.error('No rectangle found for room ID:', seat.roomId);
      return;
    }
    const x = rectNode.transform.baseVal.getItem(0).matrix.e;
    const y = rectNode.transform.baseVal.getItem(0).matrix.f;
    if(this.selectedFloor()?.floorNumber == 2){
      this.svg.transition()
      .duration(750)
      .call(this.zoom.transform, d3.zoomIdentity.translate((x*-0.9 + 820) - rectNode.getBBox().width/2, y*-0.9 + 150).scale(0.9));
    }else{
      this.svg.transition()
      .duration(750)
      .call(this.zoom.transform, d3.zoomIdentity.translate((x*-1.3 + 820) - rectNode.getBBox().width/2, y*-1.3 + 150).scale(1.3));  
    }
    
    const selection = d3.select('#rect-'+seat.id);
    console.log(selection.attr('id'));
    selection
    .transition()
      .delay(200)
      .duration(300)              
      .style('stroke', '#fff177')  
      .style('fill', '#f0cc00')  
      .transition()               
      .delay(1000)                
      .duration(750)              
      .style('stroke', null)      
      .style('fill', null);    
    
  }

  private async drawRooms(g: d3.Selection<SVGGElement, unknown, null, undefined>): Promise<void> {
    const rooms = this.selectedFloor()?.rooms || [];
    
    // First, draw all room containers immediately for visual feedback
    const roomGroups = rooms.map(room => {
      const roomGroup = g.append('g').attr('id', 'room-group-' + room.id).attr('class', 'room-group');
      if (room.x !== null && room.y !== null) {
        this.drawRoomContainer(roomGroup, room);
      }
      return { roomGroup, room };
    });

    // Draw seats for each room using the embedded employee data
    roomGroups.forEach(({ roomGroup, room }) => {
      if (room.x !== null && room.y !== null) {
        // Sort seats by ID for consistent ordering
        const roomSeats = (room.seats || []).sort((a, b) => a.id - b.id);
        this.drawRoomSeats(roomGroup, roomSeats);
      }
    });

    this.initializing.set(false);
    this.loading.set(false);
  }

  private async drawRoomsWithTransition(g: d3.Selection<SVGGElement, unknown, null, undefined>): Promise<void> {
    const rooms = this.selectedFloor()?.rooms || [];
    console.log(rooms);
    // Use D3's enter/update/exit pattern
    const roomSelection = g.selectAll<SVGGElement, Room>('.room-group')
      .data(rooms, (d) => d?.id);
    // Remove old rooms with exit transition
    roomSelection.exit()
      .transition()
      .duration(300)
      .style('opacity', 0)
      .remove();
    
    // Add new rooms with enter transition
    const enteringRooms = roomSelection.enter()
      .append('g')
      .attr('class', 'room-group')
      .attr('id', (d) => 'room-group-' + d.id)
      .style('opacity', 0);
    
    // Merge entering and updating selections
    const allRooms = enteringRooms.merge(roomSelection);
    
    // Draw room containers and seats using embedded employee data
    allRooms.each((room: Room, i: number, nodes: ArrayLike<SVGGElement>) => {
      const roomGroup = d3.select(nodes[i]);
      
      // Clear existing content
      roomGroup.selectAll('*').remove();
      
      if (room.x !== null && room.y !== null) {
        // Draw room container
        roomGroup.attr('transform', `translate(${room.x}, ${room.y})`);
        
        roomGroup.append('rect')
          .attr('width', room.width)
          .attr('height', room.height)
          .attr('fill', 'rgba(255, 255, 255, 0.3)');

        roomGroup.append('text')
          .attr('x', room.width/2)
          .attr('y', room.height/2)
          .attr('dy', '.35em')
          .attr('text-anchor', 'middle')
          .attr('fill', 'black');
        
        // Create info box
        const infoBox = roomGroup.append('rect')
          .attr('x', 10)
          .attr('y', room.y > (this.selectedFloor()?.floorNumber === 2 ? 750 : 200) ? room.height : -75)
          .attr('width', room.width - 20)
          .attr('height', 75)
          .attr('fill', 'rgb(254, 243, 205)')
          .attr('stroke', 'black')
          .attr('stroke-width', 2);

        const foreignObject = roomGroup.append('foreignObject')
          .attr('x', 10)
          .attr('y', infoBox.attr('y'))
          .attr('width', infoBox.attr('width'))
          .attr('height', 75);

        foreignObject.append('xhtml:div')
          .style('height', '100%')
          .style('padding', '0 10px 0 10px')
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
          `);
        
        const roomSeats = (room.seats || []).sort((a, b) => a.id - b.id);
        roomSeats.forEach((seat) => {
            this.drawSeat(roomGroup, seat);
        });
      }
    });
    
    // Animate new rooms into view
    enteringRooms
      .transition()
      .duration(500)
      .style('opacity', 1);
      
    this.initializing.set(false);
    this.loading.set(false);
  }

  private drawRoomContainer(roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, room: Room): void {
    roomGroup.attr('transform', `translate(${room.x}, ${room.y})`);
    const rect = roomGroup.append('rect')
      .attr('width', room.width)
      .attr('height', room.height)
      .attr('fill', 'rgba(255, 255, 255, 0.3)');

    roomGroup.append('text')
      .attr('x', room.width/2)
      .attr('y', room.height/2)
      .attr('dy', '.35em')
      .attr('text-anchor', 'middle')
      .attr('fill', 'black');

    this.createInfoBox(roomGroup, rect, room);
  }

  private drawRoomSeats(roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, seats: Seat[]): void {
    seats.forEach((seat) => {
      this.drawSeat(roomGroup, seat);
    });
  }

  private drawSeat(roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, seat: Seat){
    const group = roomGroup.append('g')
    .attr('class', 'room-group');

    group.append('rect')
      .attr('id', `rect-${seat.id}`)
      .attr('transform', `translate(${seat.x}, ${seat.y}), rotate(${seat.rotation}, ${seat.width/2}, ${seat.height/2})`)
      .attr('width', seat.width)
      .attr('height', seat.height)
      .attr('stroke', 'rgb(34, 74, 144)')
      .attr('stroke-width', 2)
      .attr('rotation', seat.rotation)
      .attr('fill', seat.employees && seat.employees.length > 0 ? 'rgb(221, 235, 247)' : 'rgb(123, 184, 148)');

    const text = group.append('foreignObject')
      .attr('transform', seat.rotation === 0
        ? `translate(${seat.x}, ${seat.y})`
        : `translate(${seat.x}, ${seat.y}) rotate(${seat.rotation*-1}, ${seat.width / 2}, ${seat.height / 2})`)
      .attr('width', seat.width)
      .attr('height', seat.height)
      .attr('stroke', 'black')
      .attr('fill', 'none')
      .style('pointer-events', 'none');

    let htmlContent = '';
    if (seat.employees && seat.employees.length > 0) {
      const employeeNamesHtml = seat.employees.map((e) => {
        let style = '';
        if (e.trainee) {
          style = 'background-color: #fff9c4; padding: 2px 4px; border-radius: 4px;';
        } else if (e.external) {
          style = 'background-color: #e1bee7; padding: 2px 4px; border-radius: 4px;';
        }
        return `<span style="${style}">${e.name} ${e.surname}</span>`;
      }).join('<br/>');

      htmlContent = `
        <div style="
          width: 100%; height: 100%;
          display: flex; 
          justify-content: center; 
          align-items: center;
        ">
          <div style="
            text-align: center; 
            font-size: 12px;
            writing-mode: horizontal-tb; 
          ">
            ${employeeNamesHtml}
          </div>
        </div>
      `;
    } else {
      htmlContent = `
        <div style="
          width: 100%; height: 100%;
          display: flex; flex-direction: column; justify-content: center; align-items: stretch;
        ">
          <div style="
            width: 100%; text-align: center;
            font-size: 12px; 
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
      .style('font-family', 'Arial')
      .style('font-size', '1em')
      .html(htmlContent);
  }

  private createInfoBox(roomGroup: d3.Selection<SVGGElement, unknown, null, undefined>, rect: d3.Selection<SVGRectElement, unknown, null, undefined>, room: Room): void {
    const infoBox = roomGroup.append('rect')
      .attr('x', 10)
      .attr('y', room.y > ( this.selectedFloor()?.floorNumber == 2 ? 750 : 200 ) ? Number.parseFloat(rect.attr('height')) : -75)
      .attr('width', Number.parseFloat(rect.attr('width')) - 20)
      .attr('height', 75)
      .attr('fill', 'rgb(254, 243, 205)')
      .attr('stroke', 'black')
      .attr('stroke-width', 2);

      const foreignObject = roomGroup.append('foreignObject')
      .attr('x', 10)
      .attr('y', infoBox.attr('y'))
      .attr('width', infoBox.attr('width'))
      .attr('height', 75)

    foreignObject.append('xhtml:div')
      .style('height', '100%')
      .style('padding', '0 10px 0 10px')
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
  }
}
